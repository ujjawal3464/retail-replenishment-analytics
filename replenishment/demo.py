"""Refresh the GitHub Pages walkthrough from the published analysis CSVs."""

import argparse
import csv
import json
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
SCENARIOS = ("Base", "Unplanned delay", "Planned longer lead time")
POLICIES = ("Fixed target", "Forecast-based target")


def read_csv(path):
    with path.open(encoding="utf-8", newline="") as source:
        return list(csv.DictReader(source))


def optional_int(value):
    return int(value) if value else None


def build_payload(results):
    summary = read_csv(results / "policy_summary.csv")
    ledger = read_csv(results / "inventory_replay.csv")
    worklist = read_csv(results / "reorder_plan.csv")
    scenarios = []
    for name in SCENARIOS:
        pair = [next(row for row in summary if (row["scenario"], row["policy"]) == (name, policy))
                for policy in POLICIES]
        scenarios.append({
            "plannedWeeks": int(pair[0]["planned_lead_weeks"]),
            "actualWeeks": int(pair[0]["realized_lead_weeks"]),
            "policies": [{
                "name": row["policy"], "fill": float(row["fill_rate"]),
                "value": float(row["avg_inventory_cu"]), "fulfilled": int(row["fulfilled_units"]),
                "demand": int(row["demand_units"]),
            } for row in pair],
        })
    orders = [{
        "store": row["store"], "sku": row["product_id"], "onHand": optional_int(row["observed_on_hand_units"]),
        "target": int(row["target_units"]), "quantity": optional_int(row["reorder_units"]),
        "action": row["review_action"],
    } for row in worklist]
    candidates = {row["sku"]: {} for row in worklist if row["observed_on_hand_units"] == "0"
                  and (optional_int(row["reorder_units"]) or 0) > 0}
    for row in ledger:
        if row["scenario"] == "Base" and row["sku"] in candidates:
            history = candidates[row["sku"]].setdefault(row["policy"], [])
            history.append({"week": row["week"], "target": int(row["target_units"])})
    for histories in candidates.values():
        for policy, history in histories.items():
            histories[policy] = sorted(history, key=lambda row: row["week"])[-6:]
    # Choose a real order that also illustrates how the weekly target can move.
    example_sku = max(candidates, key=lambda sku: len({row["target"] for row in candidates[sku][POLICIES[1]]}))
    return {
        "weeks": len({row["week"] for row in ledger}), "pairs": len(orders),
        "reviewDate": worklist[0]["week"], "stockDate": worklist[0]["stock_as_of"],
        "scenarios": scenarios, "orders": orders, "exampleSku": example_sku,
        "exampleTargets": [candidates[example_sku][policy] for policy in POLICIES],
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Fail if the published payload is stale.")
    args = parser.parse_args()
    payload = json.dumps(build_payload(ROOT / "results"), indent=2) + "\n"
    destination = ROOT / "docs" / "demo-data.json"
    if args.check:
        if not destination.exists() or destination.read_text(encoding="utf-8") != payload:
            parser.exit(1, "Dashboard data is out of date. Run python -m replenishment.demo.\n")
    else:
        destination.write_text(payload, encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
