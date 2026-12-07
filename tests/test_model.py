import unittest

import numpy as np
import pandas as pd

from replenishment.model import InventoryState, choose_policy, forecast_series, order_up_to, replay


class ReplenishmentTests(unittest.TestCase):
    def test_forecasts_use_completed_weeks_only(self):
        sales = pd.DataFrame({"A": [2, 4, 6, 8, 99]})
        forecasts = forecast_series(sales)
        self.assertEqual(forecasts["Last week"].iloc[-1]["A"], 8)
        self.assertEqual(forecasts["Trailing 4 weeks"].iloc[-1]["A"], 5)

    def test_order_target_includes_next_review_and_rounds_up(self):
        result = order_up_to(np.array([3.1]), np.array([2]), .25, 2)
        self.assertEqual(result.tolist(), [10])

    def test_open_orders_count_in_position_and_arrive_on_schedule(self):
        actual = pd.DataFrame({"A": [4, 2, 4]}, index=pd.date_range("2011-06-06", periods=3, freq="7D"))
        target = np.array([[10], [10], [10]])
        opening = InventoryState(np.array([3]), {1: np.array([2])})
        detail, state = replay(actual, target, opening, 0, realized_lead=2)
        self.assertEqual(detail.inventory_position_units.tolist(), [5, 7, 8])
        self.assertEqual(detail.ordered_units.tolist(), [5, 3, 2])
        self.assertEqual(detail.received_units.tolist(), [0, 2, 5])
        self.assertEqual(detail.unfilled_units.tolist(), [1, 0, 0])
        self.assertEqual(detail.closing_units.tolist(), [0, 0, 1])
        self.assertEqual(state.receipts[3].tolist(), [3])
        self.assertEqual(opening.on_hand.tolist(), [3])
        self.assertEqual(opening.receipts[1].tolist(), [2])

    def test_policy_selection_respects_service_threshold(self):
        cases = pd.DataFrame({"fill_rate": [.94, .95, .98], "avg_inventory_gbp": [40, 60, 70]})
        self.assertEqual(choose_policy(cases).name, 1)
        self.assertEqual(choose_policy(cases.assign(fill_rate=[.92, .93, .91])).name, 1)


if __name__ == "__main__":
    unittest.main()
