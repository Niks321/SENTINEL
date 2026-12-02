import type { User } from 'firebase/auth';
import { addDoc, collection, onSnapshot, orderBy, query, serverTimestamp, type Unsubscribe } from 'firebase/firestore';
import { get, limitToLast, onValue, orderByChild, push, query as databaseQuery, ref, remove, serverTimestamp as realtimeServerTimestamp, set, update } from 'firebase/database';
import { app, db, realtimeDb } from './firebase';

export type CitizenRecord = {
  uid: string;
  fullName: string;
  email: string;
  phone: string;
  address: string;
  municipality: string;
  barangay: string;
  supportNeeds: string[];
  role?: 'citizen';
};
export type CitizenStatus = { status: 'unknown' | 'safe' | 'needs_help' | 'evacuated' | 'staying_home'; reason?: string; updatedAt?: number; updatedBy?: string; updatedByRole?: 'citizen' | 'responder' };
export type LivePoint = { latitude: number; longitude: number; accuracy?: number; updatedAt?: number };
export type DistressStatus = 'unassigned' | 'assigned' | 'on_the_way' | 'acknowledged' | 'resolved';
export type DistressReport = { signalId: string; userId: string; name: string; email: string; latitude: number; longitude: number; accuracyMeters: number; accuracyKnown: boolean; radiusMeters: number; status: DistressStatus; needType?: string; details?: string; assignedTo?: string; assignedResponder?: string; createdAt: number };
export type WarningLevel = 'yellow' | 'orange' | 'red';
export type MapFeature = { id: string; type: 'danger' | 'evacuation' | 'police' | 'fire' | 'mdrrmo' | 'hospital' | 'vulnerable' | 'route'; name: string; latitude: number; longitude: number; radiusMeters?: number; description?: string; warningLevel?: WarningLevel | 'green'; destinationName?: string; destinationLatitude?: number; destinationLongitude?: number; coordinates?: { latitude: number; longitude: number }[]; updatedAt?: number; createdBy?: string };
export const CITIZEN_ALLOWED_MAP_TYPES = new Set<MapFeature['type']>(['evacuation', 'police', 'fire', 'mdrrmo', 'hospital', 'danger', 'route']);
export type ResponderReport = { id: string; title: string; category: string; description: string; status: 'open' | 'in_progress' | 'resolved'; latitude?: number; longitude?: number; createdAt: number; createdBy: string };
export const COMMUNICATION_AGENCIES = ['MDRRMO', 'PNP', 'BFP', 'RHU / Health', 'Other'] as const;
export type CommunicationAgency = typeof COMMUNICATION_AGENCIES[number];
export type ChatMessage = { id: string; senderUid: string; senderRole: 'citizen' | 'responder'; senderName?: string; senderAgency?: string; recipientAgency?: CommunicationAgency; text: string; createdAt: number; pending?: boolean };

export function messageAgency(message: Pick<ChatMessage, 'senderRole' | 'senderAgency' | 'recipientAgency'>): CommunicationAgency {
  // SENTINEL currently routes all direct conversations through the MDRRMO office.
  // Keep older agency-tagged messages visible in this single inbox as well.
  void message;
  return 'MDRRMO';
}
export type SafetyBroadcast = { id: string; title: string; message: string; category: string; disasterType?: string; warningLevel?: WarningLevel; routeTrigger?: boolean; createdAt: number; createdBy: string };
export const RESPONDER_FEED_LIMIT = 500;

export function isEvacuationRouteTrigger(item: Pick<SafetyBroadcast, 'category' | 'routeTrigger'>) {
  return item.routeTrigger === true || (item.category ?? '').trim().toLowerCase() === 'evacuation route';
}
export function isAllClearBroadcast(item: Pick<SafetyBroadcast, 'category'>) {
  return (item.category ?? '').trim().toLowerCase() === 'all clear';
}
export type ActiveWarning = { warningLevel: WarningLevel | 'none'; disasterType: string; title: string; message: string; updatedAt: number; updatedBy: string; broadcastId?: string };
export type PushDispatchResult = { configured: boolean; sent: number; failed: number; error?: string };
export type IotWaterSensor = {
  sensorId: string;
  location: string;
  distanceCm: number;
  warningLevel: WarningLevel | 'none';
  sustainedMs: number;
  sustainedConfirmed: boolean;
  autoBroadcastEnabled: boolean;
  autoBroadcasted: boolean;
  lastBroadcastId?: string | null;
  updatedAt: number;
};

function requireDb() {
  if (!db || !realtimeDb || !app) throw new Error('Firebase is not configured. Check the app .env values.');
  return { firestore: db, database: realtimeDb };
}

export function subscribeCitizens(onUpdate: (citizens: CitizenRecord[]) => void, onError: (error: Error) => void): Unsubscribe {
  const { firestore } = requireDb();
  // Do not order by createdAt: legacy citizen profiles may not have that field,
  // and Firestore excludes such documents from ordered queries.
  return onSnapshot(collection(firestore, 'users'), snapshot => onUpdate(snapshot.docs.map(item => ({ ...item.data(), uid: item.id } as CitizenRecord))), error => onError(error));
}

function subscribeNode<T>(path: string, onUpdate: (value: T) => void, onError: (error: Error) => void): Unsubscribe {
  const { database } = requireDb();
  return onValue(ref(database, path), snapshot => onUpdate((snapshot.val() ?? {}) as T), error => onError(error));
}

export const subscribeStatuses = (callback: (value: Record<string, CitizenStatus>) => void, onError: (error: Error) => void) => subscribeNode('citizenSafety', callback, onError);
export const subscribeLocations = (callback: (value: Record<string, LivePoint>) => void, onError: (error: Error) => void) => subscribeNode('liveLocations', callback, onError);
export const subscribeDistressSignals = (callback: (value: Record<string, DistressReport>) => void, onError: (error: Error) => void) => subscribeQuery('distressSignals', 'createdAt', callback, onError);
export const subscribeMapFeatures = (callback: (value: Record<string, Omit<MapFeature, 'id'>>) => void, onError: (error: Error) => void) => subscribeQuery('mapFeatures', 'updatedAt', callback, onError);
export const subscribePrivateMapFeatures = (callback: (value: Record<string, Omit<MapFeature, 'id'>>) => void, onError: (error: Error) => void) => subscribeQuery('privateMapFeatures', 'updatedAt', callback, onError);
export const subscribeResponseReports = (callback: (value: Record<string, Omit<ResponderReport, 'id'>>) => void, onError: (error: Error) => void) => subscribeQuery('responseReports', 'createdAt', callback, onError);

function subscribeQuery<T>(path: string, childKey: string, onUpdate: (value: T) => void, onError: (error: Error) => void): Unsubscribe {
  const { database } = requireDb();
  const bounded = databaseQuery(ref(database, path), orderByChild(childKey), limitToLast(RESPONDER_FEED_LIMIT));
  return onValue(bounded, snapshot => onUpdate((snapshot.val() ?? {}) as T), onError);
}

export async function saveMapFeature(user: User, feature: Omit<MapFeature, 'id' | 'updatedAt' | 'createdBy'>) {
  const { database } = requireDb();
  const collectionPath = feature.type === 'vulnerable' ? 'privateMapFeatures' : 'mapFeatures';
  const target = push(ref(database, collectionPath));
  if (!target.key) throw new Error('Could not create the map item.');
  try {
    await set(target, { ...feature, createdBy: user.uid, updatedAt: realtimeServerTimestamp() });
  } catch (error) {
    const code = (error as Error & { code?: string })?.code;
    const msg = error instanceof Error ? error.message : String(error);
    if (feature.type === 'vulnerable' && (code === 'PERMISSION_DENIED' || msg.toLowerCase().includes('permission_denied'))) {
      throw new Error('Cannot save private vulnerable marker until database.rules.json is deployed to Firebase (run: npx firebase-tools login && npx firebase-tools deploy --only database).');
    }
    throw error;
  }
}

export async function removeMapFeature(_user: User, id: string, type?: MapFeature['type']) {
  const { database } = requireDb();
  if (type === 'vulnerable') {
    const [privateResult, legacyResult] = await Promise.allSettled([
      remove(ref(database, `privateMapFeatures/${id}`)),
      remove(ref(database, `mapFeatures/${id}`)),
    ]);
    if (privateResult.status === 'rejected' && legacyResult.status === 'rejected') {
      throw legacyResult.reason;
    }
    return;
  }
  await remove(ref(database, `mapFeatures/${id}`));
}

export async function createResponseReport(user: User, report: Omit<ResponderReport, 'id' | 'createdAt' | 'createdBy'>) {
  const { database } = requireDb();
  const target = push(ref(database, 'responseReports'));
  if (!target.key) throw new Error('Could not create the report.');
  await set(target, { ...report, createdBy: user.uid, createdAt: realtimeServerTimestamp() });
}

export async function updateResponseReportStatus(id: string, status: ResponderReport['status']) {
  const { database } = requireDb();
  await update(ref(database, `responseReports/${id}`), { status, updatedAt: realtimeServerTimestamp() });
}

export async function updateDistressSignalStatus(signal: DistressReport, status: DistressStatus, responder: User) {
  const { database } = requireDb();
  void responder;
  const name = 'MDRRMO Response Team';
  const message = status === 'assigned' ? `${name} has been assigned to your distress signal.` : status === 'on_the_way' ? `${name} is on the way to help you. Please stay somewhere safe if possible.` : status === 'acknowledged' ? 'The response team has acknowledged your distress signal.' : status === 'resolved' ? 'The response team marked your distress request as resolved.' : 'Your distress signal is waiting for a responder.';
  await update(ref(database), {
    [`distressSignals/${signal.signalId}/status`]: status,
    [`distressSignals/${signal.signalId}/assignedTo`]: status === 'unassigned' || status === 'resolved' ? null : responder.uid,
    [`distressSignals/${signal.signalId}/assignedResponder`]: status === 'unassigned' || status === 'resolved' ? null : name,
    [`distressSignals/${signal.signalId}/updatedAt`]: realtimeServerTimestamp(),
    [`citizenDistress/${signal.userId}`]: { signalId: signal.signalId, status, message, updatedAt: realtimeServerTimestamp() },
  });
}

export function subscribeCitizenDistress(uid: string, onUpdate: (notice: { signalId: string; status: DistressStatus; message: string; updatedAt: number } | null) => void, onError: (error: Error) => void): Unsubscribe {
  return subscribeNode(`citizenDistress/${uid}`, value => onUpdate((value as { signalId: string; status: DistressStatus; message: string; updatedAt: number } | null) ?? null), onError);
}

type BroadcastSubscriber = { onUpdate: (items: SafetyBroadcast[]) => void; onError: (error: Error) => void };
const broadcastSubscribers = new Set<BroadcastSubscriber>();
let stopBroadcastFeed: Unsubscribe | null = null;

export function subscribeSafetyBroadcasts(onUpdate: BroadcastSubscriber['onUpdate'], onError: BroadcastSubscriber['onError']): Unsubscribe {
  const { database } = requireDb();
  const subscriber = { onUpdate, onError };
  broadcastSubscribers.add(subscriber);
  if (!stopBroadcastFeed) {
    stopBroadcastFeed = onValue(ref(database, 'broadcasts'), snapshot => {
      const value = (snapshot.val() ?? {}) as Record<string, Omit<SafetyBroadcast, 'id'>>;
      const items = Object.entries(value).map(([id, item]) => ({ ...item, id })).sort((a, b) => b.createdAt - a.createdAt);
      broadcastSubscribers.forEach(item => item.onUpdate(items));
    }, reason => broadcastSubscribers.forEach(item => item.onError(reason)));
  }
  return () => {
    broadcastSubscribers.delete(subscriber);
    if (broadcastSubscribers.size === 0 && stopBroadcastFeed) {
      stopBroadcastFeed();
      stopBroadcastFeed = null;
    }
  };
}

export function subscribeLatestBroadcast(onUpdate: (broadcast: SafetyBroadcast | null) => void, onError: (error: Error) => void): Unsubscribe {
  const { database } = requireDb();
  return onValue(ref(database, 'latestBroadcast'), snapshot => {
    const value = snapshot.val() as Omit<SafetyBroadcast, 'id'> & { id?: string } | null;
    onUpdate(value && typeof value.id === 'string' ? { ...value, id: value.id } : null);
  }, onError);
}

export function subscribeActiveWarning(onUpdate: (value: ActiveWarning | null) => void, onError: (error: Error) => void): Unsubscribe {
  return subscribeNode('activeWarning', value => {
    const warning = value as ActiveWarning | null;
    onUpdate(warning && (warning.warningLevel === 'none' || warning.warningLevel === 'yellow' || warning.warningLevel === 'orange' || warning.warningLevel === 'red') ? warning : null);
  }, onError);
}

export function subscribeIotSensors(onUpdate: (sensors: IotWaterSensor[]) => void, onError: (error: Error) => void): Unsubscribe {
  return subscribeNode<Record<string, IotWaterSensor>>('iotSensors', value => {
    const list = Object.values(value || {}).filter(item => item && typeof item.sensorId === 'string');
    list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    onUpdate(list);
  }, onError);
}

export function subscribeAutoBroadcastEnabled(onUpdate: (enabled: boolean) => void, onError: (error: Error) => void): Unsubscribe {
  const { database } = requireDb();
  return onValue(ref(database, 'iotConfig/autoBroadcastEnabled'), snapshot => {
    const val = snapshot.val();
    onUpdate(val === null ? true : Boolean(val));
  }, onError);
}

async function dispatchBroadcastPush(user: User, broadcastId: string): Promise<PushDispatchResult> {
  const endpoint = process.env.EXPO_PUBLIC_SENTINEL_PUSH_DISPATCH_URL?.trim();
  if (!endpoint) return { configured: false, sent: 0, failed: 0 };

  try {
    const authorization = await user.getIdToken();
    let cursor = 0;
    let sent = 0;
    let failed = 0;
    const failureReasons: Record<string, number> = {};
    for (let pageNumber = 0; pageNumber < 250; pageNumber++) {
      const result = await fetch(endpoint, {
        method: 'POST',
        headers: { Authorization: `Bearer ${authorization}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ broadcastId, cursor }),
      });
      const page = await result.json() as { sent?: number; failed?: number; nextCursor?: number | null; error?: string; failureReasons?: Record<string, number> };
      if (!result.ok) throw new Error(page.error || `Push service returned HTTP ${result.status}.`);
      sent += Number(page.sent || 0);
      failed += Number(page.failed || 0);
      for (const [reason, count] of Object.entries(page.failureReasons ?? {})) {
        failureReasons[reason] = (failureReasons[reason] ?? 0) + Number(count || 0);
      }
      if (page.nextCursor === null || page.nextCursor === undefined) {
        const error = Object.entries(failureReasons).map(([reason, count]) => `${reason} (${count})`).join(', ');
        return { configured: true, sent, failed, ...(error ? { error } : {}) };
      }
      if (!Number.isInteger(page.nextCursor) || page.nextCursor <= cursor) {
        throw new Error('Push service returned an invalid recipient cursor.');
      }
      cursor = page.nextCursor;
    }
    throw new Error('Push recipient list exceeded the dispatch limit.');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown push delivery error.';
    console.warn('Broadcast was published, but remote push dispatch failed.', message);
    return { configured: true, sent: 0, failed: 1, error: message };
  }
}

export async function setAutoBroadcastEnabled(enabled: boolean) {
  const { database } = requireDb();
  await set(ref(database, 'iotConfig/autoBroadcastEnabled'), enabled);
}

export async function sendSafetyBroadcast(user: User, item: Omit<SafetyBroadcast, 'id' | 'createdAt' | 'createdBy'> & { disasterType: string; warningLevel: WarningLevel }) {
  const { database } = requireDb();
  const target = push(ref(database, 'broadcasts'));
  if (!target.key) throw new Error('Could not create the safety alert.');
  await update(ref(database), {
    [`broadcasts/${target.key}`]: { ...item, createdBy: user.uid, createdAt: realtimeServerTimestamp() },
    latestBroadcast: { ...item, id: target.key, createdBy: user.uid, createdAt: realtimeServerTimestamp() },
    activeWarning: { warningLevel: item.warningLevel, disasterType: item.disasterType, title: item.title, message: item.message, broadcastId: target.key, updatedBy: user.uid, updatedAt: realtimeServerTimestamp() },
  });
  return dispatchBroadcastPush(user, target.key);
}

export async function clearActiveWarning(user: User) {
  const { database } = requireDb();
  const target = push(ref(database, 'broadcasts'));
  if (!target.key) throw new Error('Could not publish the all-clear notice.');
  const message = 'Responders have cleared the active warning. Marked danger zones are now shown as stable in SENTINEL. Continue to follow official local guidance and any new instructions.';
  const notice = {
    title: 'All clear: active warning cleared',
    message,
    category: 'All clear',
    disasterType: 'None',
    warningLevel: 'yellow' as const,
    routeTrigger: false,
    createdBy: user.uid,
    createdAt: realtimeServerTimestamp(),
  };
  await update(ref(database), {
    [`broadcasts/${target.key}`]: notice,
    latestBroadcast: { ...notice, id: target.key },
    activeWarning: { warningLevel: 'none', disasterType: 'None', title: notice.title, message, broadcastId: target.key, updatedBy: user.uid, updatedAt: realtimeServerTimestamp() },
  });
  return dispatchBroadcastPush(user, target.key);
}

export async function removeSafetyBroadcast(user: User, broadcastId: string) {
  const { database } = requireDb();
  const [latestSnapshot, warningSnapshot] = await Promise.all([
    get(ref(database, 'latestBroadcast')),
    get(ref(database, 'activeWarning')),
  ]);
  const latest = latestSnapshot.val() as { id?: string } | null;
  const warning = warningSnapshot.val() as { broadcastId?: string } | null;
  const changes: Record<string, unknown> = { [`broadcasts/${broadcastId}`]: null };
  if (latest?.id === broadcastId) changes.latestBroadcast = null;
  if (warning?.broadcastId === broadcastId) {
    changes.activeWarning = {
      warningLevel: 'none', disasterType: 'None', title: 'No active alert',
      message: 'The responder team removed the current alert.', updatedBy: user.uid,
      updatedAt: realtimeServerTimestamp(),
    };
  }
  await update(ref(database), changes);
}

export async function clearSafetyBroadcastHistory(user: User) {
  const { database } = requireDb();
  const historySnapshot = await get(ref(database, 'broadcasts'));
  const history = historySnapshot.val() as Record<string, unknown> | null;
  const changes: Record<string, unknown> = {
    latestBroadcast: null,
    activeWarning: {
      warningLevel: 'none', disasterType: 'None', title: 'No active alert',
      message: 'The responder team cleared broadcast history.', updatedBy: user.uid,
      updatedAt: realtimeServerTimestamp(),
    },
  };
  Object.keys(history ?? {}).forEach(id => { changes[`broadcasts/${id}`] = null; });
  await update(ref(database), changes);
}

export function subscribeConversation(citizenUid: string, callback: (messages: ChatMessage[]) => void, onError: (error: Error) => void): Unsubscribe {
  if (!db) {
    queueMicrotask(() => onError(new Error('Firebase Firestore is not configured. Check the app .env values.')));
    return () => undefined;
  }
  const messages = query(collection(db, 'communications', citizenUid, 'messages'), orderBy('createdAt', 'asc'));
  return onSnapshot(messages, { includeMetadataChanges: true }, snapshot => callback(snapshot.docs.map(item => {
    const data = item.data();
    const createdAt = data.createdAt;
    return {
      id: item.id,
      senderUid: typeof data.senderUid === 'string' ? data.senderUid : '',
      senderRole: data.senderRole === 'responder' ? 'responder' : 'citizen',
      senderName: typeof data.senderName === 'string' ? data.senderName : undefined,
      senderAgency: typeof data.senderAgency === 'string' ? data.senderAgency : undefined,
      recipientAgency: typeof data.recipientAgency === 'string' && COMMUNICATION_AGENCIES.includes(data.recipientAgency as CommunicationAgency) ? data.recipientAgency as CommunicationAgency : undefined,
      text: typeof data.text === 'string' ? data.text : '',
      createdAt: typeof createdAt === 'number' ? createdAt : typeof createdAt?.toMillis === 'function' ? createdAt.toMillis() : 0,
      pending: item.metadata.hasPendingWrites,
    };
  })), onError);
}

export async function sendCommunicationMessage(user: User, citizenUid: string, text: string, senderRole: ChatMessage['senderRole'], identity?: { name: string; agency: CommunicationAgency }, channelAgency: CommunicationAgency = 'MDRRMO') {
  if (!db) throw new Error('Firebase Firestore is not configured. Check the app .env values.');
  const message = text.trim();
  if (!message) throw new Error('Write a message before sending.');
  await addDoc(collection(db, 'communications', citizenUid, 'messages'), {
    senderUid: user.uid,
    senderRole,
    ...(senderRole === 'responder' && identity ? { senderName: identity.name, senderAgency: identity.agency } : {}),
    ...(senderRole === 'citizen' ? { senderAgency: channelAgency } : {}),
    text: message,
    createdAt: serverTimestamp(),
  });
}
