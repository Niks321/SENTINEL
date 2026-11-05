import { onValue, ref, serverTimestamp, set, update } from 'firebase/database';
import type { Unsubscribe } from 'firebase/database';
import { realtimeDb } from './firebase';

export type SafetyStatus = 'unknown' | 'safe' | 'needs_help' | 'evacuated' | 'staying_home';
export type CitizenSafetyRecord = { status: SafetyStatus; reason?: string; updatedAt?: number };

export function subscribeCitizenSafety(uid: string, callback: (value: CitizenSafetyRecord | null) => void): Unsubscribe {
  if (!realtimeDb) throw new Error('Realtime Database is not configured.');
  return onValue(ref(realtimeDb, `citizenSafety/${uid}`), snapshot => callback(snapshot.val() as CitizenSafetyRecord | null));
}

export async function updateCitizenSafety(uid: string, status: SafetyStatus, reason = '') {
  if (!realtimeDb) throw new Error('Realtime Database is not configured.');
  await set(ref(realtimeDb, `citizenSafety/${uid}`), { status, ...(status === 'staying_home' && reason.trim() ? { reason: reason.trim() } : {}), updatedAt: serverTimestamp(), updatedBy: uid, updatedByRole: 'citizen' });
}

export async function updateCitizenSafetyByResponder(uid: string, status: SafetyStatus, responderUid: string) {
  if (!realtimeDb) throw new Error('Realtime Database is not configured.');
  await update(ref(realtimeDb, `citizenSafety/${uid}`), {
    status,
    reason: null,
    updatedAt: serverTimestamp(),
    updatedBy: responderUid,
    updatedByRole: 'responder',
  });
}
