from datetime import datetime, timedelta, timezone
import unittest

from backend.ai_assessment import analyze_message, build_assessment, compare_incident_records


NOW = datetime(2026, 10, 28, 6, 0, tzinfo=timezone.utc)


class MessageAnalysisTests(unittest.TestCase):
    def test_natural_language_extracts_reported_facts_and_urgency(self):
        result = analyze_message(
            "Flash flood near Purok 4. Three people are trapped and one is injured; please send an ambulance and boat.",
            reported_at=NOW,
            coordinates={"latitude": 8.34, "longitude": 123.73},
            now=NOW,
        )
        self.assertIn("flood", result.hazard_types)
        self.assertEqual(result.affected_people, 3)
        self.assertTrue(result.trapped_people_reported)
        self.assertTrue(result.injuries_reported)
        self.assertEqual(result.reported_location["confidence"].split()[0], "high")
        self.assertTrue(result.requested_assistance)
        self.assertTrue(result.supporting_evidence)

    def test_ambiguous_incomplete_text_does_not_invent_details(self):
        result = analyze_message("Please help, it is getting worse.", reported_at=NOW, now=NOW)
        self.assertEqual(result.hazard_types, [])
        self.assertIsNone(result.affected_people)
        self.assertIsNone(result.reported_location["value"])
        self.assertIn("hazard type", result.missing_information)
        self.assertIn("incident location or coordinates", result.missing_information)
        self.assertNotIn("flood", result.reported_facts)

    def test_negated_harm_is_not_counted_as_positive_harm(self):
        result = analyze_message("No one is injured and nobody is trapped. No flooding at the site.", now=NOW)
        self.assertFalse(result.injuries_reported)
        self.assertFalse(result.trapped_people_reported)
        self.assertEqual(result.hazard_types, [])

    def test_old_incident_is_flagged_as_stale(self):
        result = analyze_message("Flood reported", reported_at=NOW - timedelta(hours=8), now=NOW)
        self.assertTrue(result.possibly_outdated)
        self.assertTrue(any("outdated" in line for line in result.supporting_evidence))


class SituationAssessmentTests(unittest.TestCase):
    def test_critical_priority_for_trapped_people_is_explained(self):
        result = build_assessment({"source": "distress", "id": "d1", "text": "Two people trapped in flood water", "createdAt": NOW}, now=NOW)
        self.assertEqual(result["priority"], "Critical")
        self.assertTrue(result["priority_criteria"])
        self.assertTrue(result["requires_authorized_review"])
        self.assertFalse(any(result.get(key) for key in ("dispatch", "evacuation_order")))

    def test_duplicate_and_conflict_candidates_are_not_automatically_merged(self):
        incident = {"id": "a", "text": "Flood at the bridge", "coordinates": {"latitude": 8.34, "longitude": 123.73}}
        records = [
            {"id": "b", "source": "distress", "message": "Flood near bridge", "latitude": 8.341, "longitude": 123.731},
            {"id": "c", "source": "report", "description": "Fire near bridge", "latitude": 8.342, "longitude": 123.732},
        ]
        duplicates, conflicts = compare_incident_records(incident, records)
        self.assertEqual([item["id"] for item in duplicates], ["b"])
        self.assertIn("c", conflicts[0])
        self.assertIn("confirmation required", duplicates[0]["status"])

    def test_stale_weather_is_visible_and_requires_recheck(self):
        result = build_assessment(
            {"source": "report", "id": "r1", "description": "Heavy rain reported", "createdAt": NOW},
            {"weather": {"status": "available", "stale": True}, "sources": [{"name": "weather", "status": "available"}]},
            now=NOW,
        )
        self.assertTrue(result["situation"]["weather"]["stale"])
        self.assertTrue(any("weather data is stale" in item for item in result["information_to_verify"]))

    def test_weather_and_availability_failures_are_explicit(self):
        result = build_assessment(
            {"source": "report", "id": "r2", "description": "Something happened", "createdAt": NOW},
            {"weather": {"status": "unavailable", "reason": "timeout"}, "responder_availability": None, "sources": []},
            now=NOW,
        )
        self.assertEqual(result["situation"]["weather"]["status"], "unavailable")
        self.assertTrue(any("responder and equipment availability" in item for item in result["information_to_verify"]))
        self.assertEqual(result["recommended_resources"], [])

    def test_red_warning_and_injuries_raise_priority_without_claiming_verification(self):
        result = build_assessment(
            {"source": "report", "id": "r3", "description": "One person injured", "createdAt": NOW},
            {"active_warning": {"warningLevel": "red"}, "sources": []},
            now=NOW,
        )
        self.assertEqual(result["priority"], "High")
        self.assertTrue(any("injury" in reason.lower() for reason in result["priority_criteria"]))
        self.assertTrue(any("not independently verified" in item["note"] for item in result["sources"] if item["name"] in {"incident record", "message text"}))


if __name__ == "__main__":
    unittest.main()
