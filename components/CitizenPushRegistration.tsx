import Constants from 'expo-constants';
import { setAudioModeAsync, useAudioPlayer } from 'expo-audio';
import { onSnapshot, collection, orderBy, query } from 'firebase/firestore';
import { ref, remove, serverTimestamp, set } from 'firebase/database';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { isResponderEmail } from '../lib/portalAccess';
import { db, isRealtimeDatabaseConfigured, realtimeDb } from '../lib/firebase';
import { prepareAlertNotifications } from '../lib/notifications';
import { isEvacuationRouteTrigger, subscribeActiveWarning, subscribeSafetyBroadcasts } from '../lib/responderService';
import type { ChatMessage, WarningLevel } from '../lib/responderService';
import { useAuth } from '../providers/AuthProvider';
import { useTheme } from '../theme';

type CitizenAlert = { id: string; title: string; message: string; category: string; kind: 'broadcast' | 'message'; warningLevel?: WarningLevel; routeTrigger?: boolean };
const warningColors: Record<WarningLevel, string> = { yellow: '#B88900', orange: '#D96712', red: '#D32F2F' };

export function CitizenPushRegistration() {
  const { user } = useAuth();
  const { colors } = useTheme();
  const player = useAudioPlayer(require('../assets/sounds/amber_alert.mp3'));
  const [alertState, setAlertState] = useState<{ owner: User | null; value: CitizenAlert | null }>({ owner: user, value: null });
  const alert = alertState.owner === user ? alertState.value : null;
  const seenBroadcasts = useRef<Set<string> | null>(null);
  const seenMessages = useRef<Set<string> | null>(null);
  const lastAlertId = useRef('');
  const soundGeneration = useRef(0);
  const soundActive = useRef(false);

  useEffect(() => {
    lastAlertId.current = '';
    seenBroadcasts.current = null;
    seenMessages.current = null;
  }, [user?.uid]);

  // Async audio setup can finish after Fast Refresh or an auth-driven unmount.
  // Invalidate pending work before useAudioPlayer releases its native player.
  useEffect(() => () => {
    soundGeneration.current += 1;
    soundActive.current = false;
  }, []);

  const showAlert = useCallback((next: CitizenAlert) => {
    if (lastAlertId.current === next.id) return;
    lastAlertId.current = next.id;
    setAlertState({ owner: user, value: next });
    const generation = ++soundGeneration.current;
    void (async () => {
      try {
        await setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'mixWithOthers' });
        if (generation !== soundGeneration.current) return;
        await player.seekTo(0);
        if (generation !== soundGeneration.current) return;
        player.play();
        soundActive.current = true;
      } catch (error) {
        soundActive.current = false;
        if (generation === soundGeneration.current) console.warn('Could not play the SENTINEL alert sound.', error);
      }
    })();
  }, [player, user]);
  const stopAlertSound = useCallback(() => {
    soundGeneration.current += 1;
    if (!soundActive.current) return;
    soundActive.current = false;
    try {
      player.pause();
    } catch (error) {
      console.warn('Could not stop the SENTINEL alert sound.', error);
    }
  }, [player]);

  useEffect(() => {
    if (!user || isResponderEmail(user.email ?? '')) return;
    let active = true;
    let tokenPath: ReturnType<typeof ref> | null = null;
    let responseSub: { remove: () => void } | null = null;
    if (Platform.OS !== 'web') {
      const register = async () => {
        try {
          const { notifications, granted } = await prepareAlertNotifications();
          if (!notifications || !active) return;
          responseSub = notifications.addNotificationResponseReceivedListener(response => {
            const data = response.notification.request.content.data;
            if (data?.kind === 'broadcast' && (data?.routeTrigger === true || data?.category === 'Evacuation route' || data?.warningLevel === 'red')) router.push({ pathname: '/(tabs)/map', params: { evacuationRoute: '1', triggerId: String(data?.broadcastId ?? Date.now()) } });
            else if (data?.kind === 'message') router.push('/(tabs)/messages');
            else if (data?.kind === 'broadcast') router.push('/notifications');
          });
          if (!granted || !isRealtimeDatabaseConfigured || !realtimeDb) return;
          const projectId = Constants.easConfig?.projectId
            ?? Constants.expoConfig?.extra?.eas?.projectId
            ?? process.env.EXPO_PUBLIC_EAS_PROJECT_ID;
          if (!projectId) {
            console.warn('Push notifications need EXPO_PUBLIC_EAS_PROJECT_ID or an EAS project link.');
            return;
          }
          const token = (await notifications.getExpoPushTokenAsync({ projectId })).data;
          if (!active) return;
          const tokenId = token.replace(/[^A-Za-z0-9_-]/g, '');
          tokenPath = ref(realtimeDb, `pushTokens/${user.uid}/${tokenId}`);
          await set(tokenPath, { token, platform: Platform.OS, updatedAt: serverTimestamp() });
        } catch (error) {
          console.warn('Could not register SENTINEL push notifications.', error);
        }
      };
      void register();
    }

    // Live database listeners show alerts while the app is open, including on web,
    // without waiting for Expo push credentials or a native app build.
    let broadcastInitialLoad = true;
    let stopBroadcast: (() => void) | undefined;
    try {
      stopBroadcast = subscribeSafetyBroadcasts(items => {
        if (!active) return;
        if (broadcastInitialLoad) {
          seenBroadcasts.current = new Set(items.map(item => item.id));
          broadcastInitialLoad = false;
          return;
        }
        const next = items.find(item => !seenBroadcasts.current?.has(item.id));
        items.forEach(item => seenBroadcasts.current?.add(item.id));
        if (next) showAlert({ id: `broadcast:${next.id}`, title: next.title || 'SENTINEL safety alert', message: next.message, category: next.category || 'Warning', kind: 'broadcast', warningLevel: next.warningLevel, routeTrigger: isEvacuationRouteTrigger(next) });
      }, error => console.warn('Could not listen for SENTINEL safety alerts.', error));
    } catch (error) {
      console.warn('Could not listen for SENTINEL safety alerts.', error);
    }

    let stopActiveWarning: (() => void) | undefined;
    let activeWarningInitialLoad = true;
    try {
      stopActiveWarning = subscribeActiveWarning(activeWarning => {
        if (!active) return;
        // Existing alerts are state, not new events. Do not replay a stored
        // warning as a fresh evacuation prompt every time a citizen signs in.
        if (activeWarningInitialLoad) { activeWarningInitialLoad = false; return; }
        if (!activeWarning || activeWarning.warningLevel === 'none') return;
        showAlert({ id: `broadcast:${activeWarning.broadcastId ?? activeWarning.updatedAt}`, title: activeWarning.title || `${activeWarning.warningLevel.toUpperCase()} warning`, message: activeWarning.message, category: activeWarning.disasterType, kind: 'broadcast', warningLevel: activeWarning.warningLevel });
      }, error => console.warn('Could not listen for active SENTINEL warnings.', error));
    } catch (error) {
      console.warn('Could not listen for active SENTINEL warnings.', error);
    }

    let stopMessages: (() => void) | undefined;
    if (db) {
      let messageInitialLoad = true;
      stopMessages = onSnapshot(query(collection(db, 'communications', user.uid, 'messages'), orderBy('createdAt', 'asc')), snapshot => {
        if (!active) return;
        const messages: ChatMessage[] = snapshot.docs.map(document => {
          const data = document.data();
          const timestamp = data.createdAt;
          return {
            id: document.id,
            senderUid: typeof data.senderUid === 'string' ? data.senderUid : '',
            senderRole: data.senderRole === 'responder' ? 'responder' : 'citizen',
            senderName: typeof data.senderName === 'string' ? data.senderName : undefined,
            senderAgency: typeof data.senderAgency === 'string' ? data.senderAgency : undefined,
            text: typeof data.text === 'string' ? data.text : '',
            createdAt: typeof timestamp === 'number' ? timestamp : typeof timestamp?.toMillis === 'function' ? timestamp.toMillis() : 0,
          };
        });
        if (messageInitialLoad) {
          seenMessages.current = new Set(messages.map(item => item.id));
          messageInitialLoad = false;
          return;
        }
        const incoming = messages.find(item => item.senderRole === 'responder' && !seenMessages.current?.has(item.id));
        messages.forEach(item => seenMessages.current?.add(item.id));
        if (incoming && typeof incoming.text === 'string') showAlert({ id: `message:${incoming.id}`, title: 'Message from MDRRMO', message: incoming.text, category: 'Direct message', kind: 'message' });
      }, error => console.warn('Could not listen for responder messages in Firestore.', error));
    }

    return () => {
      active = false;
      soundGeneration.current += 1;
      if (soundActive.current) {
        soundActive.current = false;
        try { player.pause(); } catch { /* The audio hook may already be releasing its native player. */ }
      }
      stopBroadcast?.();
      stopActiveWarning?.();
      stopMessages?.();
      responseSub?.remove();
      if (tokenPath) void remove(tokenPath).catch(() => undefined);
    };
  }, [user, player, showAlert]);

  const alertColor = alert?.warningLevel ? warningColors[alert.warningLevel] : colors.danger;
  return <Modal visible={Boolean(alert)} transparent animationType="fade" statusBarTranslucent onRequestClose={() => { stopAlertSound(); setAlertState({ owner: user, value: null }); }}>
    <View style={styles.backdrop} onTouchStart={stopAlertSound}>
      <View accessibilityViewIsModal style={[styles.dialog, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={[styles.alertIcon, { backgroundColor: `${alertColor}20` }]}><MaterialCommunityIcons name="alarm-light" size={26} color={alertColor} /></View>
        <Text style={[styles.eyebrow, { color: alertColor }]}>{alert?.routeTrigger ? 'EVACUATION ROUTE REQUEST · ' : alert?.warningLevel ? `${alert.warningLevel.toUpperCase()} WARNING · ` : ''}{alert?.category.toUpperCase()} · SENTINEL ALERT</Text>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{alert?.title}</Text>
        <Text style={[styles.message, { color: colors.text }]}>{alert?.message}</Text>
        {(alert?.routeTrigger || alert?.warningLevel === 'red') && <Pressable accessibilityRole="button" onPress={() => { const id = alert?.id.replace('broadcast:', '') ?? String(Date.now()); stopAlertSound(); setAlertState({ owner: user, value: null }); router.push({ pathname: '/(tabs)/map', params: { evacuationRoute: '1', triggerId: id } }); }} style={[styles.dismiss, styles.openMap, { borderColor: alertColor }]}><MaterialCommunityIcons name="map-marker-path" size={18} color={alertColor} /><Text style={[styles.dismissText, { color: alertColor }]}>Open evacuation map</Text></Pressable>}
        <Pressable accessibilityRole="button" onPress={() => { const openEvacuationMap = alert?.routeTrigger || alert?.warningLevel === 'red'; const id = alert?.id.replace('broadcast:', '') ?? String(Date.now()); stopAlertSound(); setAlertState({ owner: user, value: null }); if (openEvacuationMap) router.push({ pathname: '/(tabs)/map', params: { evacuationRoute: '1', triggerId: id } }); }} style={[styles.dismiss, { backgroundColor: alertColor }]}><Text style={styles.dismissText}>{alert?.routeTrigger || alert?.warningLevel === 'red' ? 'View evacuation route' : 'I understand'}</Text></Pressable>
      </View>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: '#07111BCC', justifyContent: 'center', alignItems: 'center', padding: 22 },
  dialog: { width: '100%', maxWidth: 480, borderRadius: 20, borderWidth: 1, padding: 22, alignItems: 'center', elevation: 20 },
  alertIcon: { width: 58, height: 58, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  eyebrow: { fontSize: 10, fontWeight: '900', letterSpacing: 1.2, textAlign: 'center' },
  title: { fontSize: 20, lineHeight: 26, fontWeight: '800', textAlign: 'center', marginTop: 8 },
  message: { fontSize: 15, lineHeight: 23, textAlign: 'center', marginTop: 12, marginBottom: 22 },
  dismiss: { minHeight: 48, minWidth: 160, borderRadius: 12, paddingHorizontal: 22, justifyContent: 'center', alignItems: 'center' }, openMap: { borderWidth: 1, backgroundColor: 'transparent', flexDirection: 'row', gap: 7, marginBottom: 8 },
  dismissText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
});
