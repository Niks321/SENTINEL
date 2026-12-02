# SENTINEL free push dispatcher

This Worker replaces the Firebase Realtime Database-triggered Function for projects that stay on Firebase Spark. It is invoked after a responder publishes a broadcast and after the IoT backend creates an automatic broadcast. It does not poll Firebase.

On Android, the app registers its native FCM token. The Worker reads the broadcast and registered tokens using a Firebase service account, then sends high-priority notifications through FCM. The Expo push endpoint is retained for iOS Expo tokens. Expo's push service itself is free; iOS delivery still needs valid APNs credentials configured for the Expo project.

## One-time setup

1. Create a Cloudflare account on the Free plan and install the Worker CLI with `npx wrangler login`.
2. Create a dedicated Google service account for this Worker. Grant it **Firebase Realtime Database Admin** and **Firebase Cloud Messaging API Admin**, then create a JSON key. Keep this key private and never commit it.
3. From this directory, run `npx wrangler secret put FIREBASE_SERVICE_ACCOUNT_JSON` and paste the service-account JSON when prompted.
4. Add Worker secrets `FIREBASE_API_KEY` (the Firebase Web API key) and `SENTINEL_PUSH_DISPATCH_SECRET` (a new long random secret). Set the same dispatch secret as `SENTINEL_PUSH_DISPATCH_SECRET` in the IoT FastAPI host environment.
5. Deploy with `npx wrangler deploy`. Copy the resulting `workers.dev` URL to `EXPO_PUBLIC_SENTINEL_PUSH_DISPATCH_URL` in the app's local `.env` and EAS `preview`/`production` environments.
6. Rebuild and install the Android APK. Open it once and allow notifications so its native FCM token is saved in Realtime Database.

The Free plan currently allows 100,000 Worker requests per day. This Worker makes one invocation per 40 saved devices; the app and backend paginate automatically. Check the current [Cloudflare Workers limits](https://developers.cloudflare.com/workers/platform/limits/) before broad deployment.

## Safety and delivery notes

- Manual dispatches require a Firebase ID token belonging to a verified responder.
- IoT dispatches require the separate `SENTINEL_PUSH_DISPATCH_SECRET`; never put it in the mobile app or ESP32 firmware.
- The Worker uses the Firebase service account only to read broadcast/token records and send FCM messages. Do not reuse the broad Admin SDK key used by a local backend; create the dedicated service account above.
- iOS Expo tokens are sent through Expo Push Service and require APNs credentials in EAS. The direct FCM path in this Worker is for Android native tokens.
- If a broadcast is written by a new code path, that path must call this Worker after the RTDB write. Realtime Database triggers are not available in Firebase Spark.
