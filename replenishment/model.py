"""Compare forecasts and replay a lost-sales inventory system week by week."""

from dataclasses import dataclass

import numpy as np
import pandas as pd

from .data import TEST_START, VALIDATION_START

TARGET = 0.95
BASE_LEAD_WEEKS = 1
BUFFER_GRID = tuple(np.arange(0, 12.01, 0.25))
FIXED = "Fixed target"
FORECAST = "Forecast-based target"
SCENARIOS = (
    ("Base", 1, 1),
    ("Unplanned delay", 1, 2),
    ("Planned longer lead time", 2, 2),
)


@dataclass
class InventoryState:
    on_hand: np.ndarray
    receipts: dict[int, np.ndarray]

    def copy(self):
        return InventoryState(self.on_hand.copy(), {week: units.copy() for week, units in self.receipts.items()})


def forecast_series(sales):
    observed = sales.shift(1)
    return {"Last week": observed, "Trailing 4 weeks": observed.rolling(4).mean()}


def forecast_scores(actual, forecasts):
    rows = []
    windows = {
        "Validation": (actual.index >= VALIDATION_START) & (actual.index < TEST_START),
        "Test": actual.index >= TEST_START,
    }
    for period, window in windows.items():
        values = actual.loc[window].to_numpy()
        for model, estimates in forecasts.items():
            errors = estimates.loc[window].to_numpy() - values
            rows.append({"period": period, "model": model,
                         "wape": np.abs(errors).sum() / values.sum(), "bias": errors.sum() / values.sum()})
    return pd.DataFrame(rows)


def order_up_to(signal, weekly_training_mean, buffer_weeks, planned_lead):
    return np.ceil((planned_lead + 1) * signal + buffer_weeks * weekly_training_mean).astype(int)


def place_order(state, week_number, target, realized_lead):
    """Receive due orders, compute position, and schedule new orders in units."""
    if realized_lead < 1:
        raise ValueError("A replenishment order must arrive in a later week.")
    arriving = state.receipts.pop(week_number, np.zeros_like(state.on_hand))
    state.on_hand += arriving
    in_transit = sum(state.receipts.values(), start=np.zeros_like(state.on_hand))
    position = state.on_hand + in_transit
    quantity = np.maximum(0, target - position)
    week_due = week_number + realized_lead
    existing = state.receipts.get(week_due, np.zeros_like(state.on_hand))
    state.receipts[week_due] = existing + quantity
    return arriving, in_transit, position, quantity


def replay(actual, targets, opening_state, start_week, realized_lead):
    """Use known targets, then reveal actual sales as each simulated week closes."""
    state = opening_state.copy()
    records = []
    for offset, (demand, target) in enumerate(zip(actual.to_numpy(), targets, strict=True)):
        week_number = start_week + offset
        prior = state.on_hand.copy()
        arriving, in_transit, position, order = place_order(state, week_number, target, realized_lead)
        served = np.minimum(state.on_hand, demand)
        state.on_hand -= served
        records.append(pd.DataFrame({
            "week": actual.index[offset], "sku": actual.columns, "demand_proxy_units": demand,
            "opening_units": prior, "received_units": arriving, "in_transit_before_order_units": in_transit,
            "inventory_position_units": position, "target_units": target, "ordered_units": order,
            "fulfilled_units": served, "unfilled_units": demand - served,
            "closing_units": state.on_hand.copy(),
        }))
    return pd.concat(records, ignore_index=True), state


def with_inventory_value(detail, costs):
    average_on_hand = (detail.opening_units + detail.received_units + detail.closing_units) / 2
    return detail.assign(average_on_hand_units=average_on_hand,
                         average_on_hand_cu=average_on_hand * detail.sku.map(costs))


def inventory_metrics(detail):
    demand = int(detail.demand_proxy_units.sum())
    fulfilled = int(detail.fulfilled_units.sum())
    return {
        "fill_rate": fulfilled / demand,
        "avg_inventory_cu": detail.groupby("week").average_on_hand_cu.sum().mean(),
        "avg_inventory_units": detail.groupby("week").average_on_hand_units.sum().mean(),
        "demand_units": demand,
        "fulfilled_units": fulfilled,
        "unfilled_units": demand - fulfilled,
    }


def choose_policy(rows):
    """Meet the fill target at minimum inventory, or rank by fill if no row qualifies."""
    feasible = rows[rows.fill_rate >= TARGET]
    if feasible.empty:
        return rows.sort_values(["fill_rate", "avg_inventory_cu"], ascending=[False, True]).iloc[0]
    return feasible.sort_values(["avg_inventory_cu", "fill_rate"], ascending=[True, False]).iloc[0]


def build_reorder_list(actual, products, review_stock, policy, selected_forecast, mean_units):
    next_signal = mean_units
    if policy.policy == FORECAST:
        last_weeks = 1 if selected_forecast == "Last week" else 4
        next_signal = actual.tail(last_weeks).mean().to_numpy()

    targets = order_up_to(next_signal, mean_units, policy.buffer_weeks, BASE_LEAD_WEEKS)
    review_week = actual.index[-1] + pd.Timedelta(weeks=1)
    plan = pd.DataFrame({
        "week": review_week, "stock_as_of": review_week - pd.Timedelta(days=1),
        "policy": policy.policy, "sku": actual.columns, "weekly_planning_units": next_signal,
        "observed_on_hand_units": review_stock.reindex(actual.columns).to_numpy(dtype=float, na_value=np.nan),
        "assumed_open_po_units": 0, "target_units": targets,
    }).merge(products[["sku", "store", "product_id", "product", "training_unit_cost_cu"]],
             on="sku", validate="one_to_one")

    balance = plan.observed_on_hand_units
    plan["stock_status"] = np.select([balance.isna(), balance < 0], ["Missing balance", "Negative balance"],
                                     default="Usable balance")
    plan["position_units"] = (balance + plan.assumed_open_po_units).where(balance.ge(0)).astype("Int64")
    plan["reorder_units"] = (plan.target_units - plan.position_units).clip(lower=0).astype("Int64")
    plan["reorder_value_cu"] = plan.reorder_units * plan.training_unit_cost_cu
    positive_order = plan.reorder_units.gt(0).to_numpy(dtype=bool, na_value=False)
    plan["review_action"] = np.select([balance.isna(), balance < 0, positive_order],
                                      ["Check missing balance", "Check negative balance", "Reorder"], default="Hold")
    receipt_week = review_week + pd.Timedelta(weeks=BASE_LEAD_WEEKS)
    plan["expected_receipt_week"] = pd.Series(receipt_week, index=plan.index).where(plan.reorder_units.gt(0))
    plan["observed_on_hand_units"] = balance.astype("Int64")
    return plan.sort_values(["reorder_units", "sku"], ascending=[False, True])


def compare_policies(actual, products, review_stock):
    training = actual.loc[actual.index < VALIDATION_START]
    validation = actual.loc[(actual.index >= VALIDATION_START) & (actual.index < TEST_START)]
    test = actual.loc[actual.index >= TEST_START]
    mean_units = training.mean().to_numpy()
    indexed = products.set_index("sku").reindex(actual.columns)
    costs = indexed.training_unit_cost_cu
    initial_state = InventoryState(indexed.opening_validation_units.to_numpy(dtype=int), {})

    forecasts = forecast_series(actual)
    scores = forecast_scores(actual, forecasts)
    selected = scores[scores.period == "Validation"].sort_values(["wape", "model"]).iloc[0].model
    scores["selected_on_validation"] = scores.model == selected
    rolling = forecasts[selected]
    signals = {FIXED: np.broadcast_to(mean_units, actual.shape), FORECAST: rolling.to_numpy()}
    validation_start = len(training)
    test_start = validation_start + len(validation)

    trials, ledgers, outcomes = [], [], []
    for policy, signal in signals.items():
        validation_signal = signal[validation_start:test_start]
        candidates, states = [], {}
        for buffer in BUFFER_GRID:
            target = order_up_to(validation_signal, mean_units, buffer, BASE_LEAD_WEEKS)
            detail, state = replay(validation, target, initial_state, validation_start, BASE_LEAD_WEEKS)
            candidates.append({"policy": policy, "buffer_weeks": buffer,
                               **inventory_metrics(with_inventory_value(detail, costs))})
            states[buffer] = state
        shortlist = pd.DataFrame(candidates)
        buffer = choose_policy(shortlist).buffer_weeks
        trials.append(shortlist.assign(selected=shortlist.buffer_weeks == buffer))

        for scenario, planned, realized in SCENARIOS:
            target = order_up_to(signal[test_start:], mean_units, buffer, planned)
            detail, _ = replay(test, target, states[buffer], test_start, realized)
            detail = with_inventory_value(detail, costs).assign(policy=policy, scenario=scenario)
            ledgers.append(detail)
            outcomes.append({"scenario": scenario, "policy": policy, "buffer_weeks": buffer,
                             "planned_lead_weeks": planned, "realized_lead_weeks": realized,
                             **inventory_metrics(detail)})

    summary = pd.DataFrame(outcomes)
    pilot = choose_policy(summary[summary.scenario == "Base"])
    plan = build_reorder_list(actual, products, review_stock, pilot, selected, mean_units)

    return scores, pd.concat(trials, ignore_index=True), summary, pd.concat(ledgers, ignore_index=True), plan
