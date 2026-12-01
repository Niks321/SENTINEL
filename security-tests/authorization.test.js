const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} = require('@firebase/rules-unit-testing');
const {
  addDoc,
  collection,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
} = require('firebase/firestore');
const { get, ref, set } = require('firebase/database');

const projectId = 'demo-sentinel-authz-test';
let testEnv;

async function seedData() {
  await testEnv.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), 'users', 'citizen-target'), {
      fullName: 'Target Citizen', email: 'target@example.test', role: 'citizen',
    });
    await set(ref(context.database(), 'distressSignals/seed'), {
      signalId: 'seed', userId: 'citizen-target', name: 'Target Citizen',
      email: 'target@example.test', latitude: 8, longitude: 123,
      accuracyMeters: 10, accuracyKnown: true, radiusMeters: 10,
      status: 'unassigned', createdAt: 1,
    });
    await set(ref(context.database(), 'liveLocations/citizen-target'), {
      latitude: 8, longitude: 123, updatedAt: 1,
    });
  });
}

async function run() {
  testEnv = await initializeTestEnvironment({
    projectId,
    firestore: { rules: fs.readFileSync(path.resolve('..', 'firestore.rules'), 'utf8') },
    database: { rules: fs.readFileSync(path.resolve('..', 'database.rules.json'), 'utf8') },
  });

  await seedData();
  const citizen = testEnv.authenticatedContext('citizen', {
    email: 'admin@example.com', email_verified: true,
  });
  const unverified = testEnv.authenticatedContext('unverified-responder', {
    email: 'responder@example.test', email_verified: false, responder: true,
  });
  const responder = testEnv.authenticatedContext('responder', {
    email: 'responder@example.test', email_verified: true, responder: true,
  });
  const unauthorized = testEnv.authenticatedContext('unauthorized', {
    email: 'ordinary@example.test', email_verified: true,
  });
  const anonymous = testEnv.unauthenticatedContext();

  await assertSucceeds(getDoc(doc(citizen.firestore(), 'users', 'citizen-target')));
  await assertFails(getDoc(doc(citizen.firestore(), 'users', 'another-citizen')));
  await assertFails(get( ref(citizen.database(), 'distressSignals')));
  await assertFails(get(ref(anonymous.database(), 'distressSignals')));

  await assertSucceeds(getDoc(doc(responder.firestore(), 'users', 'citizen-target')));
  await assertSucceeds(get(ref(responder.database(), 'distressSignals')));
  await assertSucceeds(get(ref(responder.database(), 'liveLocations/citizen-target')));
  await assertSucceeds(addDoc(collection(responder.firestore(), 'communications', 'citizen-target', 'messages'), {
    senderUid: 'responder', senderRole: 'responder', text: 'Responder test message',
    createdAt: serverTimestamp(),
  }));
  await assertSucceeds(set(ref(responder.database(), 'mapFeatures/test-feature'), {
    type: 'danger', name: 'Test hazard', latitude: 8, longitude: 123,
    updatedAt: 1, createdBy: 'responder',
  }));
  await assertSucceeds(set(ref(responder.database(), 'privateMapFeatures/test-vulnerable'), {
    type: 'vulnerable', name: 'Senior citizen marker', latitude: 8, longitude: 123,
    updatedAt: 1, createdBy: 'responder',
  }));
  await assertSucceeds(get(ref(responder.database(), 'privateMapFeatures')));
  await assertFails(set(ref(responder.database(), 'mapFeatures/bad-vulnerable'), {
    type: 'vulnerable', name: 'Leaked vulnerable marker', latitude: 8, longitude: 123,
    updatedAt: 1, createdBy: 'responder',
  }));

  for (const context of [citizen, unverified, unauthorized, anonymous]) {
    await assertFails(getDoc(doc(context.firestore(), 'users', 'another-citizen')));
    await assertFails(get(ref(context.database(), 'distressSignals')));
    await assertFails(get(ref(context.database(), 'privateMapFeatures')));
    await assertFails(set(ref(context.database(), 'mapFeatures/unauthorized-feature'), {
      type: 'danger', name: 'Unauthorized hazard', latitude: 8, longitude: 123,
      updatedAt: 1, createdBy: 'unauthorized-test-user',
    }));
  }

  await testEnv.cleanup();
  console.log('PASS: citizens retain own-profile access and cannot access responder data.');
  console.log('PASS: unverified accounts, including one carrying a responder claim, are denied responder access.');
  console.log('PASS: verified responder custom claims authorize the expected Firestore and RTDB operations.');
  console.log('PASS: the former administrator email alone does not grant responder access.');
}

run().catch(async error => {
  console.error(error);
  if (testEnv) await testEnv.cleanup();
  process.exitCode = 1;
});
