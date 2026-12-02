const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const FIREBASE_AUTH_LOOKUP_URL = 'https://identitytoolkit.googleapis.com/v1/accounts:lookup';
const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const PAGE_SIZE = 40;
const GOOGLE_SCOPES = [
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/firebase.database',
  'https://www.googleapis.com/auth/firebase.messaging',
].join(' ');

let cachedGoogleToken;

function response(status, body, origin = '*') {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'access-control-allow-origin': origin,
      'access-control-allow-methods': 'POST, OPTIONS',
      'access-control-allow-headers': 'authorization, content-type, x-sentinel-dispatch-key',
      'cache-control': 'no-store',
    },
  });
}

function base64Url(bytes) {
  const binary = typeof bytes === 'string'
    ? bytes
    : Array.from(new Uint8Array(bytes), byte => String.fromCharCode(byte)).join('');
  return btoa(binary).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function decodePem(pem) {
  const base64 = pem.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, '');
  const binary = atob(base64);
  return Uint8Array.from(binary, character => character.charCodeAt(0));
}

async function getGoogleAccessToken(serviceAccount) {
  const now = Math.floor(Date.now() / 1000);
  if (cachedGoogleToken?.expiresAt > now + 60) return cachedGoogleToken.value;

  const key = await crypto.subtle.importKey(
    'pkcs8',
    decodePem(serviceAccount.private_key),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = base64Url(JSON.stringify({
    iss: serviceAccount.client_email,
    scope: GOOGLE_SCOPES,
    aud: GOOGLE_TOKEN_URL,
    iat: now,
    exp: now + 3600,
  }));
  const unsigned = `${header}.${claims}`;
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(unsigned));
  const assertion = `${unsigned}.${base64Url(signature)}`;
  const tokenResponse = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });
  const tokenBody = await tokenResponse.json();
  if (!tokenResponse.ok || !tokenBody.access_token) {
    throw new Error(`Google OAuth token request failed (${tokenResponse.status}).`);
  }
  cachedGoogleToken = { value: tokenBody.access_token, expiresAt: now + Number(tokenBody.expires_in || 3600) };
  return cachedGoogleToken.value;
}

async function firebaseRequest(url, accessToken, init = {}) {
  const result = await fetch(url, {
    ...init,
    headers: { ...(init.headers || {}), authorization: `Bearer ${accessToken}` },
  });
  if (!result.ok) throw new Error(`Firebase request failed (${result.status}).`);
  return result.status === 204 ? null : result.json();
}

async function authorizeResponder(request, env) {
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token || !env.FIREBASE_API_KEY) return false;
  const lookup = await fetch(`${FIREBASE_AUTH_LOOKUP_URL}?key=${encodeURIComponent(env.FIREBASE_API_KEY)}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ idToken: token }),
  });
  if (!lookup.ok) return false;
  const account = (await lookup.json()).users?.[0];
  if (!account || account.emailVerified !== true) return false;
  let claims = {};
  try {
    claims = JSON.parse(account.customAttributes || '{}');
  } catch {
    return false;
  }
  return claims.responder === true;
}

function alertNotification(broadcast, broadcastId) {
  const category = String(broadcast.category || 'warning');
  const allClear = category.trim().toLowerCase() === 'all clear';
  const routeTrigger = broadcast.routeTrigger === true || category.trim().toLowerCase() === 'evacuation route';
  return {
    title: allClear
      ? 'SENTINEL all-clear notice'
      : routeTrigger
        ? 'SENTINEL evacuation route requested'
        : `${String(broadcast.warningLevel || 'warning').toUpperCase()} WARNING - ${broadcast.disasterType || category || 'SENTINEL'}`,
    body: broadcast.message || broadcast.title || 'Follow instructions from local responders.',
    data: {
      kind: 'broadcast',
      broadcastId,
      category,
      disasterType: broadcast.disasterType || 'Other',
      warningLevel: broadcast.warningLevel || 'yellow',
      routeTrigger,
      allClear,
    },
    sound: allClear ? 'default' : 'amber_alert',
  };
}

async function sendFcm(token, notification, accessToken, projectId) {
  return fetch(`https://fcm.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/messages:send`, {
    method: 'POST',
    headers: { authorization: `Bearer ${accessToken}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      message: {
        token,
        notification: { title: notification.title, body: notification.body },
        data: Object.fromEntries(Object.entries(notification.data).map(([key, value]) => [key, String(value)])),
        android: {
          priority: 'HIGH',
          notification: {
            channel_id: 'sentinel-alerts',
            sound: notification.sound,
          },
        },
      },
    }),
  });
}

async function sendExpo(messages) {
  if (!messages.length) return [];
  const result = await fetch(EXPO_PUSH_URL, {
    method: 'POST',
    headers: { accept: 'application/json', 'content-type': 'application/json' },
    body: JSON.stringify(messages),
  });
  if (!result.ok) throw new Error(`Expo push request failed (${result.status}).`);
  return (await result.json()).data || [];
}

function flattenRegistrations(pushTokens) {
  const registrations = [];
  for (const [uid, userTokens] of Object.entries(pushTokens || {})) {
    for (const [tokenId, entry] of Object.entries(userTokens || {})) {
      if (typeof entry?.token === 'string' && entry.token.length > 0) {
        registrations.push({ uid, tokenId, token: entry.token, platform: entry.platform });
      }
    }
  }
  return registrations;
}

async function dispatchBroadcast(broadcastId, cursor, env) {
  const serviceAccount = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT_JSON || '{}');
  if (serviceAccount.project_id !== env.FIREBASE_PROJECT_ID || !serviceAccount.private_key || !serviceAccount.client_email) {
    throw new Error('The Worker service account secret is missing or belongs to a different Firebase project.');
  }
  const accessToken = await getGoogleAccessToken(serviceAccount);
  const databaseUrl = env.FIREBASE_DATABASE_URL.replace(/\/$/, '');
  const broadcast = await firebaseRequest(`${databaseUrl}/broadcasts/${encodeURIComponent(broadcastId)}.json`, accessToken);
  if (!broadcast || typeof broadcast.message !== 'string' || !broadcast.message) {
    return { sent: 0, failed: 0, nextCursor: null };
  }
  const registrations = flattenRegistrations(await firebaseRequest(`${databaseUrl}/pushTokens.json`, accessToken));
  const page = registrations.slice(cursor, cursor + PAGE_SIZE);
  const notification = alertNotification(broadcast, broadcastId);
  const expoMessages = [];
  const firebaseTokens = [];

  for (const entry of page) {
    if (entry.token.startsWith('ExponentPushToken[') || entry.token.startsWith('ExpoPushToken[')) {
      if (entry.platform === 'ios') {
        expoMessages.push({
          to: entry.token,
          title: notification.title,
          body: notification.body,
          data: notification.data,
          sound: notification.sound,
          priority: 'high',
          ttl: 3600,
        });
      }
    } else if (entry.platform === 'android') {
      firebaseTokens.push(entry);
    }
  }

  let sent = 0;
  let failed = 0;
  const failureReasons = {};
  const fcmResults = [];
  for (let offset = 0; offset < firebaseTokens.length; offset += 6) {
    const batch = firebaseTokens.slice(offset, offset + 6);
    fcmResults.push(...await Promise.all(batch.map(async entry => ({
      entry,
      result: await sendFcm(entry.token, notification, accessToken, env.FIREBASE_PROJECT_ID),
    }))));
  }
  for (const { entry, result } of fcmResults) {
    if (result.ok) sent++;
    else {
      failed++;
      let code = `HTTP_${result.status}`;
      try {
        const body = await result.clone().json();
        if (typeof body?.error?.status === 'string') code = body.error.status;
      } catch {
        // Keep the HTTP status as the diagnostic if FCM returned no JSON body.
      }
      failureReasons[code] = (failureReasons[code] || 0) + 1;
    }
  }

  const expoResults = await sendExpo(expoMessages);
  for (const ticket of expoResults) {
    if (ticket.status === 'ok') sent++;
    else {
      failed++;
      const code = typeof ticket.details?.error === 'string' ? ticket.details.error : 'EXPO_ERROR';
      failureReasons[code] = (failureReasons[code] || 0) + 1;
    }
  }

  const nextCursor = cursor + page.length < registrations.length ? cursor + page.length : null;
  return { sent, failed, nextCursor, total: registrations.length, failureReasons };
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('origin') || '*';
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          'access-control-allow-origin': origin,
          'access-control-allow-methods': 'POST, OPTIONS',
          'access-control-allow-headers': 'authorization, content-type, x-sentinel-dispatch-key',
          'cache-control': 'no-store',
        },
      });
    }
    if (request.method !== 'POST') return response(405, { error: 'Method not allowed.' }, origin);

    try {
      const body = await request.json();
      if (typeof body.broadcastId !== 'string' || !/^[A-Za-z0-9_-]{1,180}$/.test(body.broadcastId)) {
        return response(400, { error: 'A valid broadcastId is required.' }, origin);
      }
      const dispatchKey = request.headers.get('x-sentinel-dispatch-key');
      const isBackend = Boolean(env.SENTINEL_PUSH_DISPATCH_SECRET)
        && dispatchKey === env.SENTINEL_PUSH_DISPATCH_SECRET;
      if (!isBackend && !(await authorizeResponder(request, env))) {
        return response(403, { error: 'Only verified SENTINEL responders or the configured backend can dispatch alerts.' }, origin);
      }

      const cursor = Number.isInteger(body.cursor) && body.cursor >= 0 ? body.cursor : 0;
      const result = await dispatchBroadcast(body.broadcastId, cursor, env);
      return response(200, result, origin);
    } catch (error) {
      console.error('SENTINEL push dispatch failed.', error instanceof Error ? error.message : 'Unknown error.');
      return response(500, { error: 'The push dispatcher could not send this alert.' }, origin);
    }
  },
};
