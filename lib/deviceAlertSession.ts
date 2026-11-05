import AsyncStorage from '@react-native-async-storage/async-storage';
import { FirebaseError, getApps, initializeApp } from 'firebase/app';
import { getAuth, getReactNativePersistence, initializeAuth } from 'firebase/auth';
import { getDatabase } from 'firebase/database';
import { Platform } from 'react-native';
import { app } from './firebase';

const DEVICE_ALERT_APP_NAME = 'sentinel-device-alerts';
const deviceApp = app
  ? getApps().find(item => item.name === DEVICE_ALERT_APP_NAME) ?? initializeApp(app.options, DEVICE_ALERT_APP_NAME)
  : null;

function createDeviceAlertAuth() {
  if (!deviceApp) return null;
  if (Platform.OS === 'web') return getAuth(deviceApp);

  try {
    return initializeAuth(deviceApp, { persistence: getReactNativePersistence(AsyncStorage) });
  } catch (error) {
    if (error instanceof FirebaseError && error.code === 'auth/already-initialized') return getAuth(deviceApp);
    throw error;
  }
}

export const deviceAlertAuth = createDeviceAlertAuth();
export const deviceAlertDatabase = deviceApp?.options.databaseURL
  ? getDatabase(deviceApp, deviceApp.options.databaseURL)
  : null;
