-- Keep gross outbound sales and preserve stock record gaps as unknown.
CREATE INDEX stock_key ON stock (store, product_id, start_on, end_on);

CREATE TEMP TABLE classified_sales AS
SELECT sales.*, DATE(sold_on, 'weekday 0', '-6 days') AS week,
       CASE WHEN is_return = 1 THEN 'Return'
            WHEN quantity <= 0 THEN 'Nonpositive quantity'
            WHEN sold_on < start_on OR sold_on >= end_before THEN 'Partial boundary week'
            ELSE 'Included sale'
       END AS disposition
FROM sales CROSS JOIN settings;

CREATE TEMP VIEW intake_audit AS
SELECT 'Sales' AS source, disposition AS metric, COUNT(*) AS rows
FROM classified_sales GROUP BY disposition
UNION ALL SELECT 'Inventory', 'Source intervals', COUNT(*) FROM stock
UNION ALL SELECT 'Inventory', 'Open-ended intervals', COUNT(*) FROM stock WHERE end_on = '9999-12-31'
UNION ALL SELECT 'Inventory', 'Negative-balance intervals', COUNT(*) FROM stock WHERE on_hand < 0;

CREATE TEMP TABLE selected_skus AS
WITH training AS (
    SELECT s.store, s.product_id, SUM(s.quantity) AS training_units,
           SUM(s.cost_of_goods) / SUM(s.quantity) AS training_unit_cost_cu,
           COUNT(DISTINCT s.week) AS training_weeks_with_sales,
           opening.on_hand AS opening_validation_units
    FROM classified_sales AS s CROSS JOIN settings AS c
    JOIN stock AS opening ON s.store = opening.store AND s.product_id = opening.product_id
         AND DATE(c.validation_on, '-1 day') BETWEEN opening.start_on AND opening.end_on
    WHERE s.disposition = 'Included sale' AND s.sold_on < c.validation_on AND opening.on_hand >= 0
    GROUP BY s.store, s.product_id
    HAVING COUNT(DISTINCT s.week) >= (SELECT min_training_weeks FROM settings)
    ORDER BY training_units DESC, s.store, s.product_id
    LIMIT (SELECT cohort_size FROM settings)
), descriptions AS (
    SELECT s.store, s.product_id, s.product, s.division,
           ROW_NUMBER() OVER (PARTITION BY s.store, s.product_id
               ORDER BY COUNT(*) DESC, s.product, s.division) AS rank
    FROM classified_sales AS s JOIN training USING (store, product_id) CROSS JOIN settings AS c
    WHERE s.disposition = 'Included sale' AND s.sold_on < c.validation_on
    GROUP BY s.store, s.product_id, s.product, s.division
)
SELECT t.store || '/' || t.product_id AS sku, t.*, d.product, d.division
FROM training AS t JOIN descriptions AS d USING (store, product_id)
WHERE d.rank = 1;

-- The source encodes each unchanged balance as an inclusive date interval.
-- Expanding only the selected cohort keeps the daily range join small.
CREATE TEMP VIEW sku_week AS
WITH RECURSIVE calendar(day) AS (
    SELECT start_on FROM settings
    UNION ALL
    SELECT DATE(day, '+1 day') FROM calendar WHERE DATE(day, '+1 day') < (SELECT end_before FROM settings)
), dates AS (
    SELECT day, DATE(day, 'weekday 0', '-6 days') AS week FROM calendar
), inventory AS (
    SELECT dates.week, p.sku, COUNT(i.on_hand) AS stock_days_observed,
           SUM(i.on_hand = 0) AS zero_stock_days, SUM(i.on_hand < 0) AS negative_stock_days,
           MAX(CASE WHEN STRFTIME('%w', dates.day) = '0' THEN i.on_hand END) AS week_end_on_hand_units
    FROM dates CROSS JOIN selected_skus AS p LEFT JOIN stock AS i
         ON p.store = i.store AND p.product_id = i.product_id AND dates.day BETWEEN i.start_on AND i.end_on
    GROUP BY dates.week, p.sku
), observed AS (
    SELECT s.week, p.sku, SUM(s.quantity) AS units
    FROM classified_sales AS s JOIN selected_skus AS p USING (store, product_id)
    WHERE s.disposition = 'Included sale'
    GROUP BY s.week, p.sku
)
SELECT i.week, i.sku, COALESCE(o.units, 0) AS observed_sales_units, i.stock_days_observed,
       COALESCE(i.zero_stock_days, 0) AS zero_stock_days,
       COALESCE(i.negative_stock_days, 0) AS negative_stock_days, i.week_end_on_hand_units
FROM inventory AS i LEFT JOIN observed AS o USING (week, sku);
