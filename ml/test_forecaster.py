#!/usr/bin/env python3
"""
Unit and Integration Tests for Python Demand Forecaster
"""

import unittest
from datetime import date
from forecaster import evaluate_forecast_models, generate_forecasts_for_items, get_next_month_dates


class TestForecaster(unittest.TestCase):
    def test_next_month_dates_generation(self):
        # From October 2026, next month should be November 2026 (30 days)
        ref_date = date(2026, 10, 15)
        dates = get_next_month_dates(ref_date)
        self.assertEqual(len(dates), 30)
        self.assertEqual(dates[0], date(2026, 11, 1))
        self.assertEqual(dates[-1], date(2026, 11, 30))

    def test_insufficient_data_handling(self):
        # Only 3 records (less than 14)
        sample_records = [
            {"date": "2026-10-01", "foodItem": "item1", "quantityPrepared": 50, "quantitySold": 45, "leftoverQuantity": 5},
            {"date": "2026-10-02", "foodItem": "item1", "quantityPrepared": 50, "quantitySold": 40, "leftoverQuantity": 10},
            {"date": "2026-10-03", "foodItem": "item1", "quantityPrepared": 60, "quantitySold": 50, "leftoverQuantity": 10}
        ]
        items = [{"_id": "item1", "name": "Veg Thali", "portionUnit": "plate"}]
        
        result = generate_forecasts_for_items(
            historical_records=sample_records,
            food_items=items,
            safety_margin_percent=5.0,
            target_dates=[date(2026, 11, 1), date(2026, 11, 2)]
        )

        item_res = result["resultsByItem"][0]
        self.assertFalse(item_res["trainingCoverage"]["isDataSufficient"])
        self.assertIn("Limited historical data", item_res["trainingCoverage"]["warningMessage"])
        self.assertEqual(len(item_res["dailyForecasts"]), 2)

    def test_zero_historical_demand_handling(self):
        # Item with zero records
        items = [{"_id": "item2", "name": "New Item", "portionUnit": "bowl"}]
        result = generate_forecasts_for_items(
            historical_records=[],
            food_items=items,
            target_dates=[date(2026, 11, 1)]
        )
        forecast = result["resultsByItem"][0]["dailyForecasts"][0]
        self.assertEqual(forecast["predictedDemand"], 0)
        self.assertEqual(forecast["recommendedPreparation"], 0)

    def test_high_leftover_safety_buffer_adjustment(self):
        # 100 prepared, 70 sold -> 30 leftover (30% leftover rate > 15%)
        sample_records = [
            {"date": f"2026-10-{i:02d}", "foodItem": "item3", "quantityPrepared": 100, "quantitySold": 70, "leftoverQuantity": 30}
            for i in range(1, 15)
        ]
        items = [{"_id": "item3", "name": "Biryani", "portionUnit": "plate"}]

        result = generate_forecasts_for_items(
            historical_records=sample_records,
            food_items=items,
            safety_margin_percent=10.0,
            target_dates=[date(2026, 11, 1)]
        )
        item_res = result["resultsByItem"][0]
        # Should flag high leftover rate
        self.assertGreater(item_res["trainingCoverage"]["historicalLeftoverPercentage"], 15.0)
        forecast = item_res["dailyForecasts"][0]
        # Safety buffer adjusted downwards from 10.0% to 5.0%
        self.assertEqual(forecast["safetyMarginPercent"], 5.0)


if __name__ == "__main__":
    unittest.main()
