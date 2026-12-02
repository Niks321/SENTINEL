"""Distance-to-warning-level classification and auto-broadcast logic for ESP32 ultrasonic water sensors."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

WarningLevelOrNone = Literal["none", "yellow", "orange", "red"]

# Default ultrasonic thresholds (distance from sensor down to water surface, in cm).
# Smaller distance means water has risen closer to the sensor.
RED_MAX_DISTANCE_CM = 30.0
ORANGE_MAX_DISTANCE_CM = 60.0
YELLOW_MAX_DISTANCE_CM = 100.0
MIN_SUSTAINED_MS = 2000


@dataclass(frozen=True)
class WaterAlertClassification:
    warning_level: WarningLevelOrNone
    title: str
    message: str
    route_trigger: bool


def classify_water_distance(distance_cm: float) -> WaterAlertClassification:
    """Map ultrasonic distance (cm) to a SENTINEL warning level and broadcast copy."""
    if distance_cm <= RED_MAX_DISTANCE_CM:
        return WaterAlertClassification(
            warning_level="red",
            title=f"Flood - Evacuate now (Water {distance_cm:.0f} cm from sensor)",
            message=(
                f"CRITICAL WATER LEVEL: Ultrasonic sensor detected rising floodwater at {distance_cm:.1f} cm "
                f"(critical threshold <= {RED_MAX_DISTANCE_CM:.0f} cm). Evacuate low-lying areas immediately using official routes."
            ),
            route_trigger=True,
        )
    if distance_cm <= ORANGE_MAX_DISTANCE_CM:
        return WaterAlertClassification(
            warning_level="orange",
            title=f"Flood - Prepare to evacuate (Water {distance_cm:.0f} cm from sensor)",
            message=(
                f"RISING FLOODWATER: Water detected {distance_cm:.1f} cm from the sensor "
                f"(threshold <= {ORANGE_MAX_DISTANCE_CM:.0f} cm). Prepare to evacuate and move valuables to higher ground."
            ),
            route_trigger=False,
        )
    if distance_cm <= YELLOW_MAX_DISTANCE_CM:
        return WaterAlertClassification(
            warning_level="yellow",
            title=f"Flood - Prepare (Water {distance_cm:.0f} cm from sensor)",
            message=(
                f"WATER RISING ADVISORY: Water detected {distance_cm:.1f} cm from the sensor "
                f"(threshold <= {YELLOW_MAX_DISTANCE_CM:.0f} cm). Stay informed, monitor updates, and prepare emergency supplies."
            ),
            route_trigger=False,
        )
    return WaterAlertClassification(
        warning_level="none",
        title="Normal water level",
        message=f"Water level is at a safe distance ({distance_cm:.1f} cm from sensor).",
        route_trigger=False,
    )
