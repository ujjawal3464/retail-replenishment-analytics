# Retail Replenishment and Inventory Tradeoffs

**Business question.** Should a planner reset weekly reorder targets using a rolling sales forecast or keep a fixed target for the same items?

**Result.** On **11 held-out weeks from February to April 2026**, the fixed target filled **93.94%** of the 132 observed sales units in the simulation, compared with **92.42%** for the forecast-based target. It also held **4.9% less modeled inventory value**. The service difference was two units across 25 store–SKU pairs, so it is weak evidence for a broad policy change. Both rules fell short of the 95% service target.

**Recommendation.** Keep the fixed target as the benchmark for a longer trial on this cohort. Prioritize checking stock balances and supplier lead times. An unplanned extra week of lead time took the fixed rule down to **87.12% fill**. Updating the rule's planned lead time recovered it to **90.15%**.

![Fill rate versus modeled on-hand inventory in the base, unplanned delay, and planned longer lead time scenarios. Every test result misses the 95% target.](results/inventory_tradeoff.png)

[Excel reorder list](results/reorder_plan.xlsx) · [Policy results](results/policy_summary.csv) · [Technical notes](docs/methodology.md)

## Results on held-out weeks

| Lead-time scenario | Fixed fill | Fixed on hand (CU) | Forecast-based fill | Forecast-based on hand (CU) |
| --- | ---: | ---: | ---: | ---: |
| One week as planned | **93.94%** | 9,344 | 92.42% | 9,825 |
| Two weeks, still planning for one | **87.12%** | 8,946 | 85.61% | 9,492 |
| Two weeks, planning for two | 90.15% | 9,643 | **90.91%** | 10,055 |

On-hand value uses each item's historical COGS per sold unit. **CU** denotes source currency units because the dataset does not identify a currency. Sales and stock balances come from the published records. The policy outcomes are simulated using realized sales as a demand proxy. The source panel had **390 explicitly zero-stock days** and **55 negative-balance days** among 1,519 observed store–SKU days in the test. An additional 406 days had no balance interval. True unmet demand is unknown.

## What the project delivers

1. **A matched sales and stock panel.** SQLite cleans daily sales records, selects the training cohort, and joins stock intervals to calendar dates. The source covers **June 2025 through April 2026**. The modeled cohort contains 25 store–SKU pairs across 16 stores.
2. **A forecast backtest and policy replay.** Python compares last week's sales with a trailing four-week average, selects on validation, and tunes both inventory policies against the same 95% service target. The forecast errors remained high for intermittent sales. [Forecast scores](results/forecast_scores.csv) · [Buffer calibration](results/buffer_calibration.csv)
3. **A reorder worklist grounded in recorded balances.** The April 20, 2026 review uses the preceding day's recorded stock and assumes zero open PO units by default. The workbook proposes **99 units across 19 store–SKU pairs**, holds two, and flags four balances for review before any order quantity is proposed. [CSV worklist](results/reorder_plan.csv)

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

The pipeline fetches two Mendeley Data v1 CSVs (about 139 MB combined) and verifies their SHA-256 checksums. If the automatic download is unavailable, place `retail_sales_ml_apl.csv` and `retail_inventory_ml_apl.csv` from the [dataset page](https://doi.org/10.17632/27x8mjm8k4.1) in `data/raw/` and rerun. Use `--data-dir` to point to another source folder and `--output` for a separate results folder. Python recreates the result CSVs and chart. The Excel workbook is a formatted planner's view of the published worklist with live formulas for inventory position, quantity, and order value.

| Review this | Find it here |
| --- | --- |
| Sales rules, stock date joins, and source checks | [`weekly_sales.sql`](sql/weekly_sales.sql) · [`source_audit.csv`](results/source_audit.csv) |
| Inventory timing and balance guardrails | [`model.py`](replenishment/model.py) · [`test_model.py`](tests/test_model.py) |
| Source panel and unit-by-unit replay | [`weekly_sales.csv`](results/weekly_sales.csv) · [`inventory_replay.csv`](results/inventory_replay.csv) |

## Coursera course connection

This independent project applies *Supply Chain Analytics Essentials* from Rutgers University on Coursera. **Sell** informs the forecast evaluation. **Make** informs the inventory policy and service target. **Supply Chain Analytics Impact** informs the use of on-hand value as a working-capital measure. [Course syllabus](https://www.coursera.org/learn/supply-chain-analytics-essentials)

**Data credit.** Jimmy Smith (2026), *Retail Transactions and Stocks Data*, v1, Mendeley Data, CC BY 4.0. The repository shares derived aggregates and simulations from the source tables. [Dataset and license](https://doi.org/10.17632/27x8mjm8k4.1)
