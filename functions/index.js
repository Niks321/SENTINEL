const { initializeApp } = require('firebase-admin/app');
const { getDatabase } = require('firebase-admin/database');
const { onValueCreated } = require('firebase-functions/v2/database');
const { onDocumentCreated } = require('firebase-functions/v2/firestore');

initializeApp();

const database = getDatabase();
const triggerConfig = {
  instance: 'sentinel-a33d7-default-rtdb',
  region: 'asia-southeast1',
};
const sound = 'amber_alert.mp3';

async function sendPushes(users, notification, data) {
  const deliveries = [];
  for (const [uid, entries] of Object.entries(users || {})) {
    for (const [tokenId, entry] of Object.entries(entries || {})) {
      if (entry?.token?.startsWith('ExponentPushToken[') || entry?.token?.startsWith('ExpoPushToken[')) {
        deliveries.push({ uid, tokenId, to: entry.token, sound, priority: 'high', ttl: 3600, channelId: 'sentinel-alerts', title: notification.title, body: notification.body, data });
      }
    }
  }

  for (let offset = 0; offset < deliveries.length; offset += 100) {
    const batch = deliveries.slice(offset, offset + 100);
    const response = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'Accept-Encoding': 'gzip, deflate' },
      body: JSON.stringify(batch),
    });
    if (!response.ok) throw new Error(`Expo push request failed (${response.status})`);
    const result = await response.json();
    for (const [index, ticket] of (result.data || []).entries()) {
      if (ticket.status === 'error' && ticket.details?.error === 'DeviceNotRegistered') {
        const failed = batch[index];
        await database.ref(`pushTokens/${failed.uid}/${failed.tokenId}`).remove();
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
    const snapshot = await database.ref('pushTokens').get();
    const routeTrigger = String(broadcast.category || '').trim().toLowerCase() === 'evacuation route';
    await sendPushes(snapshot.val(), {
      title: routeTrigger ? 'SENTINEL evacuation route requested' : `${String(broadcast.warningLevel || 'warning').toUpperCase()} WARNING · ${broadcast.disasterType || broadcast.category || 'SENTINEL'}`,
      body: broadcast.message || broadcast.title || 'Follow instructions from local responders.',
    }, { kind: 'broadcast', broadcastId: event.params.broadcastId, category: broadcast.category || 'warning', disasterType: broadcast.disasterType || 'Other', warningLevel: broadcast.warningLevel || 'yellow', routeTrigger });
  },
);

exports.notifyCitizenOfResponderMessage = onDocumentCreated(
  { document: 'communications/{citizenUid}/messages/{messageId}', region: 'asia-southeast1' },
  async (event) => {
    const message = event.data?.data();
    if (message?.senderRole !== 'responder' || !message.text) return;
    const snapshot = await database.ref(`pushTokens/${event.params.citizenUid}`).get();
    await sendPushes({ [event.params.citizenUid]: snapshot.val() }, {
      title: `Message from ${message.senderAgency || message.senderName || 'SENTINEL response team'}`,
      body: message.text,
    }, { kind: 'message', messageId: event.params.messageId });
  },
);
