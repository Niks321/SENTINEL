"""AI-assisted evacuation route and plan generator for SENTINEL responders."""

from __future__ import annotations

import math
from typing import Any


def haversine_meters(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6_371_000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))


def point_in_polygon(lat: float, lon: float, ring: list[dict[str, float]]) -> bool:
    if len(ring) < 3:
        return False
    inside = False
    j = len(ring) - 1
    for i in range(len(ring)):
        ai, aj = ring[i], ring[j]
        a_lat, a_lon = ai["latitude"], ai["longitude"]
        b_lat, b_lon = aj["latitude"], aj["longitude"]
        crosses = (a_lat > lat) != (b_lat > lat) and lon < (
            (b_lon - a_lon) * (lat - a_lat) / ((b_lat - a_lat) or 1e-12) + a_lon
        )
        if crosses:
            inside = not inside
        j = i
    return inside


def _point_to_segment_distance_meters(
    lat: float,
    lon: float,
    a_lat: float,
    a_lon: float,
    b_lat: float,
    b_lon: float,
) -> float:
    cos_lat = math.cos(math.radians(lat)) or 1.0
    px, py = lon * cos_lat, lat
    ax, ay = a_lon * cos_lat, a_lat
    bx, by = b_lon * cos_lat, b_lat
    dx, dy = bx - ax, by - ay
    denom = dx * dx + dy * dy
    t = 0.0 if denom == 0 else max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / denom))
    proj_lat = a_lat + t * (b_lat - a_lat)
    proj_lon = a_lon + t * (b_lon - a_lon)
    return haversine_meters(lat, lon, proj_lat, proj_lon)


def distance_to_polygon_meters(lat: float, lon: float, ring: list[dict[str, float]]) -> float:
    if len(ring) < 3:
        return float("inf")
    if point_in_polygon(lat, lon, ring):
        return 0.0
    best = float("inf")
    for i in range(len(ring)):
        a = ring[i]
        b = ring[(i + 1) % len(ring)]
        d = _point_to_segment_distance_meters(lat, lon, a["latitude"], a["longitude"], b["latitude"], b["longitude"])
        if d < best:
            best = d
    return best


NEAR_DANGER_THRESHOLD_METERS = 500.0


def _orient(a: tuple[float, float], b: tuple[float, float], c: tuple[float, float]) -> float:
    return (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1])


def _segments_intersect(
    a: tuple[float, float],
    b: tuple[float, float],
    c: tuple[float, float],
    d: tuple[float, float],
) -> bool:
    ab1, ab2 = _orient(a, b, c), _orient(a, b, d)
    cd1, cd2 = _orient(c, d, a), _orient(c, d, b)
    return (ab1 > 0) != (ab2 > 0) and (cd1 > 0) != (cd2 > 0)


def path_avoids_danger_zones(
    start: tuple[float, float],
    end: tuple[float, float],
    danger_zones: list[dict[str, Any]],
) -> bool:
    for zone in danger_zones:
        ring = zone.get("coordinates") or []
        if len(ring) < 3:
            continue
        if point_in_polygon(end[0], end[1], ring):
            return False
        if not point_in_polygon(start[0], start[1], ring):
            for i in range(len(ring)):
                p1 = (ring[i]["latitude"], ring[i]["longitude"])
                p2 = (ring[(i + 1) % len(ring)]["latitude"], ring[(i + 1) % len(ring)]["longitude"])
                if _segments_intersect(start, end, p1, p2):
                    return False
    return True


def _recommend_transport(needs: list[str], in_danger: bool, disaster_type: str) -> tuple[str, str]:
    joined = " ".join(needs).lower()
    hazard = disaster_type.lower()
    if any(term in joined for term in ("medical", "health", "pregnan")):
        return "EMS Ambulance / Medical Escort", "Health / EMS Team"
    if any(term in joined for term in ("pwd", "disab", "mobility", "wheelchair")):
        return "Wheelchair-Accessible Rescue Van", "BFP / MDRRMO Rescue"
    if in_danger and any(term in hazard for term in ("flood", "typhoon", "storm", "surge")):
        return "High-Clearance Truck or Rescue Boat", "MDRRMO Water Rescue"
    if any(term in joined for term in ("senior", "older", "elder", "child", "infant")):
        return "Priority Evacuation Shuttle", "MDRRMO Evacuation Team"
    return "Standard Evacuation Transport", "Barangay / MDRRMO Team"


def _support_need_breakdown(needs: list[str]) -> tuple[int, list[str]]:
    total = 0
    reasons: list[str] = []
    for raw in needs:
        value = raw.strip().lower()
        if not value or value == "no additional assistance needs":
            continue
        if "disability" in value or "mobility" in value or value == "pwd" or "(pwd)" in value:
            pts = 35
        elif "pregnan" in value or "infant" in value or "young child" in value or "child" in value:
            pts = 30
        elif "senior" in value or "older" in value:
            pts = 25
        elif "medical" in value:
            pts = 20
        elif "help evacuating" in value:
            pts = 15
        else:
            pts = 10
        total += pts
        reasons.append(f"{raw.strip()} (+{pts})")
    return total, reasons


def generate_evacuation_plan(payload: dict[str, Any]) -> dict[str, Any]:
    people = payload.get("people") or []
    shelters = payload.get("shelters") or []
    danger_zones = payload.get("danger_zones") or []
    warning_level = str(payload.get("warning_level") or "none").lower()
    disaster_type = str(payload.get("disaster_type") or "General")

    active_zones = [
        z for z in danger_zones
        if str(z.get("warningLevel") or "green").lower() != "green" and len(z.get("coordinates") or []) >= 3
    ]
    zone_warning_bonus = {"red": 40, "orange": 25, "yellow": 10}.get(warning_level, 0)
    general_warning_bonus = {"red": 15, "orange": 10, "yellow": 5}.get(warning_level, 0)

    assignments: list[dict[str, Any]] = []
    for person in people:
        lat = float(person["latitude"])
        lon = float(person["longitude"])
        needs = [str(n) for n in (person.get("support_needs") or []) if str(n).strip()]
        is_distress = bool(person.get("is_distress"))
        needs_help = bool(person.get("needs_help"))
        in_danger = any(point_in_polygon(lat, lon, z["coordinates"]) for z in active_zones)
        min_danger_dist = min(
            (distance_to_polygon_meters(lat, lon, z["coordinates"]) for z in active_zones),
            default=float("inf"),
        )
        near_danger = (not in_danger) and min_danger_dist <= NEAR_DANGER_THRESHOLD_METERS

        score_parts: list[str] = []
        total_score = 0

        if is_distress:
            total_score += 80
            score_parts.append("Open distress signal (+80)")
        if needs_help:
            total_score += 50
            score_parts.append("Marked as needing help (+50)")

        need_pts, need_reasons = _support_need_breakdown(needs)
        if need_pts > 0:
            total_score += need_pts
            score_parts.extend(need_reasons)
        elif int(person.get("priority_points") or 0) > 0 and not is_distress and not needs_help:
            fallback_pts = int(person.get("priority_points") or 0)
            total_score += fallback_pts
            score_parts.append(f"Priority profile (+{fallback_pts})")

        if in_danger:
            total_score += 45
            score_parts.append("Inside active danger zone (+45)")
            if zone_warning_bonus > 0:
                total_score += zone_warning_bonus
                score_parts.append(f"{warning_level.upper()} warning zone exposure (+{zone_warning_bonus})")
        elif near_danger:
            total_score += 30
            score_parts.append(f"Near active danger zone (~{round(min_danger_dist)} m, +30)")
            if zone_warning_bonus > 0:
                near_bonus = max(5, zone_warning_bonus // 2)
                total_score += near_bonus
                score_parts.append(f"{warning_level.upper()} proximity exposure (+{near_bonus})")
        elif general_warning_bonus > 0 and (is_distress or needs_help or need_pts > 0):
            total_score += general_warning_bonus
            score_parts.append(f"Active {warning_level.upper()} alert (+{general_warning_bonus})")

        if not score_parts:
            score_parts.append("Shared live location (baseline)")

        priority_reason = " · ".join(score_parts)

        best_safe: tuple[float, dict[str, Any]] | None = None
        best_any: tuple[float, dict[str, Any]] | None = None
        for shelter in shelters:
            s_lat = float(shelter["latitude"])
            s_lon = float(shelter["longitude"])
            dist = haversine_meters(lat, lon, s_lat, s_lon)
            if best_any is None or dist < best_any[0]:
                best_any = (dist, shelter)
            if path_avoids_danger_zones((lat, lon), (s_lat, s_lon), active_zones):
                if best_safe is None or dist < best_safe[0]:
                    best_safe = (dist, shelter)

        chosen = best_safe or best_any
        avoids_danger = best_safe is not None
        transport_mode, assigned_team = _recommend_transport(needs, in_danger, disaster_type)

        steps: list[str] = []
        if in_danger:
            steps.append("Immediate extraction required: person is inside an active danger zone.")
        if needs:
            steps.append(f"Prepare support for: {', '.join(needs)}.")
        if chosen:
            dist_m, shelter = chosen
            est_min = max(2, round((dist_m / 1000.0) / 25.0 * 60.0))
            steps.append(
                f"Route to {shelter['name']} ({round(dist_m)} m, ~{est_min} min) via {transport_mode}."
            )
            if not avoids_danger:
                steps.append("Warning: direct corridor intersects a marked danger zone; verify road passability.")
        else:
            est_min = 0
            steps.append("No evacuation center marked on map. Add an evacuation site before dispatch.")

        assignments.append({
            "id": str(person["id"]),
            "name": str(person.get("name") or "Citizen"),
            "priority_score": total_score,
            "priority_reason": priority_reason,
            "in_danger_zone": in_danger,
            "near_danger_zone": near_danger,
            "avoids_danger_zones": avoids_danger,
            "shelter_id": str(chosen[1]["id"]) if chosen else None,
            "shelter_name": str(chosen[1]["name"]) if chosen else None,
            "shelter_latitude": float(chosen[1]["latitude"]) if chosen else None,
            "shelter_longitude": float(chosen[1]["longitude"]) if chosen else None,
            "distance_meters": round(chosen[0], 1) if chosen else None,
            "estimated_minutes": est_min if chosen else None,
            "transport_mode": transport_mode,
            "assigned_team": assigned_team,
            "action_steps": steps,
        })

    assignments.sort(key=lambda item: item["priority_score"], reverse=True)
    for rank, item in enumerate(assignments, start=1):
        item["priority_rank"] = rank

    danger_count = sum(1 for a in assignments if a["in_danger_zone"])
    summary = (
        f"AI Evacuation Plan generated for {len(assignments)} located people "
        f"({danger_count} in active danger zones, {len(shelters)} shelters available)."
    )
    return {
        "engine": "python-ai-planner",
        "warning_level": warning_level,
        "disaster_type": disaster_type,
        "summary": summary,
        "assignments": assignments,
    }
