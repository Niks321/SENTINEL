# Firebase authorization emulator tests

This isolated test package runs against a demo-only Firebase project ID and the local Firestore and Realtime Database emulators. It does not connect to the configured production project or change deployed rules/data.

```powershell
cd security-tests
npm install
npm test
```

The test contexts represent a citizen, an unverified account carrying a responder claim, a verified responder, an ordinary user whose email matches the former administrator email, and an unauthenticated user. Claims are supplied as mock ID-token claims by `@firebase/rules-unit-testing`, which exercises the same `auth.token` fields the emulators enforce in rules. FastAPI authorization cases are covered separately by `python -m unittest backend.tests.test_authz` from the repository root.
