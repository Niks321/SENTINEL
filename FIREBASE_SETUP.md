# Connect SENTINEL to Firebase

1. In [Firebase Console](https://console.firebase.google.com/), select the SENTINEL project and add a **Web app**. Copy its Firebase configuration values.
2. In **Authentication → Sign-in method**, enable **Email/Password**. Enable Google too if you want Google sign-in.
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

Set `EXPO_PUBLIC_MAPTILER_API_KEY` in `.env` to load MapTiler street tiles. The key is used in the client app to render the map, so restrict it in MapTiler where supported and monitor its usage. Weather forecasts currently come from Open-Meteo; RainViewer supplies observed radar tiles. The evacuation planner currently produces straight-line previews around responder-drawn danger polygons. It does not calculate roads, flooding, closures, travel time, shelter capacity, or official evacuation instructions. Do not treat those previews as safe road directions; use verified local instructions. A road-routing service and validated evacuation-center data are needed before road guidance can be offered.

After changing `database.rules.json`, deploy the Realtime Database rules so new map feature types, including vulnerable-person markers, can be saved:

```sh
npx firebase-tools deploy --only database --project sentinel-a33d7
```

## Registration and duplicate protection

Email/password registration creates a Firebase Authentication account and saves the submitted profile in `users/{uid}` in Cloud Firestore. The profile and private identity claim are committed together. After a successful save, the app signs out and returns to Login so the person signs in explicitly. Passwords stay in Firebase Authentication and are never written to Firestore.

Firebase Authentication rejects an email already used by another account. The app also creates a private SHA-256 identity claim from the normalized first name, middle name, last name, and name extension. The address is excluded, so people may share an address. This prevents two new registrations with the same name details without exposing a readable name index.

Deploy the Firestore rules after changes so profile writes and private identity claims work. If registration fails with `permission-denied`, confirm that Cloud Firestore exists and these rules have been deployed. A duplicate-name message can also mean an older registration attempt left a private identity claim without a profile; claims are intentionally unreadable from the app, so inspect and remove an orphan through Firebase Console or a trusted Admin SDK process only after confirming that no matching account exists.

```sh
npx firebase-tools deploy --only firestore:rules --project sentinel-a33d7
```

Email verification is not required. Firestore connection errors such as `Could not reach Cloud Firestore backend` indicate a phone network, firewall, or Firestore availability problem; confirm the phone has internet access and that the project has a Firestore database before retrying. The app enables long polling to work around networks that interfere with Firestore's default WebChannel transport.

## Realtime Database and live location

The app connects to Realtime Database through `EXPO_PUBLIC_FIREBASE_DATABASE_URL`. It uses the database for foreground location sharing, citizen safety status, responder-published map features, distress reports, and response reports. Profiles and direct message threads (`communications/{citizenUid}/messages/{messageId}`) use Cloud Firestore. Distress signals are visible only to signed-in responders. Citizen location sharing is opt-in and only shares while SENTINEL is open; responders can see a location only while it is being shared. This is not an automatic dispatch service. Citizens should call emergency services for immediate assistance.

Deploy the included rules after signing in to Firebase CLI:

```sh
npx firebase-tools deploy --only database --project sentinel-a33d7
```

Then restart Expo with `npx expo start --clear`. If the database has existing rules, review the proposed rules before deployment because this replaces the current rule set.

## Responder portal

The shared sign-in screen uses the signed-in Firebase Authentication email to choose a room: the configured responder email opens the responder workspace and every other email opens the citizen app. Every account created through the registration form is saved with `role: "citizen"` in its Firestore profile. The configured responder email is reserved and cannot be used to create a citizen account. No Cloud Function or custom claim is used for this role split. The responder workspace uses a desktop sidebar in a wide web browser and retains tab navigation on mobile.

```sh
npx firebase-tools deploy --only firestore:rules,database --project sentinel-a33d7
```

The role email must match in `.env` (`EXPO_PUBLIC_INITIAL_RESPONDER_ADMIN_EMAILS`) and in both `firestore.rules` and `database.rules.json`. The example is `admin@example.com`. If you change it, update all three places, deploy the rules above, then restart Expo with `npx expo start --clear`. Other responder emails must be added to the same allowlists manually; the app does not grant roles to accounts dynamically.

The portal provides summary counts, a live operations map, a citizen directory, two-way text messaging, and response reports. Map annotations published by responders are visible to signed-in citizens. “Route / line” is a visual line annotation and must not be treated as verified or safest routing advice. Citizen location is only available when each citizen has explicitly enabled location sharing. The Firebase security rules restrict responder data access to the configured email; keep the admin account credentials private.

## Google sign-in (paused)

Google login and Google registration are currently removed from the app while development continues in Expo Go. Email/password is the only registration and login method shown. The Google OAuth values in `.env` are unused by the current screens.

## Firebase Hosting

The Expo web build is configured as a single-page app and Firebase Hosting targets the existing `sentinel-a33d7` site. After signing in to Firebase CLI, deploy with:

```sh
npm run deploy:web
```

## Citizen push alerts

Citizen devices register an Expo push token after notification permission is granted. New responder broadcasts are sent to all registered citizen devices; a responder's direct message is sent to that citizen. Android uses the configured `sentinel-alerts` high-importance channel and the bundled `assets/sounds/amber_alert.mp3`. On iOS, custom notification sounds must use a supported native audio format; this supplied MP3 may fall back to the system sound until converted to WAV, CAF, or AIFF.

To activate remote alerts:

1. Create/link this app to an EAS project and set `EXPO_PUBLIC_EAS_PROJECT_ID` in `.env` (or configure `extra.eas.projectId` in app config). No EAS project ID is currently configured in this checkout.
2. Deploy Realtime Database rules and Cloud Functions using a Firebase project with Cloud Functions billing enabled. The direct-message push trigger is a Firestore document trigger on `communications/{citizenUid}/messages/{messageId}`:

   ```sh
   npx firebase-tools deploy --only database,functions --project sentinel-a33d7
   ```

3. Configure push credentials for the EAS project, then build and install a development or production build. Remote push notifications do not work in Expo Go on Android; native config changes also require a new build.

Foreground notifications display as system banners when allowed by the device. Background and closed-app alerts depend on the deployed function, network access, OS notification permissions, and the device's notification settings. A user can disable alerts or sound in OS settings.

This exports the web build to `dist` and deploys only Hosting. Firestore and Realtime Database rules are deployed separately as described above.
