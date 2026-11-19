# Connect SENTINEL to Firebase

1. In [Firebase Console](https://console.firebase.google.com/), select the SENTINEL project and add a **Web app**. Copy its Firebase configuration values.
2. In **Authentication → Sign-in method**, enable **Email/Password**.
3. Create a **Cloud Firestore** database.
4. Copy `.env.example` to `.env` and replace each value with the matching Firebase web app setting. These client settings are visible in the app bundle; never put service account keys or admin secrets here.
5. Deploy Firestore rules from the project directory:

   ```sh
   npx firebase-tools deploy --only firestore:rules --project sentinel-a33d7
   ```

6. Restart Expo to load environment values:

   ```sh
   npx expo start --clear
   ```

## Maps, weather, and directions

Set `EXPO_PUBLIC_MAPTILER_API_KEY` in `.env` to load MapTiler street tiles. The key is used in the client app to render the map, so restrict it in MapTiler where supported and monitor its usage. Weather forecasts currently come from Open-Meteo; RainViewer supplies observed radar tiles. Evacuation routes use the public OSRM road network and responder-marked centers and danger zones. They cannot account for live road closures, flood depth, vehicle or shelter capacity, or official evacuation instructions. Verify any suggested route with responders and local authorities before dispatch.

## Registration and duplicate protection

Email/password registration creates a Firebase Authentication account and saves the submitted profile in `users/{uid}` in Cloud Firestore. The profile and private identity claim are committed together. After a successful save, the app signs out and returns to Login so the person signs in explicitly. Passwords stay in Firebase Authentication and are never written to Firestore.

Firebase Authentication rejects an email already used by another account. The app also creates a private SHA-256 identity claim from the normalized first name, middle name, last name, and name extension. The address is excluded, so people may share an address. This prevents two new registrations with the same name details without exposing a readable name index.

Deploy the Firestore rules from the initial setup step after changing them. If registration fails with `permission-denied`, confirm that Cloud Firestore exists and the latest rules are deployed. A duplicate-name message can also mean an older registration attempt left a private identity claim without a profile; claims are intentionally unreadable from the app, so inspect and remove an orphan through Firebase Console or a trusted Admin SDK process only after confirming that no matching account exists.

Email verification is not required for citizen registration. A responder claim can only be granted to an enabled account with a verified email, and both the responder claim and verified-email claim are checked by the app, Firebase rules, and assessment API. Firestore connection errors such as `Could not reach Cloud Firestore backend` indicate a phone network, firewall, or Firestore availability problem; confirm the phone has internet access and that the project has a Firestore database before retrying. The app enables long polling to work around networks that interfere with Firestore's default WebChannel transport.

## Realtime Database and live location

The app connects to Realtime Database through `EXPO_PUBLIC_FIREBASE_DATABASE_URL`. It uses the database for foreground location sharing, citizen safety status, responder-published map features, broadcasts, distress reports, and response reports. Profiles use Cloud Firestore. Distress signals are visible only to signed-in responders. Citizen location sharing is opt-in and only shares while SENTINEL is open; responders can see a location only while it is being shared. This is not an automatic dispatch service. Citizens should call emergency services for immediate assistance.

Broadcast history is responder-only at `/broadcasts`; citizen and signed-out alert clients read only the single `/latestBroadcast` record. The responder write updates this record together with private history and `/activeWarning`. After changing `database.rules.json`, deploy the included rules:

```sh
npx firebase-tools deploy --only database --project sentinel-a33d7
```

If the app logs `permission_denied at /latestBroadcast`, confirm `EXPO_PUBLIC_FIREBASE_DATABASE_URL` points to the intended `sentinel-a33d7` database, deploy the rules to that project, and restart Expo with `npx expo start --clear`. Do not make broadcast history public to fix that error.

Broadcast publishing updates `/broadcasts/{id}`, `/latestBroadcast`, and `/activeWarning`. These writes require a verified ID token with the Admin SDK-managed `responder: true` custom claim. A denial at `/` means at least one path was rejected. Do not grant this claim from the client app or from user-editable profile data.

Distress signals are created through the `createDistressSignal` callable Cloud Function, which authenticates the citizen, applies a per-account limit of three submissions per minute, and writes the signal and citizen status atomically. Deploy the updated Functions before distributing the corresponding client build. Direct citizen writes to `/distressSignals` are denied by Realtime Database rules.

## Responder portal

The shared sign-in screen uses the signed-in Firebase Authentication ID token to choose a room. The responder workspace uses a desktop sidebar in a wide web browser and retains tab navigation on mobile.

Responder access is based on the Firebase ID token claims `responder: true` and `email_verified: true`; email verification alone does not grant privileges. Public registration creates citizen accounts only, with an immutable `role: "citizen"` profile. An administrator provisions a separate responder account in Firebase Authentication and grants its responder claim with the Admin SDK tool below. The role manager refuses to promote an account that already has a citizen profile. The command uses Application Default Credentials; do not create or commit a service-account key. After changing claims, the user must refresh their ID token or sign in again. The mobile and web app refresh token claims and route based on those claims. The checked-in rules require both claims.

To manage a responder role, install the Cloud Functions dependencies in the `functions` directory, authenticate with Google Application Default Credentials for the intended Firebase project, and run:

```powershell
node functions/scripts/manage-responder.js --project <firebase-project-id> grant <firebase-auth-uid>
node functions/scripts/manage-responder.js --project <firebase-project-id> revoke <firebase-auth-uid>
```

The script requires an explicit project ID, refuses to grant responder access to an unverified or disabled account or an account with a citizen profile, preserves other custom claims, and requires a second explicit project confirmation for the configured production project ID. Do not run it against production unless that operation has been separately approved. Deploy Firestore and RTDB rules only through an approved deployment process; this implementation does not deploy rules or change Firebase Console settings.

The portal provides summary counts, a live operations map, a citizen directory, safety broadcasts, and response reports. Map annotations published by responders are visible to signed-in citizens. “Route / line” is a visual line annotation and must not be treated as verified or safest routing advice. Citizen location is only available when each citizen has explicitly enabled location sharing. The Firebase rules and assessment API require both the responder custom claim and verified email.

## Google sign-in (paused)

Google login and Google registration are currently removed from the app while development continues in Expo Go. Email/password is the only registration and login method shown. The Google OAuth values in `.env` are unused by the current screens.

## Firebase Hosting

The Expo web build is configured as a single-page app and Firebase Hosting targets the existing `sentinel-a33d7` site. After signing in to Firebase CLI, deploy with:

```sh
npm run deploy:web
```

This exports the web build to `dist` and deploys only Hosting. Firestore and Realtime Database rules are deployed separately as described above.
Firebase Hosting security headers are configured in `firebase.json`; redeploy Hosting after changing those settings.

## Citizen broadcast alerts

Broadcast listening and push registration use a separate Firebase session, so they do not replace the user's normal account session. Foreground alerts can be read while signed in or signed out. On native apps, signed-in users register tokens under their own account; signed-out users need **Authentication → Sign-in method → Anonymous** enabled to register a token. Each authenticated session can write only its own Expo device token; clients cannot publish broadcasts or read another device's token. If Anonymous is disabled, signed-out foreground alerts still work, but new signed-out devices cannot register for background push.

While the app is open and connected, signed-in and signed-out users can receive an in-app alert. On iOS and Android, the app also registers an Expo push token after notification permission is granted; the deployed `notifyCitizensOfBroadcast` Cloud Function sends alerts to registered device tokens when the app is backgrounded or closed. Web does not support this Expo push-token flow, so web alerts require the app to remain open and connected. Android uses the configured `sentinel-alerts` high-importance channel and the bundled `assets/sounds/amber_alert.mp3`. On iOS, custom notification sounds must use a supported native audio format; this supplied MP3 may fall back to the system sound until converted to WAV, CAF, or AIFF.

To activate remote alerts:

1. Enable the Anonymous sign-in provider in Firebase Authentication for signed-out recipients.
2. Create/link this app to an EAS project and set `EXPO_PUBLIC_EAS_PROJECT_ID` in `.env` (or configure `extra.eas.projectId` in app config).
3. Deploy the Realtime Database rules and broadcast Cloud Function using a Firebase project with Cloud Functions billing enabled:

   ```sh
   npx firebase-tools deploy --only database,functions --project sentinel-a33d7
   ```

4. Configure push credentials for the EAS project, then build and install a development or production build. Remote push notifications do not work in Expo Go on Android; native config changes also require a new build.

Broadcasts now have one responder composer. Select **Also open the evacuation map** to include route guidance in that same alert; the separate route-trigger screen and evacuation warning composer redirect to the unified broadcast page. Clearing the active warning publishes an **All clear** notice to `/latestBroadcast` and responder history, so the latest public notice remains visible to signed-in and signed-out users until a newer notice replaces it. The `/notifications` page is public; responder history stays private. A push alert cannot be guaranteed to every person: the app must have been installed and opened at least once, notifications must be allowed for background delivery, and the service/network must be available. Foreground alerts require an open, connected app. Two web tabs in one browser profile share the normal app sign-in.
