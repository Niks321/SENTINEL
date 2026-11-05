import { getApp, getApps, initializeApp } from 'firebase/app';
import { getDatabase } from 'firebase/database';
import { getFirestore, initializeFirestore } from 'firebase/firestore';
import { Platform } from 'react-native';

const config = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
  measurementId: process.env.EXPO_PUBLIC_FIREBASE_MEASUREMENT_ID,
  databaseURL: process.env.EXPO_PUBLIC_FIREBASE_DATABASE_URL,
};

export const isFirebaseConfigured = Boolean(config.apiKey && config.authDomain && config.projectId && config.appId);
export const isRealtimeDatabaseConfigured = Boolean(isFirebaseConfigured && config.databaseURL);
export const isAnalyticsConfigured = Boolean(config.measurementId);
export const app = isFirebaseConfigured ? (getApps().length ? getApp() : initializeApp(config)) : null;
function createFirestore() {
  if (!app) return null;
  try {
    return initializeFirestore(app, Platform.OS === 'web'
      ? { experimentalAutoDetectLongPolling: true }
      : { experimentalForceLongPolling: true });
  } catch {
    // Fast Refresh can re-evaluate this module after the app has initialized Firestore.
    return getFirestore(app);
  }
}
export const db = createFirestore();
export const realtimeDb = app && config.databaseURL ? getDatabase(app, config.databaseURL) : null;
