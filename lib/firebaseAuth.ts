import { getAuth, inMemoryPersistence, initializeAuth, setPersistence } from 'firebase/auth';
import { app } from './firebase';

function createNativeAuth() {
  if (!app) return null;
  try {
    return initializeAuth(app, { persistence: inMemoryPersistence });
  } catch {
    return getAuth(app);
  }
}

export const auth = createNativeAuth();

/** Keep credentials only in memory so a killed/restarted app requires sign-in again. */
export async function ensureAuthPersistence() {
  if (auth) await setPersistence(auth, inMemoryPersistence);
}
