#!/usr/bin/env node

const { applicationDefault, initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore } = require('firebase-admin/firestore');

const PRODUCTION_PROJECT_ID = 'sentinel-a33d7';

function parseArgs(args) {
  let projectId;
  let productionConfirmation;
  const positional = [];
  for (let index = 0; index < args.length; index += 1) {
    if (args[index] === '--project') projectId = args[++index];
    else if (args[index] === '--confirm-production') productionConfirmation = args[++index];
    else positional.push(args[index]);
  }
  if (!projectId || positional.length !== 2 || !['grant', 'revoke'].includes(positional[0])) {
    throw new Error('Usage: manage-responder.js --project <project-id> [--confirm-production <project-id>] <grant|revoke> <uid>');
  }
  if (projectId === PRODUCTION_PROJECT_ID && productionConfirmation !== projectId) {
    throw new Error(`Refusing production role changes. To proceed after separate approval, pass --confirm-production ${projectId}.`);
  }
  if (projectId !== PRODUCTION_PROJECT_ID && productionConfirmation) {
    throw new Error('--confirm-production is only valid for the configured production project.');
  }
  return { projectId, action: positional[0], uid: positional[1] };
}

async function main() {
  const { projectId, action, uid } = parseArgs(process.argv.slice(2));
  if (!uid || uid.startsWith('-')) throw new Error('A valid Firebase Authentication UID is required.');

  const app = initializeApp({ credential: applicationDefault(), projectId }, `sentinel-role-manager-${projectId}`);
  const auth = getAuth(app);
  const firestore = getFirestore(app);
  const user = await auth.getUser(uid);
  if (action === 'grant') {
    const citizenProfile = await firestore.collection('users').doc(uid).get();
    if (citizenProfile.exists && citizenProfile.data()?.role === 'citizen') {
      throw new Error('Responder claim not granted: citizen profiles cannot be promoted. Create a separate responder account through the administrator account process, then grant that new UID responder access.');
    }
  }
  if (action === 'grant' && !user.emailVerified) {
    throw new Error('Responder claim not granted: this account email is not verified.');
  }
  if (action === 'grant' && user.disabled) {
    throw new Error('Responder claim not granted: this account is disabled.');
  }

  const customClaims = { ...(user.customClaims || {}) };
  if (action === 'grant') customClaims.responder = true;
  else delete customClaims.responder;
  await auth.setCustomUserClaims(uid, customClaims);
  if (action === 'revoke') await auth.revokeRefreshTokens(uid);
  console.log(`Responder role ${action === 'grant' ? 'granted to' : 'revoked from'} UID ${uid} in project ${projectId}.`);
  console.log('The user must refresh the Firebase ID token or sign in again for the updated claims to appear.');
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
