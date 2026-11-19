const { initializeApp } = require('firebase-admin/app');
const { getDatabase, ServerValue } = require('firebase-admin/database');
const { onValueCreated } = require('firebase-functions/v2/database');
const { HttpsError, onCall } = require('firebase-functions/v2/https');

initializeApp();

const database = getDatabase();
const triggerConfig = {
  instance: 'sentinel-a33d7-default-rtdb',
  region: 'asia-southeast1',
};
const sound = 'amber_alert.mp3';

async function sendPushes(users, notification, data) {
  const deliveriesByToken = new Map();
  for (const [uid, entries] of Object.entries(users || {})) {
    for (const [tokenId, entry] of Object.entries(entries || {})) {
      if (entry?.token?.startsWith('ExponentPushToken[') || entry?.token?.startsWith('ExpoPushToken[')) {
        const delivery = deliveriesByToken.get(entry.token) || {
          to: entry.token,
          sound: notification.sound || sound,
          priority: 'high',
          ttl: 3600,
          channelId: 'sentinel-alerts',
          title: notification.title,
          body: notification.body,
          data,
          registrations: [],
        };
        delivery.registrations.push({ uid, tokenId });
        deliveriesByToken.set(entry.token, delivery);
      }
    }
  }

  const deliveries = [...deliveriesByToken.values()];
  for (let offset = 0; offset < deliveries.length; offset += 100) {
    const batch = deliveries.slice(offset, offset + 100);
    const payload = batch.map(message => {
      const expoMessage = { ...message };
      delete expoMessage.registrations;
      return expoMessage;
    });
    const response = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'Accept-Encoding': 'gzip, deflate' },
      body: JSON.stringify(payload),
    });
    if (!response.ok) throw new Error(`Expo push request failed (${response.status})`);
    const result = await response.json();
    for (const [index, ticket] of (result.data || []).entries()) {
      if (ticket.status === 'error' && ticket.details?.error === 'DeviceNotRegistered') {
        const failed = batch[index];
        await Promise.all(failed.registrations.map(({ uid, tokenId }) => database.ref(`pushTokens/${uid}/${tokenId}`).remove()));
      }
      if (ticket.status === 'error') console.error('Expo push ticket error', ticket.message, ticket.details?.error);
    }
  }
}

exports.notifyCitizensOfBroadcast = onValueCreated(
  { ...triggerConfig, ref: '/broadcasts/{broadcastId}' },
  async (event) => {
    const broadcast = event.data.val();
    if (!broadcast?.message) return;
    const allClear = String(broadcast.category || '').trim().toLowerCase() === 'all clear';
    const routeTrigger = broadcast.routeTrigger === true || String(broadcast.category || '').trim().toLowerCase() === 'evacuation route';
    const notification = {
      title: allClear ? 'SENTINEL all-clear notice' : routeTrigger ? 'SENTINEL evacuation route requested' : `${String(broadcast.warningLevel || 'warning').toUpperCase()} WARNING - ${broadcast.disasterType || broadcast.category || 'SENTINEL'}`,
      body: broadcast.message || broadcast.title || 'Follow instructions from local responders.',
      ...(allClear ? { sound: 'default' } : {}),
    };
    const data = { kind: 'broadcast', broadcastId: event.params.broadcastId, category: broadcast.category || 'warning', disasterType: broadcast.disasterType || 'Other', warningLevel: broadcast.warningLevel || 'yellow', routeTrigger, allClear };
    let cursor = null;
    while (true) {
      let query = database.ref('pushTokens').orderByKey().limitToFirst(cursor ? 101 : 100);
      if (cursor) query = query.startAt(cursor);
      const snapshot = await query.get();
      const page = snapshot.val() || {};
      const entries = Object.entries(page);
      if (cursor && entries[0]?.[0] === cursor) entries.shift();
      if (!entries.length) break;
      await sendPushes(Object.fromEntries(entries), notification, data);
      if (entries.length < 100) break;
      cursor = entries[entries.length - 1][0];
    }
  },
);

exports.createDistressSignal = onCall({ region: triggerConfig.region }, async (request) => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Sign in before sending a distress signal.');
  const input = request.data || {};
  const requestId = input.requestId;
  const latitude = input.latitude;
  const longitude = input.longitude;
  const accuracy = input.accuracy;
  if (typeof requestId !== 'string' || !/^[A-Za-z0-9_-]{20}$/.test(requestId)) {
    throw new HttpsError('invalid-argument', 'The distress request identifier is invalid.');
  }
  if (typeof latitude !== 'number' || !Number.isFinite(latitude) || latitude < -90 || latitude > 90 || typeof longitude !== 'number' || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    throw new HttpsError('invalid-argument', 'A valid location is required to send a distress signal.');
  }
  const accuracyKnown = typeof accuracy === 'number' && Number.isFinite(accuracy) && accuracy >= 0;
  const accuracyMeters = accuracyKnown ? Math.min(accuracy, 100000) : -1;
  const radiusMeters = accuracyKnown ? Math.max(10, accuracyMeters) : 10;
  const signalRef = database.ref(`distressSignals/${requestId}`);
  const existing = await signalRef.get();
  if (existing.exists()) {
    if (existing.child('userId').val() !== uid) throw new HttpsError('already-exists', 'This distress request identifier is already in use.');
    return { signalId: requestId, accuracyMeters: existing.child('accuracyMeters').val(), accuracyKnown: existing.child('accuracyKnown').val(), radiusMeters: existing.child('radiusMeters').val(), statusSynced: true };
  }

  const now = Date.now();
  const throttle = await database.ref(`distressRateLimits/${uid}`).transaction(current => {
    if (!current || now - current.windowStartedAt >= 60_000) return { windowStartedAt: now, count: 1 };
    if (current.count >= 3) return;
    return { ...current, count: current.count + 1 };
  });
  if (!throttle.committed) throw new HttpsError('resource-exhausted', 'Too many distress requests were sent recently. If you are still in danger, call 911 or ask someone nearby to contact responders.');

  const timestamp = ServerValue.TIMESTAMP;
  const signal = {
    signalId: requestId,
    userId: uid,
    name: String(request.auth.token.name || '').slice(0, 120),
    email: String(request.auth.token.email || '').slice(0, 254),
    latitude,
    longitude,
    accuracyMeters,
    accuracyKnown,
    radiusMeters,
    needType: typeof input.needType === 'string' ? input.needType.slice(0, 60) : 'General emergency',
    ...(typeof input.details === 'string' && input.details.trim() ? { details: input.details.trim().slice(0, 500) } : {}),
    status: 'unassigned',
    createdAt: timestamp,
  };
  await database.ref().update({
    [`distressSignals/${requestId}`]: signal,
    [`citizenDistress/${uid}`]: {
      signalId: requestId,
      status: 'unassigned',
      message: 'Your distress signal was sent. A response team has not acknowledged it yet.',
      updatedAt: timestamp,
    },
  });
  return { signalId: requestId, accuracyMeters, accuracyKnown, radiusMeters, statusSynced: true };
});
