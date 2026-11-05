import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import * as Location from 'expo-location';

type LocationState = 'loading' | 'active' | 'denied' | 'error';
type DeviceLocationSnapshot = {
  location: Location.LocationObject | null;
  placeName: string;
  municipalityName: string;
  state: LocationState;
  errorMessage: string | null;
};

const initialSnapshot: DeviceLocationSnapshot = {
  location: null,
  placeName: '',
  municipalityName: '',
  state: 'loading',
  errorMessage: null,
};

let snapshot = initialSnapshot;
let generation = 0;
let startPromise: Promise<void> | null = null;
let lastGeocodedKey = '';
let subscription: Location.LocationSubscription | null = null;
const listeners = new Set<() => void>();

function publish(update: Partial<DeviceLocationSnapshot>) {
  const next = { ...snapshot, ...update };
  if ((Object.keys(update) as (keyof DeviceLocationSnapshot)[]).every(key => Object.is(snapshot[key], next[key]))) return;
  snapshot = next;
  listeners.forEach(listener => listener());
}

function updateLocation(location: Location.LocationObject, requestGeneration: number) {
  if (requestGeneration !== generation) return;
  publish({ location, state: 'active', errorMessage: null });

  // Expo Location reverse geocoding is native-only; calling it on web emits the
  // removed Geocoding API warning. Coordinates and weather remain available there.
  if (Platform.OS === 'web') return;

  const key = `${location.coords.latitude.toFixed(2)},${location.coords.longitude.toFixed(2)}`;
  if (lastGeocodedKey === key) return;
  lastGeocodedKey = key;
  Location.reverseGeocodeAsync({ latitude: location.coords.latitude, longitude: location.coords.longitude })
    .then(addresses => {
      if (requestGeneration !== generation || lastGeocodedKey !== key || !addresses[0]) return;
      const address = addresses[0];
      const municipalityName = address.city || address.subregion || address.district || '';
      publish({ municipalityName, placeName: [municipalityName, address.region].filter(Boolean).join(', ') });
    })
    .catch(() => undefined);
}

async function acquireLocation(requestGeneration: number) {
  publish({ state: 'loading', errorMessage: null });
  try {
    const permission = await Location.requestForegroundPermissionsAsync();
    if (requestGeneration !== generation) return;
    if (permission.status !== 'granted') {
      publish({ state: 'denied' });
      return;
    }

    const lastKnown = await Location.getLastKnownPositionAsync({ maxAge: 60_000 });
    if (requestGeneration !== generation) return;
    if (lastKnown) updateLocation(lastKnown, requestGeneration);

    const current = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    if (requestGeneration !== generation) return;
    updateLocation(current, requestGeneration);

    const watch = await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.Balanced, timeInterval: 5000, distanceInterval: 20 },
      value => updateLocation(value, requestGeneration),
    );
    if (requestGeneration !== generation || listeners.size === 0) watch.remove();
    else subscription = watch;
  } catch (error) {
    if (requestGeneration !== generation) return;
    publish({ state: 'error', errorMessage: error instanceof Error ? error.message : 'Could not read your device location.' });
  }
}

function startLocation() {
  if (subscription) return Promise.resolve();
  if (startPromise) return startPromise;
  const requestGeneration = ++generation;
  const promise = acquireLocation(requestGeneration);
  startPromise = promise;
  void promise.finally(() => { if (startPromise === promise) startPromise = null; });
  return promise;
}

function stopLocation() {
  generation += 1;
  subscription?.remove();
  subscription = null;
  startPromise = null;
  lastGeocodedKey = '';
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) void startLocation();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) stopLocation();
  };
}

function getSnapshot() {
  return snapshot;
}

export function useDeviceLocation() {
  const value = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return { ...value, retry: startLocation };
}
