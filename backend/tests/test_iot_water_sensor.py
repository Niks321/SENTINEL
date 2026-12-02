import unittest

from backend.iot_water_sensor import classify_water_distance


class TestIotWaterSensor(unittest.TestCase):
    def test_safe_distance_returns_none(self) -> None:
        result = classify_water_distance(125.0)
        self.assertEqual(result.warning_level, "none")
        self.assertFalse(result.route_trigger)

    def test_yellow_level_between_61_and_100_cm(self) -> None:
        result = classify_water_distance(85.0)
        self.assertEqual(result.warning_level, "yellow")
        self.assertFalse(result.route_trigger)

    def test_orange_level_between_31_and_60_cm(self) -> None:
        result = classify_water_distance(45.0)
        self.assertEqual(result.warning_level, "orange")
        self.assertFalse(result.route_trigger)

    def test_red_level_at_or_below_30_cm_triggers_evac_route(self) -> None:
        result = classify_water_distance(25.0)
        self.assertEqual(result.warning_level, "red")
        self.assertTrue(result.route_trigger)


if __name__ == "__main__":
    unittest.main()
