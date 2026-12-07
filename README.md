# Retail Replenishment and Inventory Tradeoffs

**Business question.** Can a weekly forecast-based reorder rule fill more demand for a UK online retailer while holding roughly the same inventory value?

**Result.** Across 25 products and 26 held-out weeks, the forecast-based rule improved simulated unit fill from **89.97% to 92.93% (+2.97 percentage points)** and left **7,277 fewer units unfilled**. Average modeled on-hand inventory was about **£20.46k under either rule**. Both rules missed the 95% target.

**Recommendation.** Run the forecast-based rule in parallel with the current planning process before using it to place orders. Review large orders with the sales team and verify supplier lead times first. An unexpected extra week of lead time lowered simulated fill to **86.21%**. Planning for the longer lead time recovered fill to **91.60%** while raising average inventory to **£21.18k**.

![Three scatter plots show unit fill versus average on-hand inventory. The forecast-based policy leads on service in each scenario. Every test result misses the 95% target.](results/inventory_tradeoff.png)

[Excel reorder list](results/reorder_plan.xlsx) · [Policy results](results/policy_summary.csv) · [Technical notes](docs/methodology.md)

## Results on held-out weeks

| Scenario | Fixed fill | Fixed inventory | Forecast-based fill | Forecast-based inventory |
| --- | ---: | ---: | ---: | ---: |
| One-week lead time | 89.97% | £20,457 | **92.93%** | £20,461 |
| Two weeks, with the rule still planning for one | 84.76% | £15,919 | **86.21%** | £15,986 |
| Two weeks, with the rule planning for two | 88.92% | £22,353 | **91.60%** | £21,181 |

Inventory is average on-hand value at modeled cost. The lower stock value in the unplanned delay scenario occurred alongside more unfilled demand. It would be misleading to interpret it as a saving. Three product-weeks accounted for **48%** of unfilled units under the forecast-based rule in the base case, so a planner could start by reviewing [those exceptions](docs/methodology.md#which-misses-to-investigate) with sales and suppliers.

## What the analysis does

1. **SQL transforms invoices into weekly sales.** SQLite classifies 1,067,371 source lines, isolates positive UK merchandise sales, chooses the 25 highest-volume products from training history with at least 26 weeks of sales, then creates a complete SKU-week panel.
2. **Python evaluates two forecasts chronologically.** A trailing four-week average beat last week's sales on validation WAPE and was selected before testing. On held-out weeks, WAPE was **62.30%** versus **71.20%** for the last-week baseline. Weekly errors remained material at the SKU level.
3. **An inventory replay measures the operating impact.** Both rules order weekly and were tuned to the same validation service objective. The fixed rule uses a training-period mean. The forecast-based rule updates its target as new weeks of sales become available.
4. **Excel turns the result into a planner's worklist.** The workbook contains 25 SKUs, their inventory positions and targets, and a worked order list for the next historical review week. It proposes **11,317 units across 20 SKUs** for review in the simulation.

The dataset contains transactions. The model uses sales as a demand proxy and assumes inventory balances, supplier lead times, and unit costs. All service and inventory outcomes are simulated. [UCI Online Retail II](https://doi.org/10.24432/C5CG6D)

## Reproduce the analysis

From the repository root, use Python 3.11 or newer. The published run used Python 3.12.

```sh
python -m venv .venv
```

Activate it with `.venv\Scripts\Activate.ps1` in PowerShell or `source .venv/bin/activate` on macOS and Linux.

```sh
python -m pip install -r requirements.txt
python -m unittest discover -s tests -v
python -m replenishment
```

The pipeline downloads the official UCI archive on first run and verifies its SHA-256 checksum. It recreates the result CSVs and chart in `results/`. Use `--output path/to/folder` to run into a separate directory. The Excel workbook is a formatted snapshot of the published results. Its matching [`reorder_plan.csv`](results/reorder_plan.csv) is recreated by the Python run.

| Review this | Find it here |
| --- | --- |
| Invoice rules and weekly SQL | [`sql/weekly_sales.sql`](sql/weekly_sales.sql) and [`source_audit.csv`](results/source_audit.csv) |
| Forecasting and inventory timing | [`replenishment/model.py`](replenishment/model.py) and [`tests/test_model.py`](tests/test_model.py) |
| Forecast results and buffer selection | [`forecast_scores.csv`](results/forecast_scores.csv) and [`buffer_calibration.csv`](results/buffer_calibration.csv) |
| Unit-by-unit audit at SKU-week level | [`inventory_replay.csv`](results/inventory_replay.csv) |

## Coursera course connection

This independent case study applies concepts from Rutgers University’s *Supply Chain Analytics Essentials* on Coursera. **Sell** informs the demand planning baseline. **Make** informs the weekly inventory policy and service target. **Supply Chain Analytics Impact** informs the use of inventory value to discuss working capital. [Course syllabus](https://www.coursera.org/learn/supply-chain-analytics-essentials)

Data credit goes to Daqing Chen, *Online Retail II* (2012), UCI Machine Learning Repository, CC BY 4.0. The repository shares derived sales aggregates and simulation outputs. [Dataset and license](https://archive.ics.uci.edu/dataset/502/online+retail+ii)
