import { push, ref, serverTimestamp, set } from 'firebase/database';
import type { User } from 'firebase/auth';
import { realtimeDb } from './firebase';

export const DISTRESS_MIN_RADIUS_METERS = 10;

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
  const accuracyKnown = Number.isFinite(point.accuracy) && point.accuracy >= 0;
  const accuracyMeters = accuracyKnown ? point.accuracy : -1;
  const radiusMeters = accuracyKnown ? Math.max(DISTRESS_MIN_RADIUS_METERS, accuracyMeters) : DISTRESS_MIN_RADIUS_METERS;
  const signalRef = push(ref(realtimeDb, 'distressSignals'));
  if (!signalRef.key) throw new Error('Could not create a distress signal. Please call 911 if you need immediate help.');

  const signal = {
    signalId: signalRef.key,
    userId: user.uid,
    name: user.displayName ?? '',
    email: user.email ?? '',
    latitude: point.latitude,
    longitude: point.longitude,
    accuracyMeters,
    accuracyKnown,
    radiusMeters,
    needType: (point.needType || 'General emergency').slice(0, 60),
    ...(point.details?.trim() ? { details: point.details.trim().slice(0, 500) } : {}),
    status: 'unassigned',
    createdAt: serverTimestamp(),
  };
  // Write the signal first. The citizenDistress rule verifies ownership by
  // reading the already stored distressSignals record, so a root-level
  // multi-path update cannot satisfy that check against the old database state.
  await set(signalRef, signal);
  let statusSynced = true;
  try {
    await set(ref(realtimeDb, `citizenDistress/${user.uid}`), {
      signalId: signalRef.key,
      status: 'unassigned',
      message: 'Your distress signal was sent. A response team has not acknowledged it yet.',
      updatedAt: serverTimestamp(),
    });
  } catch {
    // The main distress record is already saved and visible to responders.
    // Avoid telling the citizen to resend and create a duplicate signal.
    statusSynced = false;
  }
  return { signalId: signalRef.key, accuracyMeters, accuracyKnown, radiusMeters, statusSynced };
}
