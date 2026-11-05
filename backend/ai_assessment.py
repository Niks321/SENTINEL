"""Deterministic emergency message assessment.

This module is decision support. It does not dispatch teams, issue public orders,
or certify roads and shelters as safe. No LLM or paid inference service is used.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any, Iterable


HAZARDS: dict[str, tuple[str, ...]] = {
    "flood": ("flood", "flooding", "flash flood", "rising water", "river overflow", "storm surge"),
    "storm": ("storm", "typhoon", "tropical cyclone", "strong wind", "heavy rain", "rainstorm"),
    "landslide": ("landslide", "mudslide", "rockslide", "soil collapse"),
    "earthquake": ("earthquake", "aftershock", "ground shaking", "quake"),
    "fire": ("fire", "burning", "smoke", "flames"),
    "medical emergency": ("medical", "injured", "injury", "bleeding", "unconscious", "heart attack", "difficulty breathing"),
    "structural damage": ("collapsed", "collapse", "damaged building", "cracked wall", "debris"),
}

URGENCY_TERMS = ("trapped", "stranded", "cannot get out", "can't get out", "swept away", "unconscious", "not breathing", "severe bleeding", "critical", "help now", "urgent")
INJURY_TERMS = ("injured", "injury", "wounded", "bleeding", "hurt", "unconscious")
TRAPPED_TERMS = ("trapped", "stranded", "cannot get out", "can't get out", "pinned", "stuck")
RESOURCE_TERMS: dict[str, tuple[str, ...]] = {
    "medical team or ambulance": ("ambulance", "medic", "medical team", "doctor", "first aid", "injured", "bleeding", "unconscious"),
    "water rescue or boat": ("boat", "water rescue", "river", "flood", "stranded", "storm surge"),
    "search and rescue": ("search and rescue", "trapped", "pinned", "collapse", "landslide"),
    "fire response": ("fire", "smoke", "burning"),
    "perimeter or traffic control": ("road blocked", "traffic", "perimeter", "crowd", "evacuation"),
}

TEAM_BY_RESOURCE = {
    "medical team or ambulance": "health / EMS",
    "water rescue or boat": "MDRRMO / water rescue",
    "search and rescue": "BFP / search and rescue",
    "fire response": "BFP / fire response",
    "perimeter or traffic control": "PNP / traffic control",
}


@dataclass(frozen=True)
class MessageAnalysis:
    hazard_types: list[str]
    reported_location: dict[str, Any]
    description: str
    affected_people: int | None
    injuries_reported: bool
    trapped_people_reported: bool
    immediate_threats: list[str]
    requested_assistance: list[str]
    reported_at: str | None
    possibly_outdated: bool
    missing_information: list[str]
    confidence: str
    supporting_evidence: list[str]
    reported_facts: list[str]
    inferences: list[str]

    def as_dict(self) -> dict[str, Any]:
        return {
            "hazard_types": self.hazard_types,
            "reported_location": self.reported_location,
            "description": self.description,
            "affected_people": self.affected_people,
            "injuries_reported": self.injuries_reported,
            "trapped_people_reported": self.trapped_people_reported,
            "immediate_threats": self.immediate_threats,
            "requested_assistance": self.requested_assistance,
            "reported_at": self.reported_at,
            "possibly_outdated": self.possibly_outdated,
            "missing_information": self.missing_information,
            "confidence": self.confidence,
            "supporting_evidence": self.supporting_evidence,
            "reported_facts": self.reported_facts,
            "inferences": self.inferences,
        }


def _parse_datetime(value: Any) -> datetime | None:
    if isinstance(value, datetime):
        return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)
    if isinstance(value, (int, float)):
        # Firebase Realtime Database timestamps are milliseconds; Firestore timestamps are seconds here.
        seconds = float(value) / 1000 if value > 10_000_000_000 else float(value)
        try:
            return datetime.fromtimestamp(seconds, timezone.utc)
        except (OverflowError, OSError, ValueError):
            return None
    if isinstance(value, str):
        try:
            parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
            return parsed.replace(tzinfo=timezone.utc) if parsed.tzinfo is None else parsed.astimezone(timezone.utc)
        except ValueError:
            return None
    if hasattr(value, "to_datetime"):
        try:
            return _parse_datetime(value.to_datetime())
        except Exception:
            return None
    return None


def _at_least_one(patterns: Iterable[str], text: str) -> bool:
    return any(term in text for term in patterns)


def _contains_nonnegated(patterns: Iterable[str], text: str) -> bool:
    negation = re.compile(r"(?:\bno\b|\bnot\b|\bwithout\b|\bnone\b|\bnobody\b|\bno one\b|\bnever\b)(?:\s+\w+){0,3}\s*$", re.IGNORECASE)
    for term in patterns:
        for match in re.finditer(re.escape(term), text, re.IGNORECASE):
            if not negation.search(text[max(0, match.start() - 35):match.start()]):
                return True
    return False


def analyze_message(
    text: str,
    reported_at: Any = None,
    coordinates: dict[str, Any] | None = None,
    profile_location: str | None = None,
    now: datetime | None = None,
) -> MessageAnalysis:
    """Extract only evidence present in the message or supplied system fields."""
    content = (text or "").strip()[:8000]
    lower = content.casefold()
    timestamp = _parse_datetime(reported_at)
    current = now or datetime.now(timezone.utc)
    if current.tzinfo is None:
        current = current.replace(tzinfo=timezone.utc)
    current = current.astimezone(timezone.utc)
    stale = bool(timestamp and (current - timestamp).total_seconds() > 6 * 3600)

    hazard_types: list[str] = []
    evidence: list[str] = []
    for hazard, terms in HAZARDS.items():
        found = next((term for term in terms if _contains_nonnegated((term,), lower)), None)
        if found:
            hazard_types.append(hazard)
            evidence.append(f"Message mentions ‘{found}’.")

    count_match = re.search(r"\b(\d{1,4}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+(?:people|persons|person|residents|children|child|adults|victims|casualties|injured|trapped)\b", lower)
    number_words = {"one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7, "eight": 8, "nine": 9, "ten": 10, "eleven": 11, "twelve": 12}
    affected = (number_words.get(count_match.group(1), int(count_match.group(1)) if count_match.group(1).isdigit() else None)) if count_match else None
    if count_match:
        evidence.append(f"Message reports {affected} affected people.")

    has_injury = _contains_nonnegated(INJURY_TERMS, lower)
    trapped = _contains_nonnegated(TRAPPED_TERMS, lower)
    threats: list[str] = []
    if has_injury:
        threats.append("injury or urgent medical need reported")
        evidence.append("Message includes an injury or medical threat term.")
    if trapped:
        threats.append("person may be trapped or unable to leave")
        evidence.append("Message includes a trapped/stranded term.")
    if _contains_nonnegated(URGENCY_TERMS, lower):
        threats.append("urgent language reported; immediacy requires confirmation")

    assistance = [label for label, terms in RESOURCE_TERMS.items() if _contains_nonnegated(terms, lower)]
    reported_location: dict[str, Any] = {"value": None, "source": None, "confidence": "none"}
    if coordinates and _valid_coordinates(coordinates.get("latitude"), coordinates.get("longitude")):
        reported_location = {
            "value": {"latitude": float(coordinates["latitude"]), "longitude": float(coordinates["longitude"])},
            "source": "stored incident coordinates",
            "confidence": "high for device/report location; incident still requires field verification",
        }
        evidence.append("The incident record includes coordinates.")
    elif profile_location and profile_location.strip():
        reported_location = {"value": profile_location.strip(), "source": "citizen profile address", "confidence": "low; profile address may differ from incident location"}
        evidence.append("A profile address is available, but it is not a confirmed incident location.")
    else:
        location_match = re.search(r"\b(?:at|near|in|along|beside|by)\s+([^,.!?\n]{2,80})", content, re.IGNORECASE)
        if location_match:
            place = location_match.group(1).strip().rstrip(" .")
            reported_location = {"value": place, "source": "message text", "confidence": "low; unverified text reference"}
            evidence.append(f"Message refers to a location as ‘{place}’.")

    missing: list[str] = []
    if not hazard_types:
        missing.append("hazard type")
    if reported_location["value"] is None:
        missing.append("incident location or coordinates")
    if affected is None:
        missing.append("number of people affected")
    if not has_injury:
        missing.append("whether anyone is injured or needs urgent medical help")
    if not trapped:
        missing.append("whether anyone is trapped or unable to leave")
    if not assistance:
        missing.append("specific assistance or resources requested")

    facts = [f"Message text: {content}"] if content else []
    if timestamp:
        facts.append(f"Stored report timestamp: {timestamp.isoformat()}.")
    if stale:
        evidence.append("The stored report is more than six hours old and may be outdated.")
    inferences = []
    if hazard_types:
        inferences.append("Hazard categories are inferred from keywords and may be wrong if the wording is figurative or ambiguous.")
    if not content:
        missing.append("incident description")

    if not content:
        confidence = "low"
    elif hazard_types and (reported_location["confidence"].startswith("high") or affected is not None or has_injury or trapped):
        confidence = "moderate"
    elif evidence:
        confidence = "low"
    else:
        confidence = "very low"

    return MessageAnalysis(
        hazard_types=hazard_types,
        reported_location=reported_location,
        description=content,
        affected_people=affected,
        injuries_reported=has_injury,
        trapped_people_reported=trapped,
        immediate_threats=list(dict.fromkeys(threats)),
        requested_assistance=assistance,
        reported_at=timestamp.isoformat() if timestamp else None,
        possibly_outdated=stale,
        missing_information=list(dict.fromkeys(missing)),
        confidence=confidence,
        supporting_evidence=evidence,
        reported_facts=facts,
        inferences=inferences,
    )


def _valid_coordinates(latitude: Any, longitude: Any) -> bool:
    try:
        lat, lon = float(latitude), float(longitude)
        return -90 <= lat <= 90 and -180 <= lon <= 180
    except (TypeError, ValueError):
        return False


def _distance_km(a: dict[str, Any], b: dict[str, Any]) -> float | None:
    if not (_valid_coordinates(a.get("latitude"), a.get("longitude")) and _valid_coordinates(b.get("latitude"), b.get("longitude"))):
        return None
    from math import asin, cos, radians, sin, sqrt

    lat1, lon1, lat2, lon2 = map(radians, (float(a["latitude"]), float(a["longitude"]), float(b["latitude"]), float(b["longitude"])))
    value = sin((lat2 - lat1) / 2) ** 2 + cos(lat1) * cos(lat2) * sin((lon2 - lon1) / 2) ** 2
    return 6371 * 2 * asin(sqrt(min(1.0, value)))


def compare_incident_records(incident: dict[str, Any], records: list[dict[str, Any]], radius_km: float = 2.0) -> tuple[list[dict[str, Any]], list[str]]:
    """Flag nearby same-hazard records as possible duplicates and different ones as conflicts."""
    current_point = incident.get("coordinates") or {}
    current_text = str(incident.get("text") or incident.get("description") or incident.get("message") or "")
    current_analysis = analyze_message(current_text)
    candidates: list[dict[str, Any]] = []
    conflicts: list[str] = []
    for record in records:
        if record.get("id") == incident.get("id"):
            continue
        distance = _distance_km(current_point, {"latitude": record.get("latitude"), "longitude": record.get("longitude")})
        if distance is None or distance > radius_km:
            continue
        other_text = str(record.get("description") or record.get("message") or record.get("details") or "")
        other_analysis = analyze_message(other_text)
        overlap = set(current_analysis.hazard_types) & set(other_analysis.hazard_types)
        record_source = str(record.get("source") or "report")
        record_id = str(record.get("id") or "unknown")
        if overlap:
            candidates.append({"source": record_source, "id": record_id, "distance_km": round(distance, 2), "matching_hazard_keywords": sorted(overlap), "status": "possible duplicate; responder confirmation required"})
        elif current_analysis.hazard_types and other_analysis.hazard_types:
            conflicts.append(f"Nearby record {record_source}:{record_id} reports {', '.join(other_analysis.hazard_types)} while this incident text suggests {', '.join(current_analysis.hazard_types)}; confirm whether these are related.")
    return candidates[:20], conflicts[:20]


def _priority(analysis: MessageAnalysis, context: dict[str, Any]) -> tuple[str, list[str]]:
    reasons: list[str] = []
    text = analysis.description.casefold()
    red_warning = context.get("active_warning", {}).get("warningLevel") == "red"
    if analysis.trapped_people_reported or _contains_nonnegated(("not breathing", "unconscious", "severe bleeding", "swept away"), text):
        reasons.append("Reported trapped person or immediate life-threat language meets Critical review criteria.")
        return "Critical", reasons
    safety = context.get("citizen_safety") or {}
    if safety.get("status") == "needs_help":
        reasons.append("SENTINEL has a citizen status marked ‘needs help’; confirm directly because the status may be stale.")
        return "High", reasons
    if analysis.injuries_reported or analysis.affected_people and analysis.affected_people >= 10 or red_warning:
        if analysis.injuries_reported:
            reasons.append("An injury or medical emergency is reported.")
        if analysis.affected_people and analysis.affected_people >= 10:
            reasons.append("The message reports at least ten affected people.")
        if red_warning:
            reasons.append("A current red warning is stored in SENTINEL.")
        return "High", reasons
    high_risk_hazard = bool(set(analysis.hazard_types) & {"flood", "landslide", "fire", "structural damage", "earthquake"})
    if high_risk_hazard or analysis.affected_people is not None or analysis.immediate_threats:
        reasons.append("A hazard, affected-person count, or urgency indicator requires prompt responder verification.")
        return "Moderate", reasons
    reasons.append("No explicit immediate life threat or substantial impact was found in available text.")
    return "Low", reasons


def build_assessment(
    incident: dict[str, Any],
    context: dict[str, Any] | None = None,
    now: datetime | None = None,
) -> dict[str, Any]:
    """Return an explainable plan from available records, without inventing facts."""
    context = context or {}
    content = str(incident.get("text") or incident.get("description") or incident.get("message") or incident.get("title") or "")
    coords = incident.get("coordinates")
    if not coords and _valid_coordinates(incident.get("latitude"), incident.get("longitude")):
        coords = {"latitude": incident["latitude"], "longitude": incident["longitude"]}
    analysis = analyze_message(
        content,
        reported_at=incident.get("createdAt") or incident.get("created_at"),
        coordinates=coords,
        profile_location=incident.get("profile_location"),
        now=now,
    )
    priority, reasons = _priority(analysis, context)
    current = now or datetime.now(timezone.utc)
    if current.tzinfo is None:
        current = current.replace(tzinfo=timezone.utc)
    current = current.astimezone(timezone.utc)

    actions: list[dict[str, str]] = []
    if analysis.trapped_people_reported:
        actions.append({"action": "Contact the reporter and dispatch control to verify exact location and access before assigning rescue resources.", "why": "The message reports someone trapped or stranded; field confirmation is needed."})
    if analysis.injuries_reported:
        actions.append({"action": "Request a medical/EMS assessment and confirm injury count and severity.", "why": "The message contains an injury or medical threat report."})
    if analysis.hazard_types:
        actions.append({"action": "Have an authorized responder verify the hazard, extent, and current conditions at the reported location.", "why": "Hazard classification is based on message keywords, not a confirmed field assessment."})
    if (context.get("citizen_safety") or {}).get("status") == "needs_help":
        actions.append({"action": "Contact the citizen or reporting party to confirm current safety and assistance needs.", "why": "A stored SENTINEL status says ‘needs help’; the status timestamp and current condition require confirmation."})
    if analysis.reported_location["value"] is None or analysis.reported_location["confidence"].startswith("low"):
        actions.append({"action": "Contact the reporter to confirm a precise incident location and safe callback method.", "why": "No verified incident coordinates are available."})
    if not actions:
        actions.append({"action": "Contact the reporter for location, impact, injuries, and requested assistance before prioritizing a field response.", "why": "The message does not contain enough reliable information for a more specific recommendation."})

    resources = []
    for resource in analysis.requested_assistance:
        resources.append({
            "resource": resource,
            "recommended_team_type": TEAM_BY_RESOURCE.get(resource, "MDRRMO / response coordination"),
            "availability": "unknown; SENTINEL has no configured responder roster or equipment availability",
            "reason": "Suggested from reported needs; confirm capability and availability before dispatch.",
        })

    point = coords if coords and _valid_coordinates(coords.get("latitude"), coords.get("longitude")) else None
    hazard_proximity = []
    shelters_nearby = []
    if point:
        for feature in context.get("map_features", []):
            if not isinstance(feature, dict):
                continue
            feature_point = {"latitude": feature.get("latitude"), "longitude": feature.get("longitude")}
            distance = _distance_km(point, feature_point)
            if distance is None:
                continue
            kind = feature.get("type")
            if kind == "danger":
                hazard_proximity.append({"name": feature.get("name", "Marked danger area"), "distance_km": round(distance, 2), "warning_level": feature.get("warningLevel", "unknown"), "status": "responder-marked feature; geometry and current conditions need field verification"})
            elif kind == "evacuation":
                shelters_nearby.append({"name": feature.get("name", "Marked evacuation center"), "distance_km": round(distance, 2), "status": "marked center; capacity and current availability are not stored"})
    hazard_proximity.sort(key=lambda row: row["distance_km"])
    shelters_nearby.sort(key=lambda row: row["distance_km"])

    weather = context.get("weather") or {"status": "unavailable", "reason": "No weather result was available for this incident."}
    sources = list(context.get("sources", []))
    source_seen = {item.get("name") for item in sources if isinstance(item, dict)}
    for name in ("incident record", "message text"):
        if name not in source_seen:
            sources.append({"name": name, "status": "available", "note": "User-submitted report text; not independently verified."})

    duplicate_matches = context.get("possible_duplicates", [])
    conflicts = context.get("conflicts", [])
    verify = list(analysis.missing_information)
    if analysis.possibly_outdated:
        verify.append("reconfirm whether the incident is still active; the report is over six hours old")
    if duplicate_matches:
        verify.append("confirm whether similar nearby reports describe the same incident")
    if weather.get("status") != "available":
        verify.append("check current local weather through official sources")
    elif weather.get("stale"):
        verify.append("weather data is stale; confirm current conditions using official sources")
    if not context.get("responder_availability"):
        verify.append("confirm responder and equipment availability; this is not available in SENTINEL")
    if conflicts:
        verify.extend("resolve conflicting system reports: " + str(item) for item in conflicts)

    summary = content[:320] if content else "No incident text was supplied."
    if analysis.hazard_types:
        summary = f"Possible {', '.join(analysis.hazard_types)} report: {summary}"

    return {
        "assessment_id": f"{incident.get('source', 'incident')}:{incident.get('id', 'unspecified')}:{int(current.timestamp())}",
        "incident": {"source": incident.get("source", "unknown"), "id": incident.get("id"), "summary": summary, "message_analysis": analysis.as_dict()},
        "priority": priority,
        "priority_criteria": reasons,
        "recommended_actions": actions,
        "recommended_resources": resources,
        "situation": {
            "active_warning": context.get("active_warning"),
            "citizen_safety": context.get("citizen_safety"),
            "citizen_support_needs": context.get("citizen_support_needs", []),
            "shared_location": context.get("shared_location"),
            "weather": weather,
            "nearby_marked_danger_features": hazard_proximity[:10],
            "nearby_marked_centers": shelters_nearby[:10],
            "possible_duplicate_reports": duplicate_matches[:10],
            "conflicting_reports": conflicts[:10],
            "road_access": "No closure-aware route or verified road status is available from current SENTINEL data. Do not treat a route as safe.",
        },
        "information_to_verify": list(dict.fromkeys(verify)),
        "limitations": [
            "This rules-based assessment is decision support, not a diagnosis or official hazard determination.",
            "Message wording is unverified unless an authorized responder confirms it in the field.",
            "SENTINEL does not currently store responder team availability, equipment inventory, or evacuation-center capacities.",
            "Marked map features and public routing data do not prove road access or safety.",
            "No responders are dispatched and no public warning or evacuation order is issued by this assessment.",
        ],
        "confidence": analysis.confidence,
        "confidence_notes": analysis.supporting_evidence,
        "sources": sources,
        "reassess_when": ["new location or severity information arrives", "injury, trapped-person, or affected-person count changes", "a responder confirms or contradicts the report", "weather or road conditions materially change"],
        "requires_authorized_review": True,
        "assessed_at": current.isoformat(),
    }
