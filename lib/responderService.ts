import type { User } from 'firebase/auth';
import { addDoc, collection, onSnapshot, orderBy, query, serverTimestamp, type Unsubscribe } from 'firebase/firestore';
import { onValue, push, ref, serverTimestamp as realtimeServerTimestamp, set, update } from 'firebase/database';
import { app, db, realtimeDb } from './firebase';
import { isResponderEmail } from './portalAccess';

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
export type MapFeature = { id: string; type: 'danger' | 'evacuation' | 'police' | 'fire' | 'mdrrmo' | 'vulnerable' | 'route'; name: string; latitude: number; longitude: number; radiusMeters?: number; description?: string; warningLevel?: WarningLevel | 'green'; destinationName?: string; destinationLatitude?: number; destinationLongitude?: number; coordinates?: { latitude: number; longitude: number }[]; updatedAt?: number; createdBy?: string };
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
export type SafetyBroadcast = { id: string; title: string; message: string; category: string; disasterType?: string; warningLevel?: WarningLevel; createdAt: number; createdBy: string };

export function isEvacuationRouteTrigger(item: Pick<SafetyBroadcast, 'category'>) {
  return item.category.trim().toLowerCase() === 'evacuation route';
}
export type ActiveWarning = { warningLevel: WarningLevel | 'none'; disasterType: string; title: string; message: string; updatedAt: number; updatedBy: string; broadcastId?: string };

function requireDb() {
  if (!db || !realtimeDb || !app) throw new Error('Firebase is not configured. Check the app .env values.');
  return { firestore: db, database: realtimeDb };
}

export function hasResponderAccess(user: Pick<User, 'email'>) {
  return isResponderEmail(user.email);
}

export function subscribeCitizens(onUpdate: (citizens: CitizenRecord[]) => void, onError: (error: Error) => void): Unsubscribe {
  const { firestore } = requireDb();
  return onSnapshot(collection(firestore, 'users'), snapshot => onUpdate(snapshot.docs.map(item => ({ ...item.data(), uid: item.id } as CitizenRecord))), error => onError(error));
}

function subscribeNode<T>(path: string, onUpdate: (value: T) => void, onError: (error: Error) => void): Unsubscribe {
  const { database } = requireDb();
  return onValue(ref(database, path), snapshot => onUpdate((snapshot.val() ?? {}) as T), error => onError(error));
}

export const subscribeStatuses = (callback: (value: Record<string, CitizenStatus>) => void, onError: (error: Error) => void) => subscribeNode('citizenSafety', callback, onError);
export const subscribeLocations = (callback: (value: Record<string, LivePoint>) => void, onError: (error: Error) => void) => subscribeNode('liveLocations', callback, onError);
export const subscribeDistressSignals = (callback: (value: Record<string, DistressReport>) => void, onError: (error: Error) => void) => subscribeNode('distressSignals', callback, onError);
export const subscribeMapFeatures = (callback: (value: Record<string, Omit<MapFeature, 'id'>>) => void, onError: (error: Error) => void) => subscribeNode('mapFeatures', callback, onError);
export const subscribeResponseReports = (callback: (value: Record<string, Omit<ResponderReport, 'id'>>) => void, onError: (error: Error) => void) => subscribeNode('responseReports', callback, onError);

export async function saveMapFeature(user: User, feature: Omit<MapFeature, 'id' | 'updatedAt' | 'createdBy'>) {
  const { database } = requireDb();
  const target = push(ref(database, 'mapFeatures'));
  if (!target.key) throw new Error('Could not create the map item.');
  await set(target, { ...feature, createdBy: user.uid, updatedAt: realtimeServerTimestamp() });
}

export async function removeMapFeature(id: string) {
  const { database } = requireDb();
  await set(ref(database, `mapFeatures/${id}`), null);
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

export function subscribeActiveWarning(onUpdate: (value: ActiveWarning | null) => void, onError: (error: Error) => void): Unsubscribe {
  return subscribeNode('activeWarning', value => {
    const warning = value as ActiveWarning | null;
    onUpdate(warning && (warning.warningLevel === 'none' || warning.warningLevel === 'yellow' || warning.warningLevel === 'orange' || warning.warningLevel === 'red') ? warning : null);
  }, onError);
}

export async function sendSafetyBroadcast(user: User, item: Omit<SafetyBroadcast, 'id' | 'createdAt' | 'createdBy'> & { disasterType: string; warningLevel: WarningLevel }) {
  const { database } = requireDb();
  const target = push(ref(database, 'broadcasts'));
  if (!target.key) throw new Error('Could not create the safety alert.');
  await update(ref(database), {
    [`broadcasts/${target.key}`]: { ...item, createdBy: user.uid, createdAt: realtimeServerTimestamp() },
    activeWarning: { warningLevel: item.warningLevel, disasterType: item.disasterType, title: item.title, message: item.message, broadcastId: target.key, updatedBy: user.uid, updatedAt: realtimeServerTimestamp() },
  });
}

/** Requests citizen devices to calculate a local route without changing the active warning level. */
export async function sendEvacuationRouteTrigger(user: User) {
  const { database } = requireDb();
  const target = push(ref(database, 'broadcasts'));
  if (!target.key) throw new Error('Could not create the evacuation route request.');
  await set(target, {
    title: 'Evacuation route requested',
    message: 'The response team requests that you open the SENTINEL map to calculate a road route from your current location to the nearest marked evacuation center. Check the route with responders and follow official instructions.',
    category: 'Evacuation route',
    disasterType: 'Evacuation route',
    warningLevel: 'yellow',
    createdBy: user.uid,
    createdAt: realtimeServerTimestamp(),
  });
}

export async function clearActiveWarning(user: User) {
  const { database } = requireDb();
  await set(ref(database, 'activeWarning'), { warningLevel: 'none', disasterType: 'None', title: 'No active warning', message: 'No active warning.', updatedBy: user.uid, updatedAt: realtimeServerTimestamp() });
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
