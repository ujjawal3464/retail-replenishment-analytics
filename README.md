# Retail Replenishment and Inventory Tradeoffs

[**Run the live store simulator**](https://ujjawal3464.github.io/retail-replenishment-analytics/?play=1#walkthrough) · [Download the Excel reorder list](results/reorder_plan.xlsx)

Watch a truck unload cartons, shoppers take them off the shelf, and the store send a new order. Change shopper traffic, delivery time, or the reorder point to see how the shelf and purchase orders respond. The simulator starts with an eight-unit order from the April 20 example. Timing and reorder settings are for demonstration.

**The question.** Should a buyer keep a steady stock target or update it every week using a sales forecast?

**The result.** The fixed rule filled **93.94%** of units in the simulation versus **92.42%** for the forecast-based rule, with **4.9% less inventory value**. That was a difference of two units. Both rules missed the 95% target.

**What mattered more.** When a delivery took an extra week in the project backtest, the fixed rule’s fill rate dropped to **87.12%**. [Compare all three backtest scenarios](results/policy_summary.csv)

The project uses real sales and recorded stock from June 2025 to April 2026. We prepared the data in SQL and replayed the two ordering rules in Python across **25 store–SKU pairs and 11 test weeks**. The results are simulated. [Source data](https://doi.org/10.17632/27x8mjm8k4.1) · [Results table](results/policy_summary.csv)

## One stock cycle in motion

[![A truck unloads cartons, shoppers check out, stock hits three, and a five-unit reorder brings the next truck.](docs/store-preview.gif)](https://ujjawal3464.github.io/retail-replenishment-analytics/?play=1#walkthrough)

## Excel reorder list preview

The April 20, 2026 review shows **99 units to order** and **four balances to check**. Here are four rows from the worklist.

| Store | Product | On hand | Target | Reorder | Action |
| --- | --- | ---: | ---: | ---: | --- |
| STR-1006 | PROD-100439 | 0 | 9 | **9** | Order |
| STR-1074 | PROD-140871 | 8 | 8 | 0 | Hold |
| STR-1044 | PROD-100805 | — | 7 | — | Check missing balance |
| STR-1075 | PROD-100439 | −7 | 9 | — | Check negative balance |

The workbook starts with zero open purchase orders as an assumption. Enter a confirmed quantity and Excel updates the reorder amount. [Download the workbook](results/reorder_plan.xlsx) · [View all rows](results/reorder_plan.csv)

## How the analysis works

- **SQL** matches store-level sales and stock. [Data preparation](sql/weekly_sales.sql) · [Source audit](results/source_audit.csv)
- **Python** tests the reorder rules and delivery scenarios. [Inventory model](replenishment/model.py) · [Tests](tests/test_model.py)
- **Methodology** explains the assumptions, the date split, and what the results can support. [Technical notes](docs/methodology.md) · [Static chart](results/inventory_tradeoff.png)

<details>
<summary>Reproduce the analysis and refresh the simulator example</summary>

Use Python 3.11 or newer. Create and activate a virtual environment in your preferred shell, then run:

```sh
python -m pip install -r requirements.txt
python -m unittest discover -s tests -v
python -m replenishment
python -m replenishment.demo
```

The pipeline verifies the checksums of the Mendeley Data v1 downloads. You can also place `retail_sales_ml_apl.csv` and `retail_inventory_ml_apl.csv` in `data/raw/` before running it. Use `--data-dir` to select a different source folder and `--output` to write results elsewhere. To view the simulator locally, run `python -m http.server 8000 --directory docs` and open `http://localhost:8000/`. The simulation logic can be checked with `node --test tests/test_simulation.mjs`.

</details>

This independent project applies demand planning, inventory management, and working-capital concepts from Rutgers’ [Supply Chain Analytics Essentials](https://www.coursera.org/learn/supply-chain-analytics-essentials) on Coursera. Data credit goes to Jimmy Smith (2026), *Retail Transactions and Stocks Data*, v1, Mendeley Data, [CC BY 4.0](https://doi.org/10.17632/27x8mjm8k4.1).
