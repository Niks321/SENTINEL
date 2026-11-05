import { getAnalytics, isSupported, type Analytics } from 'firebase/analytics';
import { app, isAnalyticsConfigured } from './firebase';

const firebaseApp = app;

export const analytics: Promise<Analytics | null> = firebaseApp && isAnalyticsConfigured
  ? isSupported().then(supported => supported ? getAnalytics(firebaseApp) : null).catch(() => null)
  : Promise.resolve(null);
