# Methodology

The project represents weekly replenishment for a cohort of 25 store–SKU pairs across 16 storefronts and 10 distinct SKUs. The 95% service objective measures fulfilled units as a share of the sales proxy. It is an assumed planning target.

## Source data and time windows

[Retail Transactions and Stocks Data v1](https://doi.org/10.17632/27x8mjm8k4.1) contains 125,751 sales records and 284,755 inventory intervals. The files cover 40 stores and 2,326 products. The earliest sales transaction and inventory start date is June 1, 2025. The latest sale and inventory start date is April 24, 2026. The analysis uses complete Monday–Sunday weeks within that range.

| Window | Full weeks | Use |
| --- | --- | --- |
| Training | Jun 2 to Nov 30, 2025 (26 weeks) | Pick store–SKU pairs, estimate selling pace and historical cost per sold unit |
| Validation | Dec 1, 2025 to Feb 1, 2026 (9 weeks) | Select the forecast and calibrate both policies' buffers |
| Test | Feb 2 to Apr 19, 2026 (11 weeks) | Evaluate frozen policy settings and lead-time scenarios |

The sales model uses gross outbound quantity. Returns and zero-quantity rows are excluded. Weeks with no positive sales record are assigned zero observed sales, which can include periods when the item was unavailable or off-assortment. The cohort ranks store–SKU pairs by training-period sales, requiring at least 10 distinct weeks with sales and a nonnegative stock balance on November 30. The compound key uses the store and product ID fields. Product descriptions are retained as published and are for reference. The replay does not use sales after April 19, 2026.

Inventory records are joined as inclusive start-to-end intervals, and `9999-12-31` is treated as open-ended. A range overlap check verifies that one store–SKU date cannot match multiple intervals. Dates with no matched interval stay unknown. Zero balances and negative balances have distinct counts in the [weekly panel](../results/weekly_sales.csv). The [source audit](../results/source_audit.csv) records sales classifications and the count of open-ended and negative stock intervals. The classification counts add to the sales table total. The two stock interval classifications overlap and are reported alongside the source total.

## Forecast evaluation

The first candidate uses the immediately preceding week. The second takes the mean of the four immediately preceding weeks. Both update at the start of each review week using only past sales. The last-week forecast had the lower validation WAPE (113.22% versus 115.81%) and was selected then. It had the higher test WAPE (119.70% versus 116.86%). Intermittent sales contributed to both errors. A forecast win on validation is weak evidence for a reliable inventory policy on this cohort.

- **WAPE** is the sum of absolute SKU-week errors divided by total observed sales units. It remains defined at the cohort level when individual weeks contain zero sales and may exceed 100%.
- **Bias** is the sum of forecast minus actual sales divided by total observed units. Negative values represent aggregate underforecasting.

## Inventory replay

Both policies start validation with recorded on-hand balances as of November 30 and assume zero open orders. Each week they receive due stock, calculate inventory position, place an order, and then serve the observed sales proxy. Each new order arrives in full at the start of its scheduled week. Unfilled units are lost within the replay. The replay has no pack-size limits, costs of placing orders, backorders, or allocation across stores.

```text
Inventory position = stock on hand after receipts + still-open order units
Order target = round up[(planned lead time + 1 week) × sales signal + buffer weeks × training mean]
Order quantity = max(0, order target − inventory position)
```

The extra week in the target represents the time until the next review. The fixed rule uses the training mean as its signal. The forecast-based rule takes the forecast selected on validation. Each rule tries the same buffer grid from 0 to 12 weeks in quarter-week increments. A buffer is expressed in weeks of each item's training mean sales. The model chooses the lowest average inventory value among candidates reaching 95% fill, with highest fill as the fallback. Both policies reached 95.04% on validation. The selected buffers were **8 weeks** for the fixed rule and **1.75 weeks** for the forecast-based rule.

Each of the three test scenarios starts with a separate copy of that policy's validation closing state. Outstanding orders retain their original receipt dates. The unplanned delay stretches realized lead time on new orders from one week to two, while the policy still plans for one. The planned longer lead-time scenario sets both lead times to two and keeps the selected safety buffer. Opening inventory is only a starting point. Later replay balances follow the modeled receipts and sales.

The average weekly on-hand quantity uses the midpoint of on-hand units after receipts and at week close. Inventory value applies **total training sale COGS divided by total training units** for each pair, then averages across weeks. The source does not identify the currency, so amounts are reported in its original currency units (CU). This measure excludes stock in transit and does not estimate carrying cost, annual cash flow, or the cash conversion cycle.

## Reorder worklist and decision limits

The April 20 worklist uses the lead-time baseline policy recommended from the held-out comparison. It anchors the opening position to each store's April 19 recorded on-hand balance. Open POs are assumed zero in the initial view because the dataset has no PO schedule. The Excel workbook lets a planner enter confirmed open PO quantities. A missing stock interval or negative recorded balance suppresses the order quantity and shows the action required. Explicit zero stock remains usable. The due week for a proposed order starts April 27 under the one-week lead-time assumption.

The simulation replays recorded sales, which understate potential demand when stock is unavailable. Among 1,925 possible store–SKU days in the test, the source contains balances for 1,519 days, including 390 zero-stock days and 55 negative-balance days. Source inventory gaps could reflect availability, assortment changes, or coverage in the supplied extract. The absence of PO and demand records limits any causal interpretation. The fixed rule filled two more units at 4.9% lower modeled stock value in the base case. A longer trial using verified receipts, open POs, stock counts, and actual order demand would help determine whether that difference persists.
