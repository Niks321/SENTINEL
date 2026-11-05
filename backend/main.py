"""Authenticated FastAPI endpoints for the SENTINEL decision-support engine."""

from __future__ import annotations

import os
from datetime import datetime, timezone
from typing import Literal

from fastapi import Depends, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from firebase_admin import auth
from pydantic import BaseModel, Field

from .sentinel_data import FirebaseDataSource, IncidentNotFound


app = FastAPI(
    title="SENTINEL Responder Assessment API",
    version="1.0.0",
    description="Authenticated, rules-based incident assessment. No dispatch or public warning actions are exposed.",
    docs_url="/docs" if os.getenv("SENTINEL_ENV", "development") != "production" else None,
    redoc_url=None,
)
origins = [item.strip() for item in os.getenv("SENTINEL_CORS_ORIGINS", "http://localhost:8081,http://localhost:19006").split(",") if item.strip()]
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_credentials=False, allow_methods=["GET", "POST"], allow_headers=["Authorization", "Content-Type"])
bearer = HTTPBearer(auto_error=False)
data_source: FirebaseDataSource | None = None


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


def require_responder(credentials: HTTPAuthorizationCredentials | None = Depends(bearer)) -> dict:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="A Firebase ID token is required.")
    try:
        claims = auth.verify_id_token(credentials.credentials, check_revoked=True)
    except Exception:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="The Firebase ID token is invalid or expired.") from None
    configured_emails = {value.strip().lower() for value in os.getenv("SENTINEL_RESPONDER_EMAILS", "admin@example.com").split(",") if value.strip()}
    email = str(claims.get("email") or "").lower()
    if claims.get("role") != "responder" and email not in configured_emails:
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


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "SENTINEL responder assessment"}


@app.post("/v1/assessments")
def assess(
    request: AssessmentRequest,
    _: dict = Depends(require_responder),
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
    responder: dict = Depends(require_responder),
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
