"""Run the complete UCI case study and write the public analysis outputs."""

import argparse
from pathlib import Path

import matplotlib

matplotlib.use("Agg")

from matplotlib import pyplot as plt
from matplotlib.lines import Line2D
from matplotlib.ticker import FuncFormatter, MaxNLocator, PercentFormatter
import pandas as pd

from .data import ROOT, load_panel
from .model import FIXED, FORECAST, SCENARIOS, TARGET, compare_policies


def plot_tradeoff(summary, path):
    navy, teal, gray = "#253758", "#037F72", "#536273"
    colors = {FIXED: navy, FORECAST: teal}
    markers = {FIXED: "s", FORECAST: "o"}
    fig, axes = plt.subplots(1, 3, figsize=(12, 4.5), sharex=True, sharey=True)
    fig.patch.set_facecolor("#F4F7F9")
    fig.subplots_adjust(left=.085, bottom=.20, right=.97, top=.68, wspace=.12)
    fig.text(.085, .91, "Inventory and service under longer lead times", fontsize=21, weight="bold", color=navy)
    fig.text(.085, .847, "26-week historical replay  /  25 UK retail products  /  simulated outcomes",
             fontsize=11, color=gray)

    x_min, x_max = summary.avg_inventory_gbp.min(), summary.avg_inventory_gbp.max()
    x_padding = (x_max - x_min) * .32
    y_span = max(TARGET, summary.fill_rate.max()) - summary.fill_rate.min()
    y_padding = max(y_span * .18, .015)
    for ax, (scenario, _, _) in zip(axes, SCENARIOS, strict=True):
        ax.set_facecolor("#FFFFFF")
        ax.set_title(scenario, fontsize=12, weight="bold", color=navy, pad=12)
        ax.axhline(TARGET, color="#A65B29", linestyle=(0, (4, 3)), linewidth=1.1, zorder=1)
        ax.set_xlim(max(0, x_min - x_padding), x_max + x_padding)
        ax.set_ylim(summary.fill_rate.min() - y_padding, max(TARGET, summary.fill_rate.max()) + y_padding)
        ax.yaxis.set_major_formatter(PercentFormatter(1, decimals=0))
        ax.xaxis.set_major_formatter(FuncFormatter(lambda value, _: f"£{value / 1_000:g}k"))
        ax.xaxis.set_major_locator(MaxNLocator(nbins=4))
        ax.yaxis.set_major_locator(MaxNLocator(nbins=5))
        ax.grid(axis="y", color="#DCE5EC", linewidth=.7, zorder=0)
        ax.tick_params(axis="both", length=0, pad=7, colors=gray, labelsize=9)
        for spine in ax.spines.values():
            spine.set_visible(False)
        for row in summary[summary.scenario == scenario].itertuples():
            ax.scatter(row.avg_inventory_gbp, row.fill_rate, marker=markers[row.policy], s=100,
                       color=colors[row.policy], edgecolor="white", linewidth=1, zorder=3)

    axes[0].set_ylabel("Share of units filled", labelpad=11, color=navy, fontsize=10)
    fig.text(.525, .09, "Average value of on-hand inventory (GBP)", ha="center", color=navy, fontsize=10)
    legend = [Line2D([0], [0], color=colors[p], marker=markers[p], linestyle="none", label=p) for p in colors]
    legend.append(Line2D([0], [0], color="#A65B29", linestyle="--", label="95% unit fill target"))
    fig.legend(handles=legend, loc="center left", bbox_to_anchor=(.079, .77),
               ncol=3, frameon=False, fontsize=10, labelcolor=gray)
    fig.savefig(path, dpi=150, facecolor=fig.get_facecolor())
    plt.close(fig)


def verify_outputs(summary, ledger, plan):
    terminal = ledger.opening_units + ledger.received_units - ledger.fulfilled_units
    demand = ledger.fulfilled_units + ledger.unfilled_units
    requested = (ledger.target_units - ledger.inventory_position_units).clip(lower=0)
    position = plan.on_hand_before_receipt_units + plan.due_at_review_units + plan.other_open_po_units
    if (not terminal.equals(ledger.closing_units) or not demand.equals(ledger.demand_proxy_units)
            or not requested.equals(ledger.ordered_units) or not position.equals(plan.position_units)
            or not (plan.target_units - position).clip(lower=0).equals(plan.reorder_units)
            or ledger.duplicated(["scenario", "policy", "week", "sku"]).any()
            or len(ledger) != len(SCENARIOS) * 2 * 26 * 25
            or summary.demand_units.nunique() != 1):
        raise ValueError("Policy replay failed the inventory, order, or demand reconciliation.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive", type=Path, default=ROOT / "data" / "raw" / "online_retail_ii.zip",
                        help="Path to the UCI archive. Download it if missing.")
    parser.add_argument("--output", type=Path, default=ROOT / "results", help="Directory for the CSVs and chart.")
    args = parser.parse_args()

    weekly, products, audit = load_panel(args.archive)
    actual = weekly.pivot(index="week", columns="sku", values="units")
    scores, calibration, summary, ledger, plan = compare_policies(actual, products)
    verify_outputs(summary, ledger, plan)

    args.output.mkdir(parents=True, exist_ok=True)
    tables = {
        "source_audit": audit, "selected_products": products, "weekly_sales": weekly,
        "forecast_scores": scores, "buffer_calibration": calibration, "policy_summary": summary,
        "inventory_replay": ledger, "reorder_plan": plan,
    }
    for name, table in tables.items():
        table.to_csv(args.output / f"{name}.csv", index=False, date_format="%Y-%m-%d",
                     float_format="%.8f", lineterminator="\n")
    plot_tradeoff(summary, args.output / "inventory_tradeoff.png")
    print(summary.to_string(index=False, formatters={"fill_rate": "{:.2%}".format,
                                                     "avg_inventory_gbp": "GBP {:,.0f}".format}))
    print(f"\nReorder example: {plan.policy.iloc[0]}, {(plan.reorder_units > 0).sum()} SKUs, "
          f"{plan.reorder_units.sum():,} units for review week {plan.week.iloc[0].date()}")


if __name__ == "__main__":
    main()
