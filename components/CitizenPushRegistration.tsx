import Constants from 'expo-constants';
import { setAudioModeAsync, useAudioPlayer } from 'expo-audio';
import { onAuthStateChanged, signInAnonymously } from 'firebase/auth';
import { onValue, ref, serverTimestamp, set, type Database, type Unsubscribe } from 'firebase/database';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { isRealtimeDatabaseConfigured, realtimeDb } from '../lib/firebase';
import { deviceAlertAuth, deviceAlertDatabase } from '../lib/deviceAlertSession';
import { prepareAlertNotifications } from '../lib/notifications';
import { isAllClearBroadcast, isEvacuationRouteTrigger } from '../lib/responderService';
import type { SafetyBroadcast, WarningLevel } from '../lib/responderService';
import { useAuth } from '../providers/AuthProvider';
import { useTheme } from '../theme';

type CitizenAlert = { id: string; title: string; message: string; category: string; kind: 'broadcast'; warningLevel?: WarningLevel; routeTrigger?: boolean; allClear?: boolean };
const warningColors: Record<WarningLevel, string> = { yellow: '#B88900', orange: '#D96712', red: '#D32F2F' };
let guestSignInWarningShown = false;

function reportBroadcastListenerError(error: Error) {
  const details = error.message.toLowerCase().includes('permission_denied')
    ? 'The connected Realtime Database is denying public reads from /latestBroadcast. Deploy database.rules.json to the same Firebase project/database configured in the app, then restart Expo.'
    : error.message;
  console.warn('Could not listen for SENTINEL safety alerts.', details);
}

export function CitizenPushRegistration() {
  const { user, loading: authLoading, responderAuthorized } = useAuth();
  const { colors } = useTheme();
  const player = useAudioPlayer(require('../assets/sounds/amber_alert.mp3'));
  const [alertQueue, setAlertQueue] = useState<CitizenAlert[]>([]);
  const alert = alertQueue[0] ?? null;
  const seenBroadcasts = useRef<Set<string> | null>(null);
  const broadcastFeedInitialized = useRef(false);
  const seenAlertIds = useRef<Set<string>>(new Set());
  const soundGeneration = useRef(0);
  const soundActive = useRef(false);

  // Async audio setup can finish after Fast Refresh or an auth-driven unmount.
  // Invalidate pending work before useAudioPlayer releases its native player.
  useEffect(() => () => {
    soundGeneration.current += 1;
    soundActive.current = false;
  }, []);

  const enqueueAlert = useCallback((next: CitizenAlert) => {
    if (seenAlertIds.current.has(next.id)) return;
    seenAlertIds.current.add(next.id);
    setAlertQueue(queue => queue.some(item => item.id === next.id) ? queue : [...queue, next]);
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
  }, [player]);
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

  const dismissAlert = () => {
    stopAlertSound();
    setAlertQueue(queue => queue.slice(1));
  };

  useEffect(() => {
    if (authLoading || responderAuthorized) return;
    if (!realtimeDb) return;
    let active = true;
    let responseSub: { remove: () => void } | null = null;
    let stopBroadcast: Unsubscribe | undefined;
    let signingIn = false;
    let registeredUid = '';

    const listenForBroadcasts = () => {
      if (stopBroadcast || !realtimeDb) return;
      try {
        stopBroadcast = onValue(ref(realtimeDb, 'latestBroadcast'), snapshot => {
          if (!active) return;
          const item = snapshot.val() as (Omit<SafetyBroadcast, 'id'> & { id?: string }) | null;
          if (!seenBroadcasts.current) seenBroadcasts.current = new Set();
          if (!broadcastFeedInitialized.current) {
            broadcastFeedInitialized.current = true;
            if (item?.id) {
              seenBroadcasts.current.add(item.id);
              seenAlertIds.current.add(`broadcast:${item.id}`);
            }
            return;
          }
          if (!item?.id || typeof item.message !== 'string' || !item.message.length) return;
          if (seenBroadcasts.current.has(item.id)) return;
          seenBroadcasts.current.add(item.id);
          enqueueAlert({
            id: `broadcast:${item.id}`,
            title: item.title || 'SENTINEL safety alert',
            message: item.message,
            category: item.category || 'Warning',
            kind: 'broadcast',
            warningLevel: item.warningLevel,
            routeTrigger: isEvacuationRouteTrigger({ ...item, category: item.category || '' }),
            allClear: isAllClearBroadcast({ category: item.category || '' }),
          });
        }, reportBroadcastListenerError);
      } catch (error) {
        reportBroadcastListenerError(error instanceof Error ? error : new Error(String(error)));
      }
    };

    listenForBroadcasts();

    const registerDevice = async (uid: string, database: Database) => {
      if (!active || registeredUid === uid) return;
      registeredUid = uid;
      try {
        const { notifications, granted } = await prepareAlertNotifications();
        if (!notifications || !active) return;
        responseSub = notifications.addNotificationResponseReceivedListener(response => {
          const data = response.notification.request.content.data;
          if (data?.kind === 'broadcast' && (data?.routeTrigger === true || data?.category === 'Evacuation route' || data?.warningLevel === 'red')) router.push({ pathname: '/(tabs)/map', params: { evacuationRoute: '1', triggerId: String(data?.broadcastId ?? Date.now()) } });
          else if (data?.kind === 'broadcast') router.push('/notifications');
        });
        if (!granted || !isRealtimeDatabaseConfigured) return;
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
        await set(ref(database, `pushTokens/${uid}/${tokenId}`), { token, platform: Platform.OS, updatedAt: serverTimestamp() });
      } catch (error) {
        console.warn('Could not register SENTINEL push notifications.', error);
      }
    };

    if (Platform.OS === 'web') {
      return () => {
        active = false;
        stopBroadcast?.();
      };
    }

    if (user) {
      void registerDevice(user.uid, realtimeDb);
      return () => {
        active = false;
        soundGeneration.current += 1;
        if (soundActive.current) {
          soundActive.current = false;
          try { player.pause(); } catch { /* The audio hook may already be releasing its native player. */ }
        }
        stopBroadcast?.();
        responseSub?.remove();
      };
    }

    const alertAuth = deviceAlertAuth;
    const alertDatabase = deviceAlertDatabase;
    if (!alertAuth || !alertDatabase) {
      return () => {
        active = false;
        stopBroadcast?.();
      };
    }

    const stopAuth = onAuthStateChanged(alertAuth, current => {
      if (current) {
        void registerDevice(current.uid, alertDatabase);
      } else if (!signingIn) {
        signingIn = true;
        void signInAnonymously(alertAuth)
          .catch(error => {
            if (guestSignInWarningShown) return;
            const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : '';
            if (code === 'auth/admin-restricted-operation') {
              guestSignInWarningShown = true;
              console.warn('Anonymous Firebase sign-in is disabled. Enable the Anonymous provider in Firebase Console for signed-out alerts and push-token registration.', error);
            } else {
              console.warn('Could not start the SENTINEL guest alert session.', error);
            }
          })
          .finally(() => { signingIn = false; });
      }
    }, error => console.warn('Could not connect the SENTINEL guest alert session.', error));

    return () => {
      active = false;
      soundGeneration.current += 1;
      if (soundActive.current) {
        soundActive.current = false;
        try { player.pause(); } catch { /* The audio hook may already be releasing its native player. */ }
      }
      stopBroadcast?.();
      responseSub?.remove();
      stopAuth();
    };
  }, [user, authLoading, responderAuthorized, player, enqueueAlert]);

  const alertColor = alert?.allClear ? colors.success : alert?.warningLevel ? warningColors[alert.warningLevel] : colors.danger;
  return <Modal visible={Boolean(alert)} transparent animationType="fade" statusBarTranslucent onRequestClose={dismissAlert}>
    <View style={styles.backdrop} onTouchStart={stopAlertSound}>
      <View accessibilityViewIsModal style={[styles.dialog, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={[styles.alertIcon, { backgroundColor: `${alertColor}20` }]}><MaterialCommunityIcons name={alert?.allClear ? 'check-decagram-outline' : 'alarm-light'} size={26} color={alertColor} /></View>
        <Text style={[styles.eyebrow, { color: alertColor }]}>{alert?.allClear ? 'ALL CLEAR · ' : alert?.routeTrigger ? 'EVACUATION ROUTE REQUEST · ' : alert?.warningLevel ? `${alert.warningLevel.toUpperCase()} WARNING · ` : ''}{alert?.category.toUpperCase()} · SENTINEL NOTICE</Text>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{alert?.title}</Text>
        <Text style={[styles.message, { color: colors.text }]}>{alert?.message}</Text>
        {!alert?.allClear && (alert?.routeTrigger || alert?.warningLevel === 'red') && <Pressable accessibilityRole="button" onPress={() => { const id = alert?.id.replace('broadcast:', '') ?? String(Date.now()); dismissAlert(); router.push({ pathname: '/(tabs)/map', params: { evacuationRoute: '1', triggerId: id } }); }} style={[styles.dismiss, styles.openMap, { borderColor: alertColor }]}><MaterialCommunityIcons name="map-marker-path" size={18} color={alertColor} /><Text style={[styles.dismissText, { color: alertColor }]}>Open evacuation map</Text></Pressable>}
        <Pressable accessibilityRole="button" onPress={dismissAlert} style={[styles.dismiss, { backgroundColor: alertColor }]}><Text style={styles.dismissText}>{alert?.routeTrigger || alert?.warningLevel === 'red' ? 'Dismiss alert' : 'I understand'}</Text></Pressable>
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
