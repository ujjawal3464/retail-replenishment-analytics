# Methodology

The case represents a weekly replenishment planner at a UK online giftware retailer. It compares two reorder targets with a 95% aggregate unit fill objective and uses average on-hand inventory as the working-capital measure. Both measures come from the simulation.

## Data preparation and time windows

The source file is the two-sheet [UCI Online Retail II workbook](https://doi.org/10.24432/C5CG6D). The SQL classifies each invoice line into one category. It removes cancellations and negative quantity first, followed by missing required fields or nonpositive quantity or price, non-UK records, stock codes without a five-digit prefix, and partial first and last weeks. Matching line values are retained at source grain because the workbook lacks a distinct line key. Customer IDs are excluded from the analysis. The [source audit](../results/source_audit.csv) reconciles to all 1,067,371 rows.

| Window | Full weeks, Monday–Sunday | Use |
| --- | --- | --- |
| Training | Dec 7, 2009 to Dec 5, 2010 (52 weeks) | Select SKUs, representative descriptions, training mean, and modeled unit costs |
| Validation | Dec 6, 2010 to Jun 5, 2011 (26 weeks) | Choose the forecast and tune the safety buffer for each reorder rule |
| Test | Jun 6 to Dec 4, 2011 (26 weeks) | Evaluate the frozen choices and replay lead-time scenarios |

The model ranks products by positive unit sales in training, requires sales in at least 26 training weeks, and takes the top 25. It fills missing SKU-week observations with zero recorded sales. The result represents active, high-volume products. Applying the result to slow or newly introduced items would require a separate test.

## Forecast selection

The naive forecast uses the most recent completed week. The second forecast averages the four most recent completed weeks. A fold rolls one week at a time and uses only sales available before that week's order. No test result is used to choose the forecasting method or calibrate the buffers. The operational recommendation uses the completed test.

- **WAPE** = sum of absolute SKU-week errors divided by total observed units. The ratio weights high-volume weeks and products more heavily and remains defined for this panel when individual weeks have zero recorded sales.
- **Bias** = sum of forecast minus sales divided by total observed units. A negative value represents underforecasting in aggregate. Aggregate bias can cancel positive and negative errors.

## Weekly inventory model

Each simulation starts from the same type of inventory balance, two weeks of training mean rounded up at the start of validation, with no open orders. In each week the simulator receives due orders, computes inventory position, places a new order, and then reveals the week's sales proxy. Sales draw down opening stock after receipts. Unfilled units count as lost within the replay. Orders arrive in full at the start of their scheduled week. There are no pack sizes, purchase limits, or order fees.

```text
Inventory position = on-hand units after receipts + units still on order
Order target = round up[(planned lead time + 1 week) × demand signal + buffer weeks × training mean]
Order quantity = maximum of 0 and (order target − inventory position)
```

The extra week in the target accounts for the weekly review interval. The fixed rule uses training mean as its signal. The forecast-based rule uses the selected rolling forecast. Both rules use a buffer proportional to each SKU's training mean. For each rule the model tries buffers from 0 to 3 weeks in quarter-week steps and selects the lowest average inventory value among runs meeting 95% unit fill. If no run meets the target, it selects the highest fill rate. The chosen base buffers were 1.75 weeks for the fixed target and 2 weeks for the forecast-based target.

The test starts from each policy's closing validation state. Each lead-time scenario gets an independent copy of the same state for that policy. Orders already in transit preserve their due dates. The unplanned delay changes actual lead time on newly placed orders from one week to two and leaves the planned lead time at one week. The third scenario uses two weeks for both planned and actual lead time while keeping the original safety buffer.

Unit fill is total fulfilled units divided by total sales-proxy units across the 26 weeks. Inventory value is the average weekly value of on-hand stock, calculated using the midpoint between start-of-week stock after receipts and closing stock. Each SKU's modeled cost is **60% of its quantity-weighted average training selling price**. In-transit stock is excluded from the value shown. Purchasing costs, payment terms, holding costs and the value of lost sales are unavailable. Cash conversion cycle and profit therefore remain outside the calculation.

## Which misses to investigate

The three largest gaps account for **8,296 of 17,331** unfilled units under the base forecast-based rule. They are candidates for a planner to review with sales, especially where a large wholesale order might be visible ahead of the weekly forecast cutoff.

| Week beginning | SKU | Product | Recorded sales proxy | Simulated unfilled units |
| --- | --- | --- | ---: | ---: |
| Jul 25, 2011 | `84568` | Girls alphabet iron-on patches | 4,384 | 3,178 |
| Oct 24, 2011 | `84077` | World War 2 gliders assorted designs | 5,328 | 2,751 |
| Nov 14, 2011 | `22197` | Small popcorn holder | 3,121 | 2,367 |

The underlying ledger is [available by SKU, week, policy and scenario](../results/inventory_replay.csv). In a parallel pilot, record reasons for large demand exceptions and track both aggregate unit fill and per-SKU service so high-volume products cannot hide recurring misses. Verify costs, on-hand stock, open purchase orders, and supplier lead-time distributions before using the policy for real purchasing.

## How to read the order list

The example uses the base policy with the highest held-out fill because neither rule hit the service target. The review week begins **Dec 5, 2011**, immediately after the last fully observed week. The list uses only information through Dec 4 and gives due dates for newly proposed orders. The proposals illustrate the rule on simulated inventory balances. The remaining partial week in the original sales history is outside the analysis.

## Limits on interpretation

This is a historical sales replay with a fixed observed sales proxy. A zero could reflect zero demand, stock unavailability, or listing changes. The same recorded sales series feeds both policies, regardless of their simulated shortages. The workbook lacks real inventory positions, unfulfilled orders, supplier lead times, and procurement costs, so the study estimates relative performance under explicit assumptions. The source is one historical retailer and the test includes only one half-year period. The comparison motivates a pilot with current operational data.
