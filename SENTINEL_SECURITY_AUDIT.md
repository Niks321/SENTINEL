# SENTINEL Security Audit

**Assessment type:** Read-only repository review  
**Date:** 2026-11-18 (follow-up review of the current working tree)
**Scope:** Files present in the SENTINEL repository at review time. Firestore and RTDB rules were deployed to sentinel-a33d7 during follow-up; no production user data, deployed API, network traffic, device, ESP32 firmware, or hosting configuration was tested.

## 1. Executive Summary

SENTINEL is an Expo SDK 58 / React Native application using Firebase Authentication, Cloud Firestore, Realtime Database, one Firebase Cloud Function for Expo push delivery, and a separate FastAPI responder assessment service using Firebase Admin SDK. The current repository contains no ESP32 firmware, Firebase Storage rules, or separate MDRRMO web dashboard; the app's responder interface is part of the Expo Router application and supports web layout.

The current working tree has replaced email-string responder authorization with a verified Firebase custom claim checked by Firestore, RTDB, the client, and FastAPI. Firestore and RTDB rules were deployed to sentinel-a33d7; a trusted Admin SDK script grants or revokes the claim. Production claim assignments and Cloud Functions deployment remain unverified.

This follow-up also makes broadcast history responder-only while exposing one validated latest alert, moves citizen distress writes behind an authenticated callable with idempotency and a three-per-minute per-account limit, bounds selected responder and assessment feeds, pages push-token scans, adds a process-local assessment limit, and configures Firebase Hosting security headers. The assessment limiter is not shared across workers, and in-memory/process limits are not substitutes for gateway quotas. RTDB citizen safety and live-location feeds still scale with the number of citizens. Firebase Console settings, push delivery guarantees, App Check, backups, and current dependency advisories remain unverified.

**Overall assessment:** The checked-in code has materially improved authorization, public data exposure, and request bounds. Before operational reliance, deploy the matching Cloud Functions and verify the external controls listed below. This repository review is not a production penetration test or certification.

## 2. System Architecture

| Component | Evidence and role | Communication |
|---|---|---|
| Expo / React Native client, including web responder screens | `package.json`, `app/`, `components/`, `providers/` | Firebase client SDK directly to Authentication, Firestore, and RTDB; HTTPS to public weather/geography/routing services and optional assessment API |
| Firebase Authentication | `lib/authService.ts`, `lib/firebaseAuth*.ts` | Email/password; app also uses a separate anonymous auth instance for signed-out push-token registration (`components/CitizenPushRegistration.tsx`) |
| Cloud Firestore | `firestore.rules`, `lib/authService.ts`, `lib/responderService.ts` | Citizen profiles, private registration identity claims, direct conversations; assessment API reads records and writes review audit through Admin SDK |
| Realtime Database | database.rules.json, lib/responderService.ts, lib/distressService.ts, lib/liveLocationService.ts | Live locations, distress, safety state, reports, map features, responder-only broadcast history, public latest broadcast, push token records |
| Cloud Functions | `functions/index.js`, `functions/package.json` | Authenticated distress callable; RTDB broadcast-created trigger pages registered push tokens and calls Expo Push API |
| Assessment backend | `backend/main.py`, `backend/sentinel_data.py` | FastAPI verifies Firebase ID tokens, authorizes responder email/custom role, reads Firebase using Admin SDK, optionally queries Open-Meteo, returns deterministic assessment and records review audit |
| Hosting | `firebase.json` | Firebase Hosting serves `dist` as a single-page app; security headers and deployed hosting settings are not defined in this file |
| ESP32 / water sensor | No firmware files, device endpoint, MQTT configuration, or device identity code found | Not assessable from this repository |

Firebase client configuration is read from `EXPO_PUBLIC_*` variables in `lib/firebase.ts`; Expo inlines such variables into client bundles. These values are identifiers/client configuration, not authorization controls. The local `.env` is ignored by `.gitignore` and was not included in tracked-file output. Its values are intentionally omitted here. `package-lock.json` was already modified in the worktree at audit time; this audit did not alter it. A read-only `npm audit --package-lock-only` attempt could not retrieve advisories: the sandbox request failed, and the approved retry failed certificate validation against `registry.npmjs.org`; using Node's system CA store stalled without returning results and was stopped. Dependency CVE status is therefore **unverified**, not clean.

## 3. Attack Surface Analysis

- Public mobile/web client and Firebase client SDKs; authentication and client-provided identity/profile data.
- RTDB user writes for safety, live location, and push token registrations; authenticated callable writes for distress; verified custom-claim writes for operational data.
- Public reads of one latest broadcast record and live client listeners; responder broadcast history is claim-protected.
- FastAPI `/health`, `/v1/assessments`, and `/v1/assessments/review` endpoints; deployment URL, ingress limits, TLS termination, and infrastructure controls are not supplied.
- Firebase-triggered push processing and outbound Expo Push API requests.
- Third-party HTTPS data providers: Open-Meteo, USGS, PSGC, OSRM, RainViewer, NASA GIBS, GDACS, MapTiler (optional), and Expo Push.
- No repository evidence of an SQL database, shell invocation, file-upload feature, custom HTTP server in Node, or ESP32 firmware.

## 4. Complete Vulnerability Assessment

### Finding F-01 — Responder access depends on deployed custom claims

- **Status:** Prior hard-coded-email issue is corrected in code and the current Firestore/RTDB rules are deployed to sentinel-a33d7; production role assignment remains unverified.
- **Affected evidence:** `firestore.rules`; `database.rules.json`; `providers/AuthProvider.tsx`; `backend/main.py`; `functions/scripts/manage-responder.js`.
- **Evidence:** Firestore, RTDB, client routing, and FastAPI require `responder: true` and verified email. The Admin SDK role tool grants/revokes the claim and refuses unverified or disabled accounts.
- **Remaining risk:** Custom claims must be granted exclusively by trusted operators. The repository cannot show who has the claim in Firebase Authentication; assessment API and callable deployment status also remain unverified.
- **Verification:** Deploy the checked-in rules/functions to staging, verify ordinary/unverified accounts are denied, verify a designated responder can perform expected actions, and inspect production custom claims and deployed rules before use.

### Finding F-02 — Broadcast exposure is reduced to one public latest alert

- **Status:** Prior full-history exposure is corrected in checked-in rules and client code; updated RTDB rules were deployed to sentinel-a33d7.
- **Evidence:** `/broadcasts` now requires a verified responder claim. `/latestBroadcast` is a single schema-validated record readable publicly for foreground alerts and notification display.
- **Remaining risk:** The public alert is overwritten by each new announcement and is not an archive. Existing historical records remain in Firebase, protected only after the updated rules are deployed. Public reads can still be automated, though the available record is bounded.
- **Verification:** Emulator unauthenticated reads of `/broadcasts` must fail, `/latestBroadcast` must succeed, and citizens/responders must retain their intended flows.

### Finding F-03 — Distress submissions use a callable, idempotency key, and per-account limit

- **Status:** Mitigation implemented in the current working tree; deploy `createDistressSignal` and the updated RTDB rules with the client build.
- **Evidence:** Direct citizen writes to `/distressSignals` are denied. The callable requires Firebase Authentication, validates coordinates/request IDs, returns an existing same-owner signal for a replayed request ID, and allows at most three new requests per account per 60-second window. Signal and citizen notice are written together using Admin SDK access.
- **Remaining risk:** A caller can still send three distinct requests in the window. A failure after consuming the rate slot can temporarily use a quota without creating a signal. Add monitoring and assess an emergency-safe override path before operational deployment.
- **Verification:** Staging tests should cover unauthenticated calls, malformed coordinates, replayed IDs, cross-user IDs, quota behavior, atomic writes, and deployment-region configuration.

### Finding F-04 — Several growing feeds are bounded; citizen-wide live feeds remain unbounded

- **Status:** Partial mitigation implemented.
- **Evidence:** Responder citizens, distress, map-feature, and report queries are capped at 500 records. Assessment duplicate comparisons use the latest 500 records from the previous 30 days; map context is capped at 500. Push-token records are read in pages of up to 100 users instead of downloading the entire tree at once.
- **Remaining risk:** Safety and live-location maps still subscribe to all current citizen records, which scales with the citizen population. Old broadcast/report/distress records still need retention and archival policy. Push page processing is sequential and has no retry queue/dead-letter handling; failed deliveries need monitoring.
- **Verification:** Exercise feeds with more than 500 records and confirm responders understand views are capped; measure read counts, function runtime, delivery latency, and API response time using representative staging data.

### Finding F-05 — Assessment requests have a process-local rate limit

- **Status:** Partial mitigation implemented.
- **Evidence:** Assessment and review share a limit of 30 requests per verified responder UID per minute and return HTTP 429 with Retry-After. RTDB context reads are bounded as described in F-04.
- **Remaining risk:** Limits are per Python process and can be bypassed across workers/instances. Production still needs a shared gateway quota, request/concurrency budgets, and monitoring. The in-process limit is a backstop, not an availability guarantee.
- **Verification:** Check 429 behavior in staging and confirm gateway enforcement is shared across all production instances.
### Finding F-06 — App Check enforcement is not evidenced

- **Severity:** Low / security improvement (not a confirmed missing production control)
- **Affected evidence:** No App Check initialization or enforcement configuration found in the inspected source/configuration; Firebase Console enforcement is external to the repo.
- **Evidence and limits:** Firebase App Check can reduce unauthorized clients calling Firebase services, but the repo alone cannot show whether the project enables it, and App Check does not replace Security Rules or role authorization.
- **Remediation:** Confirm App Check providers for supported Android, iOS, and web clients and monitor metrics before enforcing it service-by-service. Preserve emulator and legitimate CI access paths.
- **Verification:** Check Firebase Console enforcement status and exercise legitimate app and emulator flows in staging.

## 5. Firebase Security Assessment

- **Firestore:** Rules restrict profiles to the owner or verified custom-claim responders; identity claims are private to clients; assessment audit is client-denied; conversations are scoped to the citizen UID or verified responders. Conversation writes validate sender identity, role, text type/length, and allowed keys.
- **Realtime Database:** Rules validate schemas and coordinates and scope citizen data by UID. Broadcast history now requires a verified responder claim; /latestBroadcast is the only public broadcast record. Direct citizen distress writes are denied; the callable uses Admin SDK writes. Some live safety/location subscriptions still read all citizens.
- **Cross-database consistency:** Firestore, RTDB, the client, and FastAPI use the same verified custom responder claims; production deployment and claim assignment still need verification.
- **Firebase Auth:** Email/password is implemented; verification email is sent, but setup documentation explicitly says verification is not required. Anonymous auth is used for signed-out push registration. Account-enumeration and brute-force protections depend on Firebase Auth project configuration, which is not included. No MFA enforcement evidence was found.
- **App Check:** No code/config evidence found; Console state unverified.
- **Excessive reads/writes:** See F-02 through F-05. Firebase quotas, billing alerts, backups, PITR, and restore drills cannot be verified from the repository.

## 6. API Security Assessment

The only custom API implementation found is FastAPI in `backend/main.py`; no separate Node.js API server was found. It verifies bearer ID tokens with Firebase Admin SDK and requests revocation checking, validates request bodies with Pydantic, limits field lengths, restricts CORS origins via configuration, hides interactive docs in production mode, and does not expose dispatch or official-warning endpoints. These are positive controls.

Responder authorization uses verified custom claims in the checked-in code (F-01); production role assignment and deployment remain unverified. Assessment throttling is process-local (F-05). The API returns generic internal error types rather than incident text or stack traces, which limits disclosure. `/health` is public and returns only service status. The review endpoint records an audit entry with a server-generated time, but admin SDK deployment identity and least-privilege IAM are outside the repository evidence. No SQL injection, command injection, SSRF endpoint, mass assignment, or arbitrary path selection was identified in inspected API code. Weather requests use a fixed HTTPS hostname and numeric coordinates.

## 7. Mobile Application Security

- Firebase web configuration and MapTiler key are client-visible by design because they use `EXPO_PUBLIC_*`; restrict/quota provider keys and rely on database/API authorization. Expo documentation states these values are inlined into application bundles. No private service-account key was found in tracked source reviewed.
- Native Firebase auth is configured for in-memory persistence; web uses browser session persistence. Location-sharing preference is stored in AsyncStorage, but it is a non-secret opt-in flag. No passwords or ID tokens are explicitly written to AsyncStorage in inspected app code.
- Location sharing is foreground-only and requires foreground permission; this reduces background collection exposure. However, shared coordinates and distress details are sensitive personal data and require access monitoring, retention policy, and production privacy review.
- A WebView loads Leaflet and related scripts/styles from `unpkg.com` in `lib/mapHtml.ts`; this introduces third-party script availability and supply-chain exposure. Pinning versions is present in URLs, but integrity hashes/CSP are not evident. Dynamic `innerHTML` found in the map creates static UI markup; inspected interpolation does not inject user-supplied content. Continue to avoid inserting untrusted data into HTML.
- `sentinel` deep-link scheme exists in `app.json`; no sensitive action handler was identified from static inspection. A full link and navigation test was not performed.
- Reverse engineering of mobile JavaScript and embedded public keys is expected; no obfuscation claim is made. Hosting security headers are configured in firebase.json, but deployment is unverified. The map WebView uses pinned third-party scripts without an evident content security policy.

## 8. Network Security

Application service URLs inspected use HTTPS for Firebase, public weather/route sources, Expo Push, and the optional assessment endpoint configured by environment. No custom certificate bypass or disabled certificate validation was found. Native platform certificate validation is provided by platform networking in inspected code; runtime interception was not tested. Hosting headers are configured in firebase.json, but live HSTS/CDN/API configuration and deployment were not verified. No evidence of CSRF-prone cookie-authenticated custom API routes was found; the assessment API uses bearer tokens and CORS is not an authorization boundary.

## 9. IoT Security

No ESP32 source, firmware artifacts, water-level sensor ingestion endpoint, device credentials, MQTT broker configuration, or provisioning process were found. Fake readings, device impersonation, replay, firmware tampering, Wi-Fi credential exposure, device TLS, and sensor calibration cannot be assessed. Do not treat any client- or device-submitted measurement as trusted without authenticated device identity, signed/fresh readings, replay protection, validation, and monitored provisioning. These are required evidence items for a future IoT-specific review, not confirmed vulnerabilities in absent files.

## 10. Infrastructure and Performance Security

The project uses managed Firebase services, which do not by themselves prove SENTINEL has application-level availability or emergency delivery guarantees. The push function sends Expo requests in batches and reads push-token users in pages, but processes work sequentially and has no explicit retry queue/backoff or dead-letter mechanism. Function runtime retry/deployment settings are not visible. Delivery receipts are examined for DeviceNotRegistered; other errors are logged.

The FastAPI service has no deployment manifest, container, gateway, autoscaling, backup plan, or disaster recovery procedure in the repository. Several feeds are bounded, while citizen-wide safety/location subscriptions remain broad as detailed in F-04. The code has some bounded behavior (assessment limits conversation history to 100 messages, weather HTTP timeout and 512 KB response read, and push request batch size 100), but that does not establish system-wide concurrency or capacity. No DDoS, load, or production availability testing was performed.

Emergency notification reliability is not guaranteed by this code alone: mobile push delivery depends on network, provider, permissions, OS behavior, token freshness, function execution, and external Expo service availability. In-app foreground broadcasts require a live database connection. Establish a documented fallback channel, delivery monitoring, alert age/acknowledgment metrics, and disaster recovery procedures before operational reliance.

## 11. Risk Classification Matrix

| ID | Finding | Severity | Confidence |
|---|---|---:|---|
| F-01 | Custom-claim authorization implemented; production deployment unverified | High if deployment differs | Code confirmed; production unknown |
| F-02 | Public latest alert only; responder history protected by checked-in rules | Low residual | Code confirmed; deployed rules unknown |
| F-03 | Callable distress creation has idempotency and three-per-minute account limit | Medium residual | Code confirmed; function deployment unknown |
| F-04 | Selected feeds and push-token scans bounded; live citizen feeds remain broad | Medium | Code confirmed; scale unknown |
| F-05 | Assessment limit is process-local; shared gateway limit still needed | Medium residual | Code confirmed; deployment unknown |
| F-06 | App Check status unknown | Low / improvement | Unverified external configuration |

## 12. Recommended Fixes

1. **Before operational use:** Deploy and verify custom-claim rules and callable functions; inspect production responder claims and run the documented staging authorization checks.
2. **Reduce public data exposure:** Keep /latestBroadcast limited to approved fields and define retention for responder-only broadcast history.
3. **Protect emergency workflows from abuse:** Verify the callable quota and replay behavior in staging, and add alerting for repeated failures and suspicious activity.
4. **Bound data growth and work:** Add retention/archival for stored incidents and a user-visible path for records beyond capped responder feeds; measure the still-wide live safety/location subscriptions.
5. **Harden Firebase deployment:** Verify App Check, MFA for privileged users, Auth anti-abuse settings, alerting/billing budgets, backups/PITR, and restore procedures.
6. **Harden API and notifications:** Add a shared gateway quota for the assessment API, then configure retry/backoff, dead-letter handling, push delivery metrics, and service availability targets.
7. **Complete missing scope:** Provide ESP32 firmware/provisioning and sensor protocol, deployed hosting/API configuration, Firebase Console settings, Storage rules if Storage is used, and operational recovery documentation for follow-up review.

## 13. Security Testing Procedures

All following procedures are for an isolated Firebase project/emulator or authorized staging environment. No destructive or production tests were run.

1. Import checked-in Firestore and RTDB rules into Firebase Emulator Suite. Exercise each path as unauthenticated, citizen A, citizen B, ordinary responder, and properly claimed responder.
2. Confirm user A cannot read user B profile, messages, live location, safety status, or distress notice; confirm ordinary and unverified users cannot perform responder actions after F-01 remediation.
3. Confirm public clients can read only intended current broadcast fields; confirm full broadcast history is inaccessible.
4. Test RTDB schema bounds, invalid coordinates, unexpected fields, unauthorized updates, and delete behavior.
5. Test distress rate limits, idempotency, and legitimate retries with controlled staging bursts.
6. Test FastAPI invalid/expired/revoked token responses, role authorization, request limits, oversized inputs, missing incidents, provider timeouts, and audit record access.
7. Test push function retries and partial Expo failures using a stubbed endpoint/emulator; confirm invalid tokens are removed and failed valid tokens are retried or surfaced.
8. Perform a dependency/advisory scan against the lockfiles in CI without installing or updating packages during this audit. Run a separate authorized staging load test before capacity commitments.
9. Verify Firebase Console App Check, MFA, Auth anti-abuse settings, billing alerts, backup/PITR, IAM, hosting headers, API TLS, and deployment autoscaling directly.
10. For IoT, conduct a separate device threat model and authorized lab tests covering identity, message freshness/signatures, replay, firmware signing, credential provisioning, and sensor failure modes.

The lockfile advisory scan remains outstanding because the npm registry could not be reached successfully from this environment. No package installation or update was performed.

## 14. Final Security Assessment

The current working tree has materially improved responder authorization, broadcast history privacy, distress submission controls, request bounds, and hosting headers. The remaining work is to deploy and verify the corresponding Cloud Functions, confirm production custom claims and external Firebase settings, add a shared assessment API quota, and establish retention and delivery monitoring. Firestore and RTDB rules were deployed; no Firebase emulator, production account, or real push delivery was exercised for this follow-up.

This assessment makes no claim about active production exploitability, deployed configuration, live package CVEs, emergency delivery success, ESP32 security, or disaster recovery. These require access to deployment and Firebase Console configuration, a current advisory scan, device firmware, and authorized staging/live testing.
## Evidence and references

- Repository configuration and code listed in each finding; line numbers refer to the checked-in files at audit time.
- Expo SDK 58 reference and environment-variable guidance: [SDK 58 documentation](https://docs.expo.dev/versions/v58.0.0/), [Expo environment variables](https://docs.expo.dev/guides/environment-variables/).
- Firebase guidance: [Verify Firebase ID tokens](https://firebase.google.com/docs/auth/admin/verify-id-tokens), [Custom claims and Security Rules](https://firebase.google.com/docs/auth/admin/custom-claims), [Realtime Database Security Rules](https://firebase.google.com/docs/database/security).
