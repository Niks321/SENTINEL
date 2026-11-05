import { onDisconnect, ref, remove, set, serverTimestamp, type DatabaseReference } from 'firebase/database';
import { realtimeDb } from './firebase';

function locationRef(uid: string): DatabaseReference {
  if (!realtimeDb) {
    throw new Error('Realtime Database is not configured. Add EXPO_PUBLIC_FIREBASE_DATABASE_URL to .env.');
  }
  return ref(realtimeDb, `liveLocations/${uid}`);
}

export async function endLiveLocation(uid: string) {
  const target = locationRef(uid);
  await onDisconnect(target).cancel();
  await remove(target);
}

export async function publishLiveLocation(uid: string, point: { latitude: number; longitude: number; accuracy: number | null }) {
  const target = locationRef(uid);
  await onDisconnect(target).remove();
  await set(target, {
    latitude: point.latitude,
    longitude: point.longitude,
    ...(point.accuracy != null ? { accuracy: point.accuracy } : {}),
    updatedAt: serverTimestamp(),
  });
}
