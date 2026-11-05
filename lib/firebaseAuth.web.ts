import { getAuth, initializeAuth, setPersistence, type Persistence } from 'firebase/auth';
import { app } from './firebase';

// The web persistence export is omitted from this project's React Native TS path mapping.
const browserSessionPersistence = (require('firebase/auth') as { browserSessionPersistence: Persistence }).browserSessionPersistence;

function createWebAuth() {
  if (!app) return null;
  try {
    return initializeAuth(app, { persistence: browserSessionPersistence });
  } catch {
    return getAuth(app);
  }
}

export const auth = createWebAuth();

/** Keep web sign-in scoped to the current tab; closing it clears the session. */
export async function ensureAuthPersistence() {
  if (auth) await setPersistence(auth, browserSessionPersistence);
}
