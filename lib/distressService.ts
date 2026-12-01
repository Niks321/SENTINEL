import { getFunctions, httpsCallable } from 'firebase/functions';
import { push, ref, serverTimestamp, set } from 'firebase/database';
import type { User } from 'firebase/auth';
import { app, realtimeDb } from './firebase';

export const DISTRESS_MIN_RADIUS_METERS = 10;

type DistressRequest = {
  requestId: string;
  latitude: number;
  longitude: number;
  accuracy: number;
  needType?: string;
  details?: string;
};
type DistressResponse = { signalId: string; accuracyMeters: number; accuracyKnown: boolean; radiusMeters: number; statusSynced: boolean };

export async function sendDistressSignal(user: User, point: {
  latitude: number;
  longitude: number;
  accuracy: number;
  needType?: string;
  details?: string;
}) {
  if (!realtimeDb) {
    throw new Error('SENTINEL could not connect to its emergency server. Call 911 if you need immediate help.');
  }
  if (!app) throw new Error('Firebase is not configured. Call 911 if you need immediate help.');
  const requestRef = push(ref(realtimeDb, 'distressSignals'));
  if (!requestRef.key) throw new Error('Could not create a distress signal. Please call 911 if you need immediate help.');
  const normalizedAccuracy = Number.isFinite(point.accuracy) && point.accuracy >= 0 ? Math.min(point.accuracy, 100000) : -1;
  const accuracyKnown = normalizedAccuracy >= 0;
  const radiusMeters = accuracyKnown ? Math.max(DISTRESS_MIN_RADIUS_METERS, normalizedAccuracy) : DISTRESS_MIN_RADIUS_METERS;
  const needType = (point.needType || 'General emergency').slice(0, 60);
  const details = point.details?.trim() ? point.details.trim().slice(0, 500) : undefined;

  const createSignal = httpsCallable<DistressRequest, DistressResponse>(getFunctions(app, 'asia-southeast1'), 'createDistressSignal');
  try {
    const response = await createSignal({
      requestId: requestRef.key,
      latitude: point.latitude,
      longitude: point.longitude,
      accuracy: normalizedAccuracy,
      needType,
      ...(details ? { details } : {}),
    });
    if (response.data.signalId !== requestRef.key) {
      throw new Error('The server returned an invalid distress confirmation. Call 911 if you need immediate help.');
    }
    return response.data;
  } catch (error) {
    const code = (error as { code?: string })?.code ?? '';
    if (!code.includes('not-found') && !code.includes('unavailable') && !code.includes('internal')) {
      throw new Error(error instanceof Error ? error.message : 'Could not reach the emergency server.');
    }
  }

  // Fallback: write directly to Realtime Database when Cloud Functions are not deployed.
  await set(requestRef, {
    signalId: requestRef.key,
    userId: user.uid,
    name: (user.displayName || '').slice(0, 120),
    email: (user.email || '').slice(0, 254),
    latitude: point.latitude,
    longitude: point.longitude,
    accuracyMeters: normalizedAccuracy,
    accuracyKnown,
    radiusMeters,
    needType,
    ...(details ? { details } : {}),
    status: 'unassigned',
    createdAt: serverTimestamp(),
  });

  let statusSynced = false;
  try {
    await set(ref(realtimeDb, `citizenDistress/${user.uid}`), {
      signalId: requestRef.key,
      status: 'unassigned',
      message: 'Your distress signal was sent. A response team has not acknowledged it yet.',
      updatedAt: serverTimestamp(),
    });
    statusSynced = true;
  } catch {
    statusSynced = false;
  }

  return {
    signalId: requestRef.key,
    accuracyMeters: normalizedAccuracy,
    accuracyKnown,
    radiusMeters,
    statusSynced,
  };
}
