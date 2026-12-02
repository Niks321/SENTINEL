git config --global user.email# Connect SENTINEL to Firebase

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

Email verification is not required. Firestore connection errors such as `Could not reach Cloud Firestore backend` indicate a phone network, firewall, or Firestore availability problem; confirm the phone has internet access and that the project has a Firestore database before retrying. The app enables long polling to work around networks that interfere with Firestore's default WebChannel transport.

## Realtime Database and live location

The app connects to Realtime Database through `EXPO_PUBLIC_FIREBASE_DATABASE_URL`. It uses the database for foreground location sharing, citizen safety status, responder-published map features, broadcasts, distress reports, and response reports. Profiles use Cloud Firestore. Distress signals are visible only to signed-in responders. Citizen location sharing is opt-in and only shares while SENTINEL is open; responders can see a location only while it is being shared. This is not an automatic dispatch service. Citizens should call emergency services for immediate assistance.

The broadcast rules must include the optional `routeTrigger` field or every composer submission will be rejected. After changing `database.rules.json`, deploy the included rules:

```sh
npx firebase-tools deploy --only database --project sentinel-a33d7
```

The checked-in rules allow public reads of `/broadcasts` for signed-out foreground alerts. If the app logs `permission_denied at /broadcasts`, the running app is reaching a database where these rules are not active. Confirm `EXPO_PUBLIC_FIREBASE_DATABASE_URL` points to the intended `sentinel-a33d7` database, deploy the rules to that project, and restart Expo with `npx expo start --clear`.

Broadcast publishing updates both `/broadcasts/{id}` and `/activeWarning`. Both writes require the signed-in email to match the responder allowlist in `database.rules.json`; a denial at `/` means at least one path was rejected. Align that email with `.env` (`EXPO_PUBLIC_INITIAL_RESPONDER_ADMIN_EMAILS`), `firestore.rules`, and `database.rules.json`, then deploy the applicable rules. Review the proposed database rules before deployment because this replaces the active rule set.

## Responder portal

The shared sign-in screen uses the signed-in Firebase Authentication email to choose a room: the configured responder email opens the responder workspace and every other email opens the citizen app. Every account created through the registration form is saved with `role: "citizen"` in its Firestore profile. The configured responder email is reserved and cannot be used to create a citizen account. No Cloud Function or custom claim is used for this role split. The responder workspace uses a desktop sidebar in a wide web browser and retains tab navigation on mobile.

The role email must match in `.env` (`EXPO_PUBLIC_INITIAL_RESPONDER_ADMIN_EMAILS`) and in both `firestore.rules` and `database.rules.json`. The example is `admin@example.com`. If you change it, update all three places, deploy the rules above, then restart Expo with `npx expo start --clear`. Other responder emails must be added to the same allowlists manually; the app does not grant roles to accounts dynamically.

The portal provides summary counts, a live operations map, a citizen directory, safety broadcasts, and response reports. Map annotations published by responders are visible to signed-in citizens. “Route / line” is a visual line annotation and must not be treated as verified or safest routing advice. Citizen location is only available when each citizen has explicitly enabled location sharing. The Firebase security rules restrict responder data access to the configured email; keep the admin account credentials private.

## Google sign-in (paused)

Google login and Google registration are currently removed from the app while development continues in Expo Go. Email/password is the only registration and login method shown. The Google OAuth values in `.env` are unused by the current screens.

## Firebase Hosting

The Expo web build is configured as a single-page app and Firebase Hosting targets the existing `sentinel-a33d7` site. After signing in to Firebase CLI, deploy with:

```sh
npm run deploy:web
```

This exports the web build to `dist` and deploys only Hosting. Firestore and Realtime Database rules are deployed separately as described above.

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

Broadcasts now have one responder composer. Select **Also open the evacuation map** to include route guidance in that same alert; the separate route-trigger screen and evacuation warning composer redirect to the unified broadcast page. A push alert cannot be guaranteed to every person: the app must have been installed and opened at least once, notifications must be allowed for background delivery, and the service/network must be available. Foreground alerts require an open, connected app. Two web tabs in one browser profile share the normal app sign-in.
