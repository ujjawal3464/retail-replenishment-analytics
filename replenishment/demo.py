"""Refresh the live store demo's example from the published reorder list."""

import argparse
import csv
import json
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
EXAMPLE = "STR-1026/PROD-140871"


def build_payload(path):
    with path.open(encoding="utf-8", newline="") as source:
        order = next(row for row in csv.DictReader(source) if row["sku"] == EXAMPLE)
    if int(order["observed_on_hand_units"]) != 0 or int(order["reorder_units"]) != 8:
        raise ValueError("The demonstration scene expects the selected empty shelf and its eight-unit order.")
    return {
        "store": order["store"],
        "sku": order["product_id"],
        "stockDate": order["stock_as_of"],
        "reviewDate": order["week"],
        "orderUnits": int(order["reorder_units"]),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Fail if the example data is stale.")
    args = parser.parse_args()
    payload = json.dumps(build_payload(ROOT / "results" / "reorder_plan.csv"), indent=2) + "\n"
    destination = ROOT / "docs" / "demo-data.json"
    if args.check:
        if not destination.exists() or destination.read_text(encoding="utf-8") != payload:
            parser.exit(1, "Simulator example is out of date. Run python -m replenishment.demo.\n")
    else:
        destination.write_text(payload, encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
