"""Run the recent retail replenishment case study and write public outputs."""

import argparse
from pathlib import Path

import matplotlib

matplotlib.use("Agg")

from matplotlib import pyplot as plt
from matplotlib.lines import Line2D
from matplotlib.ticker import FuncFormatter, MaxNLocator, PercentFormatter
import pandas as pd

from .data import N_STORE_SKUS, PANEL_END, ROOT, TEST_START, load_panel
from .model import FIXED, FORECAST, SCENARIOS, TARGET, compare_policies


def plot_tradeoff(summary, path):
    navy, teal, gray = "#253758", "#037F72", "#536273"
    colors = {FIXED: navy, FORECAST: teal}
    markers = {FIXED: "s", FORECAST: "o"}
    fig, axes = plt.subplots(1, 3, figsize=(12, 4.5), sharex=True, sharey=True)
    fig.patch.set_facecolor("#F4F7F9")
    fig.subplots_adjust(left=.085, bottom=.20, right=.97, top=.68, wspace=.12)
    fig.text(.085, .91, "Inventory and service under longer lead times", fontsize=21, weight="bold", color=navy)
    fig.text(.085, .847, "Feb–Apr 2026 test window  /  25 store–SKU pairs  /  simulated outcomes",
             fontsize=11, color=gray)

    x_min, x_max = summary.avg_inventory_cu.min(), summary.avg_inventory_cu.max()
    x_padding = max((x_max - x_min) * .32, 20)
    y_span = max(TARGET, summary.fill_rate.max()) - summary.fill_rate.min()
    y_padding = max(y_span * .18, .015)
    for ax, (scenario, _, _) in zip(axes, SCENARIOS, strict=True):
        ax.set_facecolor("#FFFFFF")
        ax.set_title(scenario, fontsize=12, weight="bold", color=navy, pad=12)
        ax.axhline(TARGET, color="#A65B29", linestyle=(0, (4, 3)), linewidth=1.1, zorder=1)
        ax.set_xlim(max(0, x_min - x_padding), x_max + x_padding)
        ax.set_ylim(summary.fill_rate.min() - y_padding, min(1.005, max(TARGET, summary.fill_rate.max()) + y_padding))
        ax.yaxis.set_major_formatter(PercentFormatter(1, decimals=0))
        ax.xaxis.set_major_formatter(FuncFormatter(lambda value, _: f"{value / 1_000:g}k"))
        ax.xaxis.set_major_locator(MaxNLocator(nbins=4))
        ax.yaxis.set_major_locator(MaxNLocator(nbins=5))
        ax.grid(axis="y", color="#DCE5EC", linewidth=.7, zorder=0)
        ax.tick_params(axis="both", length=0, pad=7, colors=gray, labelsize=9)
        for spine in ax.spines.values():
            spine.set_visible(False)
        for row in summary[summary.scenario == scenario].itertuples():
            ax.scatter(row.avg_inventory_cu, row.fill_rate, marker=markers[row.policy], s=100,
                       color=colors[row.policy], edgecolor="white", linewidth=1, zorder=3)

    axes[0].set_ylabel("Share of units filled", labelpad=11, color=navy, fontsize=10)
    fig.text(.525, .09, "Average modeled on-hand value (source currency units)", ha="center", color=navy, fontsize=10)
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
    usable = plan.stock_status.eq("Usable balance")
    position = (plan.observed_on_hand_units + plan.assumed_open_po_units).where(usable)
    periods = (pd.Timestamp(PANEL_END) - pd.Timestamp(TEST_START)).days // 7
    if (not terminal.equals(ledger.closing_units) or not demand.equals(ledger.demand_proxy_units)
            or not requested.equals(ledger.ordered_units) or not position.equals(plan.position_units)
            or not (plan.target_units - position).clip(lower=0).equals(plan.reorder_units)
            or ledger.duplicated(["scenario", "policy", "week", "sku"]).any()
            or len(ledger) != len(SCENARIOS) * 2 * periods * N_STORE_SKUS
            or summary.demand_units.nunique() != 1):
        raise ValueError("Policy replay failed the inventory, order, or demand reconciliation.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data-dir", type=Path, default=ROOT / "data" / "raw",
                        help="Directory for the two official Mendeley Data files. Download missing files.")
    parser.add_argument("--output", type=Path, default=ROOT / "results", help="Directory for the CSVs and chart.")
    args = parser.parse_args()

    try:
        weekly, products, audit = load_panel(args.data_dir)
    except (OSError, ValueError) as error:
        parser.exit(1, f"{error}\n")
    actual = weekly.pivot(index="week", columns="sku", values="observed_sales_units")
    final_stock = weekly[weekly.week == actual.index[-1]].set_index("sku").week_end_on_hand_units
    scores, calibration, summary, ledger, plan = compare_policies(actual, products, final_stock)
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
                                                     "avg_inventory_cu": "{:,.0f} CU".format}))
    print(f"\nReorder example: {plan.policy.iloc[0]}, {(plan.reorder_units > 0).sum()} store-SKU pairs, "
          f"{plan.reorder_units.sum():,} units for review week {plan.week.iloc[0].date()}")
    print(f"Balance exceptions: {plan.reorder_units.isna().sum()}")


if __name__ == "__main__":
    main()
