-- Classify each line once, before selecting the training-only SKU cohort.
-- Invoice lines with matching values can be genuine repeats. Keep them at source grain.
CREATE TEMP TABLE classified_invoices AS
SELECT UPPER(TRIM(sku)) AS sku, TRIM(description) AS description,
       quantity, price, invoice_date,
       DATE(invoice_date, 'weekday 0', '-6 days') AS week,
       CASE
           WHEN UPPER(TRIM(invoice)) LIKE 'C%' OR quantity < 0 THEN 'cancellation or negative quantity'
           WHEN invoice IS NULL OR invoice_date IS NULL OR quantity IS NULL
                OR price IS NULL OR price <= 0 OR quantity <= 0 THEN 'missing or nonpositive field'
           WHEN COALESCE(country, '') <> 'United Kingdom' THEN 'outside United Kingdom'
           WHEN COALESCE(TRIM(sku), '') NOT GLOB '[0-9][0-9][0-9][0-9][0-9]*' THEN 'non-merchandise code'
           WHEN invoice_date < '2009-12-07' OR invoice_date >= '2011-12-05' THEN 'partial boundary week'
           ELSE 'included'
       END AS disposition
FROM invoices;

CREATE TEMP VIEW intake_audit AS
SELECT disposition, COUNT(*) AS lines
FROM classified_invoices
GROUP BY disposition;

CREATE TEMP TABLE selected_skus AS
WITH training AS (
    SELECT sku, SUM(quantity) AS training_units,
           SUM(quantity * price) / SUM(quantity) AS training_selling_price,
           COUNT(DISTINCT week) AS training_weeks_with_sales
    FROM classified_invoices
    WHERE disposition = 'included' AND week < '2010-12-06'
    GROUP BY sku
    HAVING COUNT(DISTINCT week) >= 26
    ORDER BY training_units DESC, sku
    LIMIT 25
), descriptions AS (
    SELECT c.sku, c.description,
           ROW_NUMBER() OVER (PARTITION BY c.sku ORDER BY COUNT(*) DESC, c.description) AS rank
    FROM classified_invoices AS c JOIN training USING (sku)
    WHERE c.disposition = 'included' AND c.week < '2010-12-06' AND c.description <> ''
    GROUP BY c.sku, c.description
)
SELECT t.*, COALESCE(d.description, t.sku) AS product
FROM training AS t LEFT JOIN descriptions AS d ON d.sku = t.sku AND d.rank = 1;

CREATE TEMP VIEW sku_week AS
WITH RECURSIVE calendar(week) AS (
    SELECT '2009-12-07'
    UNION ALL
    SELECT DATE(week, '+7 days') FROM calendar WHERE week < '2011-11-28'
), observed AS (
    SELECT c.week, c.sku, SUM(c.quantity) AS units
    FROM classified_invoices AS c JOIN selected_skus USING (sku)
    WHERE c.disposition = 'included'
    GROUP BY c.week, c.sku
)
SELECT calendar.week, selected_skus.sku, COALESCE(observed.units, 0) AS units
FROM calendar CROSS JOIN selected_skus
LEFT JOIN observed ON observed.week = calendar.week AND observed.sku = selected_skus.sku;
