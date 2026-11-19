import { getFunctions, httpsCallable } from 'firebase/functions';
import { push, ref } from 'firebase/database';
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
  const createSignal = httpsCallable<DistressRequest, DistressResponse>(getFunctions(app, 'asia-southeast1'), 'createDistressSignal');
  const response = await createSignal({
    requestId: requestRef.key,
    latitude: point.latitude,
    longitude: point.longitude,
    accuracy: point.accuracy,
    needType: (point.needType || 'General emergency').slice(0, 60),
    ...(point.details?.trim() ? { details: point.details.trim().slice(0, 500) } : {}),
  });
  if (response.data.signalId !== requestRef.key) throw new Error('The server returned an invalid distress confirmation. Call 911 if you need immediate help.');
  void user;
  return response.data;
}
