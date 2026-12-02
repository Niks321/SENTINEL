"""Authenticated FastAPI endpoints for the SENTINEL decision-support engine."""

from __future__ import annotations

import hmac
import json
import os
import threading
import time
from collections import defaultdict, deque
from datetime import datetime, timezone
from typing import Literal
from urllib.request import Request as UrlRequest, urlopen

from fastapi import BackgroundTasks, Depends, FastAPI, Header, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field

from .evacuation_ai import generate_evacuation_plan
from .iot_water_sensor import MIN_SUSTAINED_MS, classify_water_distance
from .sentinel_data import FirebaseDataSource, IncidentNotFound
from .verification import VerificationRateLimited, send_email_otp, send_sms_otp, verify_email_otp, verify_sms_otp


app = FastAPI(
    title="SENTINEL Responder Assessment API",
    version="1.0.0",
    description="Authenticated, rules-based incident assessment. No dispatch or public warning actions are exposed.",
    docs_url="/docs" if os.getenv("SENTINEL_ENV", "development") != "production" else None,
    redoc_url=None,
)
origins = [item.strip() for item in os.getenv("SENTINEL_CORS_ORIGINS", "http://localhost:8081,http://localhost:19006").split(",") if item.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$",
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Authorization", "Content-Type"],
)
bearer = HTTPBearer(auto_error=False)
data_source: FirebaseDataSource | None = None
RATE_WINDOW_SECONDS = 60
ASSESSMENT_REQUESTS_PER_WINDOW = 30
_assessment_requests: dict[str, deque[float]] = defaultdict(deque)
_assessment_requests_lock = threading.Lock()


def dispatch_broadcast_push(broadcast_id: str) -> None:
    """Send an IoT-created alert through the configured free push Worker."""
    endpoint = os.getenv("SENTINEL_PUSH_DISPATCH_URL", "").strip()
    dispatch_secret = os.getenv("SENTINEL_PUSH_DISPATCH_SECRET", "")
    if not endpoint or not dispatch_secret:
        return

    cursor = 0
    try:
        for _ in range(250):
            payload = json.dumps({"broadcastId": broadcast_id, "cursor": cursor}).encode("utf-8")
            worker_request = UrlRequest(
                endpoint,
                data=payload,
                headers={
                    "Content-Type": "application/json",
                    "X-Sentinel-Dispatch-Key": dispatch_secret,
                },
                method="POST",
            )
            with urlopen(worker_request, timeout=20) as worker_response:
                result = json.loads(worker_response.read().decode("utf-8"))
            next_cursor = result.get("nextCursor")
            if next_cursor is None:
                return
            if not isinstance(next_cursor, int) or next_cursor <= cursor:
                raise ValueError("The push Worker returned an invalid recipient cursor.")
            cursor = next_cursor
        raise ValueError("The push recipient list exceeded the dispatch limit.")
    except Exception as error:
        # Sensor ingestion must succeed even if the optional push service is unavailable.
        print(f"SENTINEL push dispatch failed for broadcast {broadcast_id}: {error}")


class AssessmentRequest(BaseModel):
    source: Literal["distress", "report", "conversation"]
    incident_id: str = Field(min_length=1, max_length=180)
    citizen_uid: str | None = Field(default=None, max_length=160)


class ReviewRequest(BaseModel):
    source: Literal["distress", "report", "conversation"]
    incident_id: str = Field(min_length=1, max_length=180)
    citizen_uid: str | None = Field(default=None, max_length=160)
    action: Literal["reviewed", "approved", "rejected"]
    note: str = Field(default="", max_length=500)


class EvacuationPlanRequest(BaseModel):
    warning_level: str = Field(default="none", max_length=20)
    disaster_type: str = Field(default="General", max_length=60)
    people: list[dict] = Field(default_factory=list, max_length=200)
    shelters: list[dict] = Field(default_factory=list, max_length=100)
    danger_zones: list[dict] = Field(default_factory=list, max_length=100)


class SmsSendRequest(BaseModel):
    phone: str = Field(min_length=10, max_length=20)


class SmsVerifyRequest(BaseModel):
    phone: str = Field(min_length=10, max_length=20)
    code: str = Field(min_length=6, max_length=6)


class EmailSendRequest(BaseModel):
    email: str = Field(min_length=5, max_length=254)


class EmailVerifyRequest(BaseModel):
    email: str = Field(min_length=5, max_length=254)
    code: str = Field(min_length=6, max_length=6)


class WaterLevelReadingRequest(BaseModel):
    sensor_id: str = Field(default="esp32-ultrasonic-1", min_length=1, max_length=64, pattern=r"^[a-zA-Z0-9_-]+$")
    distance_cm: float = Field(ge=0.0, le=600.0)
    sustained_ms: int = Field(default=0, ge=0, le=3_600_000)
    location: str = Field(default="Main Waterway Sensor", max_length=120)


def require_iot_key(x_iot_key: str | None = Header(default=None, alias="X-IoT-Key")) -> None:
    expected = os.getenv("SENTINEL_IOT_API_KEY", "").strip()
    if not expected:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="SENTINEL_IOT_API_KEY is not configured on the server.",
        )
    if not x_iot_key or not hmac.compare_digest(x_iot_key, expected):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid IoT sensor API key.")


def require_responder(credentials: HTTPAuthorizationCredentials | None = Depends(bearer)) -> dict:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="A Firebase ID token is required.")
    try:
        claims = auth.verify_id_token(credentials.credentials, check_revoked=True)
    except Exception:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="The Firebase ID token is invalid or expired.") from None
    email = str(claims.get("email") or "").lower()
    if claims.get("responder") is not True or claims.get("email_verified") is not True:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Responder access is required.")
    return {"uid": str(claims.get("uid") or claims.get("sub") or ""), "email": email}


def get_data_source() -> FirebaseDataSource:
    global data_source
    if data_source is None:
        try:
            data_source = FirebaseDataSource()
        except Exception as error:
            raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=f"Firebase data service is unavailable ({type(error).__name__}).") from None
    return data_source


def enforce_assessment_rate_limit(responder: dict = Depends(require_responder)) -> dict:
    """Apply a per-process safeguard; the deployment gateway must enforce the shared production quota."""
    now = time.monotonic()
    uid = responder["uid"]
    with _assessment_requests_lock:
        requests = _assessment_requests[uid]
        while requests and now - requests[0] >= RATE_WINDOW_SECONDS:
            requests.popleft()
        if len(requests) >= ASSESSMENT_REQUESTS_PER_WINDOW:
            retry_after = max(1, int(RATE_WINDOW_SECONDS - (now - requests[0])))
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Assessment request limit reached. Try again shortly.",
                headers={"Retry-After": str(retry_after)},
            )
        requests.append(now)
        if len(_assessment_requests) > 10_000:
            stale_uids = [key for key, values in _assessment_requests.items() if not values or now - values[-1] >= RATE_WINDOW_SECONDS]
            for stale_uid in stale_uids:
                _assessment_requests.pop(stale_uid, None)
    return responder


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "SENTINEL responder assessment"}


@app.post("/v1/evacuation/plan")
def plan_evacuation(
    request: EvacuationPlanRequest,
    _: dict = Depends(enforce_assessment_rate_limit),
) -> dict:
    try:
        return generate_evacuation_plan(request.model_dump())
    except (KeyError, TypeError, ValueError) as error:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(error)) from None


@app.post("/v1/verification/sms/send")
def api_send_sms(request: SmsSendRequest) -> dict[str, bool]:
    try:
        send_sms_otp(request.phone)
        return {"sent": True}
    except RuntimeError as error:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(error)) from None


@app.post("/v1/verification/sms/verify")
def api_verify_sms(request: SmsVerifyRequest) -> dict[str, bool]:
    return {"verified": verify_sms_otp(request.phone, request.code)}


@app.post("/v1/verification/email/send")
def api_send_email(request: EmailSendRequest) -> dict[str, bool]:
    try:
        send_email_otp(request.email)
        return {"sent": True}
    except VerificationRateLimited as error:
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=str(error)) from None
    except RuntimeError as error:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(error)) from None


@app.post("/v1/verification/email/verify")
def api_verify_email(request: EmailVerifyRequest) -> dict[str, bool]:
    return {"verified": verify_email_otp(request.email, request.code)}


@app.post("/v1/assessments")
def assess(
    request: AssessmentRequest,
    _: dict = Depends(enforce_assessment_rate_limit),
    source: FirebaseDataSource = Depends(get_data_source),
) -> dict:
    try:
        _, result = source.assess_incident(request.source, request.incident_id, request.citizen_uid)
        return result
    except IncidentNotFound as error:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(error)) from None
    except ValueError as error:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(error)) from None
    except HTTPException:
        raise
    except Exception as error:
        # Do not include incident text or backend exception details in public responses.
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=f"Assessment could not be completed ({type(error).__name__}).") from None


@app.post("/v1/assessments/review")
def record_review(
    request: ReviewRequest,
    responder: dict = Depends(enforce_assessment_rate_limit),
    source: FirebaseDataSource = Depends(get_data_source),
) -> dict[str, str]:
    # Confirm the referenced incident still exists before recording a review.
    try:
        source._incident(request.source, request.incident_id, request.citizen_uid)
    except IncidentNotFound as error:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(error)) from None
    except ValueError as error:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(error)) from None
    try:
        audit = source.firestore.collection("responderAssessmentAudit").document()
        audit.set({
            "assessmentSource": request.source,
            "incidentId": request.incident_id,
            "citizenUid": request.citizen_uid,
            "action": request.action,
            "note": request.note.strip(),
            "reviewedByUid": responder["uid"],
            "reviewedByEmail": responder["email"],
            "reviewedAt": datetime.now(timezone.utc),
            "dispatchAuthorized": False,
            "officialWarningIssued": False,
        })
    except Exception as error:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=f"Review could not be recorded ({type(error).__name__}).") from None
    return {"status": "recorded", "action": request.action}


@app.post("/v1/iot/water-level")
def ingest_water_level(
    request: WaterLevelReadingRequest,
    background_tasks: BackgroundTasks,
    _: None = Depends(require_iot_key),
    source: FirebaseDataSource = Depends(get_data_source),
) -> dict:
    """Ingest ESP32 ultrasonic water-level telemetry and auto-broadcast when sustained."""
    classification = classify_water_distance(request.distance_cm)
    now_ms = int(time.time() * 1000)

    config_val = source._rtdb("iotConfig/autoBroadcastEnabled")
    auto_broadcast_enabled = True if config_val is None else bool(config_val)
    sustained_confirmed = request.sustained_ms >= MIN_SUSTAINED_MS

    broadcast_id: str | None = None
    auto_broadcasted = False
    root_ref = source.rtdb.reference("/", app=source.app)

    if auto_broadcast_enabled and classification.warning_level == "none":
        active_warning = source._rtdb("activeWarning") or {}
        current_level = active_warning.get("warningLevel", "none")
        updated_by = str(active_warning.get("updatedBy") or "")
        if current_level != "none" and updated_by.startswith("iot:"):
            broadcast_ref = source.rtdb.reference("broadcasts", app=source.app).push()
            broadcast_id = broadcast_ref.key
            if broadcast_id:
                actor = f"iot:{request.sensor_id}"
                safe_title = "All clear: water level returned to safe"
                safe_message = (
                    f"[{request.location}] Ultrasonic sensor reading is now {request.distance_cm:.1f} cm "
                    "(safe range). The active IoT flood warning has been cleared."
                )
                broadcast_payload = {
                    "title": safe_title,
                    "message": safe_message[:2000],
                    "category": "All clear",
                    "disasterType": "None",
                    "warningLevel": "yellow",
                    "routeTrigger": False,
                    "createdBy": actor,
                    "createdAt": now_ms,
                }
                root_ref.update({
                    f"broadcasts/{broadcast_id}": broadcast_payload,
                    "latestBroadcast": {**broadcast_payload, "id": broadcast_id},
                    "activeWarning": {
                        "warningLevel": "none",
                        "disasterType": "None",
                        "title": safe_title,
                        "message": safe_message[:2000],
                        "broadcastId": broadcast_id,
                        "updatedBy": actor,
                        "updatedAt": now_ms,
                    },
                })
                auto_broadcasted = True
    elif classification.warning_level != "none" and auto_broadcast_enabled and sustained_confirmed:
        active_warning = source._rtdb("activeWarning") or {}
        current_level = active_warning.get("warningLevel", "none")
        last_updated_ms = int(active_warning.get("updatedAt") or 0)
        level_rank = {"none": 0, "yellow": 1, "orange": 2, "red": 3}
        escalated = level_rank.get(classification.warning_level, 0) > level_rank.get(current_level, 0)
        cooldown_elapsed = (now_ms - last_updated_ms) >= 60_000

        if escalated or current_level != classification.warning_level or cooldown_elapsed:
            broadcast_ref = source.rtdb.reference("broadcasts", app=source.app).push()
            broadcast_id = broadcast_ref.key
            if broadcast_id:
                actor = f"iot:{request.sensor_id}"
                broadcast_payload = {
                    "title": classification.title[:120],
                    "message": f"[{request.location}] {classification.message}"[:2000],
                    "category": "Flood",
                    "disasterType": "Flood",
                    "warningLevel": classification.warning_level,
                    "routeTrigger": classification.route_trigger,
                    "createdBy": actor,
                    "createdAt": now_ms,
                }
                root_ref.update({
                    f"broadcasts/{broadcast_id}": broadcast_payload,
                    "latestBroadcast": {**broadcast_payload, "id": broadcast_id},
                    "activeWarning": {
                        "warningLevel": classification.warning_level,
                        "disasterType": "Flood",
                        "title": broadcast_payload["title"],
                        "message": broadcast_payload["message"],
                        "broadcastId": broadcast_id,
                        "updatedBy": actor,
                        "updatedAt": now_ms,
                    },
                })
                auto_broadcasted = True

    root_ref.update({
        f"iotSensors/{request.sensor_id}": {
            "sensorId": request.sensor_id,
            "location": request.location,
            "distanceCm": round(request.distance_cm, 1),
            "warningLevel": classification.warning_level,
            "sustainedMs": request.sustained_ms,
            "sustainedConfirmed": sustained_confirmed,
            "autoBroadcastEnabled": auto_broadcast_enabled,
            "autoBroadcasted": auto_broadcasted,
            "lastBroadcastId": broadcast_id,
            "updatedAt": now_ms,
        }
    })

    if auto_broadcasted and broadcast_id:
        background_tasks.add_task(dispatch_broadcast_push, broadcast_id)

    return {
        "status": "ok",
        "sensor_id": request.sensor_id,
        "distance_cm": round(request.distance_cm, 1),
        "warning_level": classification.warning_level,
        "sustained_confirmed": sustained_confirmed,
        "auto_broadcast_enabled": auto_broadcast_enabled,
        "auto_broadcasted": auto_broadcasted,
        "broadcast_id": broadcast_id,
    }
