"""Read-only adapters for SENTINEL Firebase data and public weather data."""

from __future__ import annotations

import json
import os
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from typing import Any

from firebase_admin import firestore, initialize_app
from firebase_admin import db as realtime_database

from .ai_assessment import build_assessment, compare_incident_records


class IncidentNotFound(Exception):
    pass


class FirebaseDataSource:
    """Read existing Firebase records; this adapter never writes incident data."""

    DUPLICATE_WINDOW_MS = 30 * 24 * 60 * 60 * 1000
    MAX_CONTEXT_RECORDS = 500

    def __init__(self) -> None:
        if not os.environ.get("SENTINEL_FIREBASE_DATABASE_URL"):
            raise RuntimeError("SENTINEL_FIREBASE_DATABASE_URL is required for Realtime Database access.")
        try:
            self.app = initialize_app(options={"databaseURL": os.environ["SENTINEL_FIREBASE_DATABASE_URL"]})
        except ValueError:
            from firebase_admin import get_app

            self.app = get_app()
        self.rtdb = realtime_database
        self.firestore = firestore.client(app=self.app)

    def _rtdb(self, path: str) -> Any:
        return self.rtdb.reference(path, app=self.app).get()

    def _recent_rtdb(self, path: str, child: str, *, recent_only: bool = True) -> Any:
        query = self.rtdb.reference(path, app=self.app).order_by_child(child)
        if recent_only:
            query = query.start_at(int(datetime.now(timezone.utc).timestamp() * 1000) - self.DUPLICATE_WINDOW_MS)
        return query.limit_to_last(self.MAX_CONTEXT_RECORDS).get()

    def _incident(self, source: str, incident_id: str, citizen_uid: str | None) -> tuple[dict[str, Any], str | None]:
        if source == "distress":
            record = self._rtdb(f"distressSignals/{incident_id}")
            if not isinstance(record, dict):
                raise IncidentNotFound("Distress signal not found.")
            description = str(record.get("details") or "").strip()
            need = str(record.get("needType") or "").strip()
            text = ". ".join(value for value in (need, description) if value)
            return {**record, "text": text, "source": source, "id": incident_id, "coordinates": {"latitude": record.get("latitude"), "longitude": record.get("longitude")}}, str(record.get("userId") or "") or None
        if source == "report":
            record = self._rtdb(f"responseReports/{incident_id}")
            if not isinstance(record, dict):
                raise IncidentNotFound("Response report not found.")
            description = ". ".join(str(record.get(key) or "").strip() for key in ("category", "title", "description") if str(record.get(key) or "").strip())
            return {**record, "text": description, "source": source, "id": incident_id, "coordinates": {"latitude": record.get("latitude"), "longitude": record.get("longitude")}}, None
        if source == "conversation":
            if not citizen_uid:
                raise ValueError("citizen_uid is required when assessing a conversation.")
            docs = self.firestore.collection("communications").document(citizen_uid).collection("messages").order_by("createdAt", direction=firestore.Query.DESCENDING).limit(100).stream()
            records = [{**doc.to_dict(), "id": doc.id} for doc in docs]
            records.reverse()
            if incident_id and not any(message["id"] == incident_id for message in records):
                raise IncidentNotFound("Message not found in this citizen conversation.")
            target = next((message for message in records if message["id"] == incident_id), None) if incident_id else None
            if target:
                # Analyze the selected message, while nearby conversation text remains context.
                target = {**target, "source": source, "id": incident_id, "conversation_context": records[-20:]}
            elif records:
                target = {"source": source, "id": citizen_uid, "text": "\n".join(str(message.get("text") or "") for message in records[-20:]), "createdAt": records[-1].get("createdAt"), "conversation_context": records[-20:]}
            else:
                raise IncidentNotFound("No messages are available in this conversation.")
            return target, citizen_uid
        raise ValueError("source must be distress, report, or conversation.")

    def assess_incident(self, source: str, incident_id: str, citizen_uid: str | None) -> tuple[dict[str, Any], dict[str, Any]]:
        incident, citizen_uid = self._incident(source, incident_id, citizen_uid)
        coords = incident.get("coordinates") or {}
        context: dict[str, Any] = {"sources": [], "map_features": [], "possible_duplicates": [], "conflicts": [], "responder_availability": None}
        context["sources"].append({"name": "incident record", "status": "available", "note": f"Read-only {source} record from SENTINEL Firebase."})
        try:
            context["active_warning"] = self._rtdb("activeWarning")
            if context["active_warning"]:
                context["sources"].append({"name": "active warning", "status": "available", "note": "Realtime Database record; locally issued and not an independent hazard observation."})
        except Exception as error:
            context["sources"].append({"name": "active warning", "status": "unavailable", "note": type(error).__name__})
        try:
            features = self._recent_rtdb("mapFeatures", "updatedAt", recent_only=False) or {}
            context["map_features"] = list(features.values()) if isinstance(features, dict) else []
            context["sources"].append({"name": "map features", "status": "available", "note": f"{len(context['map_features'])} responder-marked features; not field-verified by this API."})
        except Exception as error:
            context["sources"].append({"name": "map features", "status": "unavailable", "note": type(error).__name__})
        try:
            reports = self._recent_rtdb("responseReports", "createdAt") or {}
            signals = self._recent_rtdb("distressSignals", "createdAt") or {}
            nearby = []
            for kind, collection in (("report", reports), ("distress", signals)):
                if isinstance(collection, dict):
                    nearby.extend({**value, "id": key, "source": kind} for key, value in collection.items() if isinstance(value, dict))
            context["possible_duplicates"], context["conflicts"] = compare_incident_records(incident, nearby)
            context["sources"].append({"name": "nearby reports and distress signals", "status": "available", "note": "Compared stored records; similarity is a candidate duplicate only."})
        except Exception as error:
            context["sources"].append({"name": "nearby reports and distress signals", "status": "unavailable", "note": type(error).__name__})
        profile_location = None
        if citizen_uid:
            try:
                profile = self.firestore.collection("users").document(citizen_uid).get()
                if profile.exists:
                    values = profile.to_dict() or {}
                    profile_location = ", ".join(str(values.get(key) or "").strip() for key in ("street", "barangay", "municipality") if str(values.get(key) or "").strip()) or None
                    incident["profile_location"] = profile_location
                    needs = values.get("supportNeeds")
                    context["citizen_support_needs"] = [str(item)[:80] for item in needs[:12] if isinstance(item, str)] if isinstance(needs, list) else []
                context["sources"].append({"name": "citizen profile", "status": "available" if profile.exists else "not found", "note": "Profile address is contextual only; it is not the incident location."})
            except Exception as error:
                context["sources"].append({"name": "citizen profile", "status": "unavailable", "note": type(error).__name__})
            try:
                safety = self._rtdb(f"citizenSafety/{citizen_uid}")
                if isinstance(safety, dict):
                    context["citizen_safety"] = {key: safety.get(key) for key in ("status", "updatedAt", "updatedByRole")}
                location = self._rtdb(f"liveLocations/{citizen_uid}")
                if isinstance(location, dict) and _valid_location(location):
                    context["shared_location"] = {"latitude": float(location["latitude"]), "longitude": float(location["longitude"]), "updatedAt": location.get("updatedAt")}
                context["sources"].append({"name": "citizen safety status and live location", "status": "available", "note": "Latest RTDB state only; status and location may be stale and need direct confirmation."})
            except Exception as error:
                context["sources"].append({"name": "citizen safety status and live location", "status": "unavailable", "note": type(error).__name__})
        if _valid_location(coords):
            context["weather"] = self._weather(float(coords["latitude"]), float(coords["longitude"]))
            context["sources"].append({"name": "Open-Meteo weather", "status": context["weather"].get("status", "unavailable"), "note": "Forecast/model data, not an official warning or ground observation."})
        else:
            context["weather"] = {"status": "unavailable", "reason": "No incident coordinates; weather lookup was not attempted."}
            context["sources"].append({"name": "Open-Meteo weather", "status": "unavailable", "note": "Incident location coordinates are missing."})
        context["sources"].extend([
            {"name": "responder availability", "status": "unavailable", "note": "No team, vehicle, equipment, or shift availability collection is configured."},
            {"name": "road closures and shelter capacity", "status": "unavailable", "note": "Current SENTINEL data does not contain verified closures or center capacities."},
        ])
        result = self._create_result(incident, context)
        return incident, result

    @staticmethod
    def _create_result(incident: dict[str, Any], context: dict[str, Any]) -> dict[str, Any]:
        analysis_incident = dict(incident)
        analysis_incident.pop("conversation_context", None)
        result = build_assessment(analysis_incident, context)
        result["sources"] = context["sources"]
        return result

    @staticmethod
    def _weather(latitude: float, longitude: float) -> dict[str, Any]:
        query = urllib.parse.urlencode({
            "latitude": latitude,
            "longitude": longitude,
            "current": "temperature_2m,precipitation,rain,wind_speed_10m,wind_gusts_10m",
            "timezone": "UTC",
        })
        url = f"https://api.open-meteo.com/v1/forecast?{query}"
        try:
            request = urllib.request.Request(url, headers={"User-Agent": "SENTINEL-responder-assessment/1.0"})
            with urllib.request.urlopen(request, timeout=5) as response:
                payload = json.loads(response.read(512_000))
            current = payload.get("current") or {}
            when = current.get("time")
            weather_time = datetime.fromisoformat(str(when).replace("Z", "+00:00")) if when else None
            if weather_time and weather_time.tzinfo is None:
                weather_time = weather_time.replace(tzinfo=timezone.utc)
            age_minutes = max(0, (datetime.now(timezone.utc) - weather_time.astimezone(timezone.utc)).total_seconds() / 60) if weather_time else None
            stale = age_minutes is not None and age_minutes > 180
            return {
                "status": "available",
                "source": "Open-Meteo forecast/model",
                "data_time": weather_time.astimezone(timezone.utc).isoformat() if weather_time else None,
                "retrieved_at": datetime.now(timezone.utc).isoformat(),
                "age_minutes": round(age_minutes, 1) if age_minutes is not None else None,
                "stale": stale,
                "values": {key: current.get(key) for key in ("temperature_2m", "precipitation", "rain", "wind_speed_10m", "wind_gusts_10m")},
                "warning": "Forecast/model estimates only; not a field observation or official PAGASA warning.",
            }
        except (urllib.error.URLError, TimeoutError, ValueError, json.JSONDecodeError) as error:
            return {"status": "unavailable", "reason": f"Weather request failed ({type(error).__name__})."}


def _valid_location(point: Any) -> bool:
    if not isinstance(point, dict):
        return False
    try:
        return -90 <= float(point["latitude"]) <= 90 and -180 <= float(point["longitude"]) <= 180
    except (KeyError, TypeError, ValueError):
        return False
