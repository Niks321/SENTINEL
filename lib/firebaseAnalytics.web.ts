import { getAnalytics, isSupported, type Analytics } from 'firebase/analytics';
import { app, isAnalyticsConfigured } from './firebase';

const firebaseApp = app;

function browserIsOnline() {
  return typeof navigator === 'undefined' || navigator.onLine;
}

async function initializeAnalytics(): Promise<Analytics | null> {
  if (!firebaseApp || !isAnalyticsConfigured || !browserIsOnline()) return null;
  try {
    if (!(await isSupported()) || !browserIsOnline()) return null;
    return getAnalytics(firebaseApp);
  } catch {
    // Analytics is optional. In particular, do not initialize Firebase
    // Installations while the browser has no network connection.
    return null;
  }
}

export const analytics: Promise<Analytics | null> = initializeAnalytics();

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => { void initializeAnalytics(); }, { once: true });
}
