# One Week Late

[![A miniature 3D town of 16 shoe stores. With deliveries on time, 8 sales are missed. A week late, 17 are missed.](docs/story-preview.gif)](https://ujjawal3464.github.io/retail-replenishment-analytics/)

### [▶ Watch the narrated 3D story, then take the controls](https://ujjawal3464.github.io/retail-replenishment-analytics/)

**The problem.** Order too little and a store loses sales. Order too much and money sits on the shelf. A late truck makes both harder.

**The method.** Each week, set a stock target, subtract what's on the shelf and on the way, and order the rest. I tested a steady target against one that follows last week's sales, on 11 weeks neither had seen.

**The impact.** With the steady target:

| Deliveries | Missed sales, of 132 | Sales filled |
| --- | ---: | ---: |
| On time | **8** | 93.9% |
| A week late | **17** | 87.1% |
| A week late, and planned for | **13** | 90.2% |

**What it means.** Late deliveries matter far more than the choice of rule, where two missed sales is too close to call. Three of the 25 shelves take every miss.

**My decision.** Use the steady target, plan for real delivery times, and check fast-selling shelves weekly. Pilot it before any rollout, because it still falls short of the 95% goal.

These are simulated results from real sales and stock records, June 2025 to April 2026. [All six results](results/policy_summary.csv) · [Source data](https://doi.org/10.17632/27x8mjm8k4.1)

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
<summary>Reproduce the analysis and refresh the 3D story</summary>

Use Python 3.11 or newer. Create and activate a virtual environment in your preferred shell, then run:

```sh
python -m pip install -r requirements.txt
python -m unittest discover -s tests -v
python -m replenishment
python -m replenishment.demo
python -m replenishment.story
```

The pipeline verifies the checksums of the Mendeley Data v1 downloads. You can also place `retail_sales_ml_apl.csv` and `retail_inventory_ml_apl.csv` in `data/raw/` before running it. Use `--data-dir` to select a different source folder and `--output` to write results elsewhere. To view the 3D story locally, run `python -m http.server 8000 --directory docs` and open `http://localhost:8000/`. Check the 3D story against the published results with `node --test tests/*.mjs`. The earlier [single-shelf simulator](https://ujjawal3464.github.io/retail-replenishment-analytics/simulator.html) is still available.

</details>

This independent project applies demand planning, inventory management, and working-capital concepts from Rutgers’ [Supply Chain Analytics Essentials](https://www.coursera.org/learn/supply-chain-analytics-essentials) on Coursera. Data credit goes to Jimmy Smith (2026), *Retail Transactions and Stocks Data*, v1, Mendeley Data, [CC BY 4.0](https://doi.org/10.17632/27x8mjm8k4.1).
