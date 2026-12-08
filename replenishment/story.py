"""Package the published tables for the One Week Late 3D story."""

import argparse
import csv
import json

from .data import PANEL_START, ROOT, TEST_START, VALIDATION_START


def build_payload(results):
    with (results / "selected_products.csv").open(encoding="utf-8", newline="") as source:
        products = sorted(csv.DictReader(source), key=lambda row: row["sku"])
    sales = {row["sku"]: {} for row in products}
    with (results / "weekly_sales.csv").open(encoding="utf-8", newline="") as source:
        for row in csv.DictReader(source):
            sales[row["sku"]][row["week"]] = int(row["observed_sales_units"])
    weeks = sorted(next(iter(sales.values())))
    if weeks[0] != PANEL_START or any(sorted(units) != weeks for units in sales.values()):
        raise ValueError("Every shelf needs the same complete run of weeks.")
    return {
        "weeks": weeks,
        "validationStart": weeks.index(VALIDATION_START),
        "testStart": weeks.index(TEST_START),
        "shelves": [{
            "id": row["sku"], "store": row["store"], "sku": row["product_id"],
            "cost": float(row["training_unit_cost_cu"]), "opening": int(row["opening_validation_units"]),
            "sales": [sales[row["sku"]][week] for week in weeks],
        } for row in products],
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Fail if the story data is stale.")
    args = parser.parse_args()
    payload = json.dumps(build_payload(ROOT / "results"), separators=(",", ":")) + "\n"
    destination = ROOT / "docs" / "story-data.json"
    if args.check:
        if not destination.exists() or destination.read_text(encoding="utf-8") != payload:
            parser.exit(1, "Story data is out of date. Run python -m replenishment.story.\n")
    else:
        destination.write_text(payload, encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
