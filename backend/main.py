"""Authenticated FastAPI endpoints for the SENTINEL decision-support engine."""

from __future__ import annotations

import os
import threading
import time
from collections import defaultdict, deque
from datetime import datetime, timezone
from typing import Literal

from fastapi import Depends, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from firebase_admin import auth
from pydantic import BaseModel, Field

from .evacuation_ai import generate_evacuation_plan
from .sentinel_data import FirebaseDataSource, IncidentNotFound
from .verification import send_email_otp, send_sms_otp, verify_email_otp, verify_sms_otp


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
