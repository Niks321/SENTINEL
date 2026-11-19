# SENTINEL responder assessment service

This is an additive, read-only Firebase adapter and deterministic FastAPI decision-support API. It does not create another incident database, dispatch responders, issue official warnings, or declare roads/shelters safe.

## Local setup (Windows PowerShell)

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r backend\requirements.txt
$env:SENTINEL_FIREBASE_DATABASE_URL = 'https://YOUR_PROJECT-default-rtdb.REGION.firebasedatabase.app'
python -m uvicorn backend.main:app --reload --port 8000
```

For local development, authenticate the Firebase Admin SDK with Google Application Default Credentials (`gcloud auth application-default login`) and use a non-production Firebase project. Do not commit or expose service-account keys. In production, use the hosting provider's workload identity/service account. Set `SENTINEL_CORS_ORIGINS` to the exact deployed app origins and `SENTINEL_ENV=production` to disable interactive API docs. The API requires the Admin SDK-managed `responder: true` claim and `email_verified: true`.

The API currently limits each responder to 30 assessment/review requests per minute per running process. This is a local safeguard, not a shared quota: production deployments with multiple workers or instances must also configure a shared gateway/API quota keyed by verified Firebase UID.

Run unit tests from the repository root with `python -m unittest backend.tests.test_ai_assessment`. The tests cover message extraction, incomplete/ambiguous details, negation, stale data, priority criteria, and duplicate/conflicting reports.

Set `EXPO_PUBLIC_SENTINEL_ASSESSMENT_API_URL` to the deployed API base URL in the Expo build environment. The API verifies the caller's Firebase ID token and responder claims on every assessment and review request. Assessment review notes are stored in `responderAssessmentAudit`, which client Firestore rules deny; the backend Admin SDK writes only the review action, note, actor, and incident references.

## Data and model boundaries

- Firebase Realtime Database: response reports, distress, active warning, map features, safety status, and live locations.
- Public alert clients read only `latestBroadcast`; full `/broadcasts` history requires a verified responder claim. Responder feeds and assessment duplicate context are capped to the latest 500 records, and duplicate comparison uses a 30-day window.
- Firestore: citizen profile and conversation messages.
- Open-Meteo is queried only when incident coordinates exist; values are explicitly identified as forecast/model context and are not used as an official warning.
- SENTINEL does not currently provide responder availability, vehicle/equipment inventory, verified road closures, or shelter capacity. The API reports those gaps.
- Polygon feature proximity currently uses the stored feature point when available; it is an approximate marker distance, not polygon intersection or a hazard boundary test.
- No LLM or paid model is included. An LLM would add cost, privacy exposure, latency, and hallucination risk; any future model should only interpret/summarize, with safety priorities kept deterministic and evidence-bound.
