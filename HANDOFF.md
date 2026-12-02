# SENTINEL Session Handoff (2026-12-01 / 2026-12-02)

## 1. ESP32 Ultrasonic Water-Level Sensor & Auto-Broadcast
- **Firmware:** `iot/esp32_ultrasonic_water_sensor/esp32_ultrasonic_water_sensor.ino`
  - Sensor pins: HC-SR04 / JSN-SR04T on `TRIG_PIN = 5`, `ECHO_PIN = 18`.
  - Uses median-of-5 filtering (`readFilteredDistanceCm()`) across `2.0–400.0 cm`.
  - Enforces a **5-second sustained detection delay** (`SUSTAINED_DELAY_MS = 5000`) before sending `POST` to the backend, resetting immediately if water/object recedes or goes out of range (`distanceCm < 0`).
  - Configured for Wi-Fi `BABIA HOME FIBER` (`SERVER_URL = "http://192.168.100.68:8000/v1/iot/water-level"`, `IOT_API_KEY = "sentinel-iot-2026"`).
  - Non-blocking `http.setTimeout(4000)` and `ensureWifiConnected()` for standalone power-bank operation on the same LAN.
- **Backend Classification & Endpoint:**
  - `backend/iot_water_sensor.py`: `classify_water_distance(distance_cm)` maps sensor distance to SENTINEL levels:
    - `> 100 cm`: `none` (Safe)
    - `61–100 cm`: `yellow` (Prepare)
    - `31–60 cm`: `orange` (Prepare to evacuate)
    - `<= 30 cm`: `red` (Evacuate now, sets `routeTrigger: true`)
  - `backend/main.py`: Added `POST /v1/iot/water-level` (`ingest_water_level`) protected by `X-IoT-Key` (`SENTINEL_IOT_API_KEY`).
    - Requires `sustained_ms >= 2000` (`MIN_SUSTAINED_MS`).
    - Respects `iotConfig/autoBroadcastEnabled` in Firebase RTDB (defaults to `true`).
    - Writes to `broadcasts/{id}`, `latestBroadcast`, `activeWarning`, and `iotSensors/{sensor_id}` (with 60s same-level cooldown, immediate escalation on higher warning level).
    - **Auto-All-Clear:** When `warning_level == "none"` and `activeWarning.updatedBy` starts with `"iot:"`, automatically resets `activeWarning.warningLevel` to `"none"` and publishes an `"All clear"` broadcast.
- **Firebase Rules:** `database.rules.json`
  - Added responder-only `.read` on `iotSensors` (`.write: false` for clients; backend Admin SDK writes it) and responder `.read`/`.write` on `iotConfig/autoBroadcastEnabled`.
- **Admin/Responder UI:**
  - `lib/responderService.ts`: Added `IotWaterSensor` type, `subscribeIotSensors`, `subscribeAutoBroadcastEnabled`, `setAutoBroadcastEnabled`.
  - `components/ResponderBroadcastScreen.tsx`: Added the **Ultrasonic water sensor auto-broadcast** panel with live distance/level display, `Auto ON / Auto OFF` toggle, and inline `PERMISSION_DENIED` guidance if RTDB rules are not yet deployed.

## 2. Runtime Bug Fixes in Existing App Code
- `lib/responderService.ts`: Made `isEvacuationRouteTrigger` and `isAllClearBroadcast` null-safe (`(item.category ?? '').trim()`) to fix `Cannot read properties of undefined (reading 'trim')`.
- `app/notifications.tsx`: Made `distressNotice.status` and `distressNotice.message` null-safe before `.replace(...)` to fix `Cannot read properties of undefined (reading 'replace')`.
- `.gitignore`: Added `*firebase-adminsdk*.json` so downloaded Firebase Admin service account JSON files are not committed.

## 3. Android APK / EAS Build & App Icon Fixes
- **EAS Config:** Created `eas.json` with `preview` (`android.buildType: "apk"`) and `production` (`android.buildType: "app-bundle"`).
- **App Icon:** Generated `assets/icon.png` (1024x1024), `assets/splash-icon.png` (1024x1024), `assets/android-icon-foreground.png` (1024x1024 with adaptive-icon safe padding), and `assets/favicon.png` (48x48) from `assets/sentinel-logo.jpg` (used in `components/SplashAnimation.tsx`). Updated `app.json` `android.adaptiveIcon` to `backgroundColor: "#FBFBFB"`.
- **Android R8 Crash Fix:** Added `plugins/withWorkManagerProguard.js` and registered it in `app.json` to keep `androidx.work.**`, `androidx.room.RoomDatabase`, and `androidx.work.impl.WorkDatabase_Impl` in `proguard-rules.pro` (fixes `java.lang.RuntimeException: Failed to create an instance of class androidx.work.impl.WorkDatabase.canonicalName` on release APK launch).
- **EAS Env:** User ran `eas env:push --environment preview --path .env` (`Uploaded env file to preview.`).

## 4. Verification Observed
- `python -m unittest backend/tests/test_iot_water_sensor.py`: 4/4 passed.
- `npx tsc --noEmit`: exited 0 (prior to the null-safe `.trim()`/`.replace()` edits; re-run `npm run typecheck` after any further TS changes).
- `node -e "const p = require('./plugins/withWorkManagerProguard'); ..."`: confirmed plugin exports function and registers `mods.android.dangerous`.

## 5. Pending / Operational Commands for Next Session
### Background push notifications (required before Android delivery)
- The free alternative is implemented in `workers/push-dispatcher/`. It sends directly to Android FCM from Cloudflare Workers and is invoked after manual broadcasts and IoT-created broadcasts. It avoids Firebase Functions and its Blaze billing requirement.
- Firebase Android registration exists as `1:865835799423:android:723bdc94ab41f73b4c804a`; `google-services.json` is at the project root and `app.json` references it. Android clients now save native FCM tokens under `pushTokens/{uid}`.
- Follow `workers/push-dispatcher/README.md` to create a dedicated Firebase service account, add its key and dispatch secrets to Cloudflare, deploy the Worker, and set its URL in the app's local/EAS environment and IoT backend environment.
- Build and install a new Android APK after setting `EXPO_PUBLIC_SENTINEL_PUSH_DISPATCH_URL`; the existing installed APK cannot register native FCM tokens. Launch the new app once and allow notifications.
- The Expo push route remains for iOS, which requires APNs credentials in EAS. Android may receive while backgrounded or swiped away; Android force-stop and disabled notification permission still prevent delivery until the user opens/enables the app again.

1. **Run Backend Locally (when testing ESP32 on LAN):**
   ```powershell
   $env:SENTINEL_FIREBASE_DATABASE_URL="https://sentinel-a33d7-default-rtdb.asia-southeast1.firebasedatabase.app"
   $env:GOOGLE_APPLICATION_CREDENTIALS="C:\Users\2002AS\SENTINEL\my-app\sentinel-a33d7-firebase-adminsdk-fbsvc-b908669c54.json"
   $env:SENTINEL_IOT_API_KEY="sentinel-iot-2026"
   python -m uvicorn backend.main:app --host 0.0.0.0 --port 8000
   ```
   *(For standalone field use without a laptop on the LAN, deploy `backend/main.py` to a cloud host and update `SERVER_URL` in the `.ino` sketch.)*
2. **Deploy Firebase RTDB Rules / Functions (if not yet deployed):**
   ```powershell
   npx firebase-tools deploy --only database
   npx firebase-tools deploy --only functions
   ```
3. **Rebuild & Share APK (with `withWorkManagerProguard` + `.env` + SENTINEL icon):**
   ```powershell
   eas build -p android --profile preview
   ```
   *(If FCM push notifications are needed on standalone Android APKs, ensure `google-services.json` is added to the project root, referenced via `android.googleServicesFile` in `app.json`, and FCM V1 credentials are configured via `eas credentials -p android`.)*
