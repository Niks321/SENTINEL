# SENTINEL Project Handoff

Updated: 2026-12-02 (registration verification and address fallbacks)

## Start here

SENTINEL is an Expo Router / React Native emergency response app for residents and MDRRMO responders. It includes citizen alerts, maps, distress signals, evacuation centers, responder broadcasts, and an ESP32 water-level sensor integration.

Before changing Expo, EAS, or React Native APIs, read the Expo major version from `package.json` and consult the matching Expo docs. This project is on Expo SDK 58. See the repository `AGENTS.md` for required commands and conventions. There is no `bun.lock`; use npm/npx commands.

## Current status

- Background Android push uses a free Cloudflare Worker that sends directly through Firebase Cloud Messaging (FCM); Firebase Functions are not required.
- Worker URL: `https://sentinel-push-dispatcher.bniksur.workers.dev`
- Latest known Worker deployment: `1e4526e7-8eb3-448f-88be-4f597150bc91`.
- The Worker had been unable to read Firebase Realtime Database tokens because its OAuth scope list omitted `userinfo.email`. That scope was added alongside `firebase.database` and `firebase.messaging`, and the Worker was redeployed. A database access check then succeeded and two registered Android tokens passed FCM dry-run validation. No live notification was sent as part of that validation.
- Manual responder broadcasts use the Worker. The local IoT backend was previously missing `SENTINEL_PUSH_DISPATCH_URL` and `SENTINEL_PUSH_DISPATCH_SECRET`; sensor-created broadcasts will not push until those are set to the Worker URL and the same dispatch secret stored in Cloudflare. The secret cannot be retrieved from Cloudflare; configure it from the secret source.
- Current app config uses Android `versionCode` 5. Build 4 (`cadccf29-e0b2-479e-b0c6-ee7057621376`) predates the registration email-link and icon/splash updates. Build a new preview APK before sharing; there is no build 5 artifact yet.

## Most recent app changes

- `app/onboarding.tsx`: refreshed the four-step citizen onboarding, added a sensor -> MDRRMO -> residents response flow, household preparedness details, screen transitions, staggered card entrance animations, and a gently pulsing logo.
- On the final onboarding step, tapping **Evacuation Alerts** calls the native notification permission API. Tapping **Location & Geofence** requests foreground location permission. The tiles show the current OS permission state and refresh when the app returns from phone Settings. If the OS will not show a permission dialog again, the tile offers **Open Settings**.
- **Continue - Register** navigates to registration; it does not request permissions itself. Users request permissions with the two permission tiles.
- Location permission currently requests foreground access only. Do not describe this as background location tracking. Expo Go and web previews cannot register the native FCM push path; verify push using a standalone installed Android APK.
- `providers/OnboardingProvider.tsx`: completion key is now `sentinel.onboarding.completed.v3`, so existing installs see the refreshed onboarding once after upgrading.
- `lib/notifications.ts`: `prepareAlertNotifications()` returns `canAskAgain` for permission UI handling.
- `app/(auth)/register.tsx`: registration keeps the existing form, assistance dropdown, static `+63` phone prefix, and strong-password validation. Tapping **Register** creates the Firebase Auth user/profile and sends Firebase Auth's built-in verification email link (configured under Firebase Console > Authentication > Templates > Email address verification), then routes directly to `app/(auth)/verify-email.tsx`. No custom OTP sender or Firebase Functions are needed.
- Address selectors load the chosen town/city's dependent PSGC barangay list. The primary PSGC Cloud lookup has a PSGC GitLab mirror fallback, each request times out after six seconds, and the barangay field remains a searchable dropdown. If both sources fail, a retry control is shown rather than switching to free text.
- Firebase's built-in template sends a link, not a numeric code. Registration keeps the new user signed in on the confirmation screen; tapping the link and returning to SENTINEL, then pressing **I've verified my email**, reloads the account and checks `emailVerified`. The confirmation screen explains inbox/spam checks, displays a one-minute resend countdown after successful sends, and shows a retry message if Firebase rejected the initial send. `AuthProvider` carries this initial-send result across the route change.
- The profile's numeric code flow is phone/SMS (`lib/smsVerificationService.ts`); profile email verification also uses a link. Keep `SEMAPHORE_API_KEY` server-side for SMS.
- `app.json` points to the transparent SENTINEL shield mark, transparent Android adaptive-icon background, and navy native splash config plugin. `app/_layout.tsx` no longer calls `SplashScreen.setOptions`, which warned in Expo Go. The app's `SplashAnimation` is separate. Expo Go does not reproduce standalone splash behavior; inspect the native splash on an installed build.
- `expo-splash-screen` is installed at the SDK 58 compatible version.

## Push notification architecture and test steps

1. Install the latest completed APK and open SENTINEL once. Allow notification permission. This registers the Android FCM token under Firebase RTDB `pushTokens/{uid}` after sign-in/registration.
2. Confirm `EXPO_PUBLIC_SENTINEL_PUSH_DISPATCH_URL` is set in `.env` and EAS `preview` environment before building. The current Worker URL is listed above.
3. Create a responder broadcast and check the response for push delivery/failure counts. The Worker returns sanitized failure reason counts; it does not expose credentials.
4. For IoT alerts, configure `SENTINEL_PUSH_DISPATCH_URL` and `SENTINEL_PUSH_DISPATCH_SECRET` in the backend host environment. The secret must match Cloudflare Worker configuration.
5. If notification permission was previously denied, use the onboarding tile's **Open Settings** action and enable notifications for SENTINEL.

Android notifications should be tested while the app is backgrounded or swiped away, not force-stopped from Android Settings. Android force-stop blocks delivery until the app is opened again. A browser tab is a separate Web Push implementation and is not covered by native FCM.

Relevant files:

- Worker: `workers/push-dispatcher/src/index.js`
- Worker setup/secrets: `workers/push-dispatcher/README.md`
- Client token registration: `components/CitizenPushRegistration.tsx`
- Notification setup: `lib/notifications.ts`
- Broadcast dispatch calls: `lib/responderService.ts`, `components/ResponderBroadcastScreen.tsx`
- IoT endpoint: `backend/main.py`
- Sensor classification: `backend/iot_water_sensor.py`
- Sensor firmware: `iot/esp32_ultrasonic_water_sensor/esp32_ultrasonic_water_sensor.ino`

## IoT water sensor

- Firmware reads an HC-SR04 / JSN-SR04T sensor on TRIG pin 5 and ECHO pin 18; it applies median-of-five filtering and a five-second sustained detection delay.
- Backend endpoint: `POST /v1/iot/water-level`, protected by `X-IoT-Key` / `SENTINEL_IOT_API_KEY`.
- Distance thresholds in `backend/iot_water_sensor.py`: over 100 cm = safe/none; 61-100 cm = yellow/prepare; 31-60 cm = orange/prepare to evacuate; 30 cm or less = red/evacuate.
- Backend checks `iotConfig/autoBroadcastEnabled`, writes broadcast and sensor state, applies cooldown to same-level alerts, and escalates immediately for a higher warning. It can publish an all-clear broadcast when an IoT-origin warning recedes.
- Responder UI in `components/ResponderBroadcastScreen.tsx` includes live sensor status and an auto-broadcast toggle. Firebase RTDB rules in `database.rules.json` must be deployed for responder access to sensor/config nodes.
- Firmware Wi-Fi credentials, API keys, service-account JSON, and dispatch secrets must come from local ignored files or environment variables. Do not copy secrets into this handoff or commit them.

## Builds and verification

- EAS preview profile in `eas.json` creates an internal Android APK. Production profile creates an Android App Bundle.
- Registration uses the Firebase Auth email verification template and does not require a Blaze upgrade. The Firebase Functions deployment attempt failed on Spark; those Functions are not part of mobile registration. Unverified signed-in accounts are routed to `app/(auth)/verify-email.tsx` until the link is confirmed and the user refreshes verification status.
- Backend unit tests previously run: `python -m unittest backend/tests/test_iot_water_sensor.py` (4 passed). Re-run if backend/sensor code changes; no need to rerun for UI-only edits unless requested.
- To build/share these latest UI and native icon/splash changes, set `EXPO_PUBLIC_SENTINEL_PUSH_DISPATCH_URL` in the app environment and run `eas build --platform android --profile preview`. The new Android build number is 5.
- To deploy RTDB rules if needed: `npx firebase-tools deploy --only database`.
- Deploy Worker changes from `workers/push-dispatcher` using Wrangler after checking its README and confirming the correct secrets are configured.

## Security and project notes

- Never print or commit `.env`, Firebase service-account JSON, Cloudflare secrets, or private signing credentials.
- Use the Cloudflare Worker for push dispatch only. Keep Semaphore API keys server-side; Firebase Auth handles registration email links.
- Android notifications require a standalone build with native Firebase configuration from `google-services.json`. Expo Go is not a valid FCM test environment on this SDK.
