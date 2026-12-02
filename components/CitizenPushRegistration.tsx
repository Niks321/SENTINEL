import Constants from 'expo-constants';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { onAuthStateChanged, signInAnonymously } from 'firebase/auth';
import { onValue, ref, serverTimestamp, set, type Database, type Unsubscribe } from 'firebase/database';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Modal, Linking, Platform, Pressable, StyleSheet, Text, Vibration, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { isRealtimeDatabaseConfigured, realtimeDb } from '../lib/firebase';
import { deviceAlertAuth, deviceAlertDatabase } from '../lib/deviceAlertSession';
import { clearDeliveredEmergencyNotifications, prepareAlertNotifications, triggerLocalEmergencyNotification } from '../lib/notifications';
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
  const playerRef = useRef<AudioPlayer | null>(null);
  const [alertQueue, setAlertQueue] = useState<CitizenAlert[]>([]);
  const alert = alertQueue[0] ?? null;
  const seenBroadcasts = useRef<Set<string> | null>(null);
  const broadcastFeedInitialized = useRef(false);
  const seenAlertIds = useRef<Set<string>>(new Set());
  const soundGeneration = useRef(0);
  const soundActive = useRef(false);

  const getPlayer = useCallback(() => {
    if (!playerRef.current) {
      const created = createAudioPlayer(require('../assets/sounds/amber_alert.mp3'));
      created.volume = 1.0;
      playerRef.current = created;
    }
    return playerRef.current;
  }, []);

  useEffect(() => () => {
    soundGeneration.current += 1;
    soundActive.current = false;
    try {
      playerRef.current?.remove();
    } catch {
      // Ignore if native player is already released.
    }
    playerRef.current = null;
  }, []);

  const enqueueAlert = useCallback((next: CitizenAlert) => {
    if (seenAlertIds.current.has(next.id)) return;
    seenAlertIds.current.add(next.id);
    setAlertQueue(queue => queue.some(item => item.id === next.id) ? queue : [...queue, next]);

    if (!next.allClear) {
      void triggerLocalEmergencyNotification({
        title: next.title,
        body: next.message,
        data: {
          kind: 'broadcast',
          broadcastId: next.id.replace('broadcast:', ''),
          category: next.category,
          warningLevel: next.warningLevel ?? 'yellow',
          routeTrigger: Boolean(next.routeTrigger),
        },
      });
      if (Platform.OS !== 'web') {
        try {
          Vibration.vibrate([0, 500, 250, 500], true);
        } catch {
          // Ignore if vibration is unavailable on device.
        }
      }
    }

    const generation = ++soundGeneration.current;
    void (async () => {
      try {
        await setAudioModeAsync({
          playsInSilentMode: true,
          interruptionMode: 'duckOthers',
          shouldRouteThroughEarpiece: false,
        });
        if (generation !== soundGeneration.current) return;
        const player = getPlayer();
        player.volume = 1.0;
        player.loop = !next.allClear;
        await player.seekTo(0);
        if (generation !== soundGeneration.current) return;
        player.play();
        soundActive.current = true;
      } catch (error) {
        soundActive.current = false;
        if (generation === soundGeneration.current) console.warn('Could not play the SENTINEL alert sound.', error);
      }
    })();
  }, [getPlayer]);
  const stopAlertSound = useCallback(() => {
    soundGeneration.current += 1;
    if (Platform.OS !== 'web') {
      try {
        Vibration.cancel();
      } catch {
        // Ignore if vibration is unavailable.
      }
    }
    if (!soundActive.current) return;
    soundActive.current = false;
    try {
      const player = playerRef.current;
      if (player) {
        player.loop = false;
        player.pause();
      }
    } catch (error) {
      console.warn('Could not stop the SENTINEL alert sound.', error);
    }
  }, []);

  const dismissAlert = () => {
    stopAlertSound();
    void clearDeliveredEmergencyNotifications();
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
        let token: string;
        if (Platform.OS === 'android') {
          token = String((await notifications.getDevicePushTokenAsync()).data);
        } else {
          const projectId = Constants.easConfig?.projectId
            ?? Constants.expoConfig?.extra?.eas?.projectId
            ?? process.env.EXPO_PUBLIC_EAS_PROJECT_ID;
          if (!projectId) {
            console.warn('iOS push notifications need EXPO_PUBLIC_EAS_PROJECT_ID or an EAS project link.');
            return;
          }
          token = (await notifications.getExpoPushTokenAsync({ projectId })).data;
        }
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
          try { playerRef.current?.pause(); } catch { /* The audio player may already be releasing. */ }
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
        try { playerRef.current?.pause(); } catch { /* The audio player may already be releasing. */ }
      }
      stopBroadcast?.();
      responseSub?.remove();
      stopAuth();
    };
  }, [user, authLoading, responderAuthorized, enqueueAlert]);

  useEffect(() => {
    if (!alert || alert.allClear) return;
    const ensureLooping = setInterval(() => {
      try {
        const player = playerRef.current;
        if (player && !player.playing) {
          player.volume = 1.0;
          player.loop = true;
          void player.seekTo(0).then(() => { player.play(); }).catch(() => undefined);
        }
      } catch {
        // Ignore if player is releasing.
      }
    }, 2000);
    return () => clearInterval(ensureLooping);
  }, [alert]);

  const alertColor = alert?.allClear ? colors.success : alert?.warningLevel ? warningColors[alert.warningLevel] : colors.danger;
  const isCritical = !alert?.allClear && (alert?.warningLevel === 'red' || alert?.warningLevel === 'orange' || alert?.routeTrigger);
  return <Modal visible={Boolean(alert)} transparent animationType="fade" statusBarTranslucent onRequestClose={() => { if (alert?.allClear) dismissAlert(); }}>
    <View style={styles.backdrop}>
      <View accessibilityViewIsModal style={[styles.dialog, { backgroundColor: colors.surface, borderColor: alertColor }]}>
        <View style={[styles.alertBanner, { backgroundColor: alertColor }]}>
          <MaterialCommunityIcons name={alert?.allClear ? 'check-decagram-outline' : 'alarm-light'} size={20} color="#FFFFFF" />
          <Text style={styles.alertBannerText}>
            {alert?.allClear ? 'ALL CLEAR · OFFICIAL NOTICE' : isCritical ? 'CRITICAL EMERGENCY ALERT' : 'SENTINEL SAFETY ALERT'}
          </Text>
        </View>
        <View style={styles.dialogBody}>
          <View style={[styles.alertIcon, { backgroundColor: `${alertColor}18` }]}>
            <MaterialCommunityIcons name={alert?.allClear ? 'check-decagram-outline' : 'alarm-light'} size={28} color={alertColor} />
          </View>
          <Text style={[styles.eyebrow, { color: alertColor }]}>
            {alert?.allClear ? 'ALL CLEAR · ' : alert?.routeTrigger ? 'EVACUATION ROUTE · ' : alert?.warningLevel ? `${alert.warningLevel.toUpperCase()} WARNING · ` : ''}
            {alert?.category.toUpperCase()}
          </Text>
          <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{alert?.title}</Text>
          <Text style={[styles.message, { color: colors.text }]}>{alert?.message}</Text>
          {!alert?.allClear && (alert?.routeTrigger || alert?.warningLevel === 'red') && (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                const id = alert?.id.replace('broadcast:', '') ?? String(Date.now());
                dismissAlert();
                router.push({ pathname: '/(tabs)/map', params: { evacuationRoute: '1', triggerId: id } });
              }}
              style={[styles.dismiss, styles.openMap, { borderColor: alertColor }]}
            >
              <MaterialCommunityIcons name="map-marker-path" size={18} color={alertColor} />
              <Text style={[styles.dismissText, { color: alertColor }]}>Open evacuation map</Text>
            </Pressable>
          )}
          {isCritical && (
            <Pressable
              accessibilityRole="button"
              onPress={() => { void Linking.openURL('tel:911'); }}
              style={[styles.dismiss, styles.openMap, { borderColor: colors.navy }]}
            >
              <MaterialCommunityIcons name="phone-alert-outline" size={18} color={colors.navy} />
              <Text style={[styles.dismissText, { color: colors.navy }]}>Call 911 emergency</Text>
            </Pressable>
          )}
          <Pressable accessibilityRole="button" onPress={dismissAlert} style={[styles.dismiss, { backgroundColor: alertColor }]}>
            <MaterialCommunityIcons name="volume-off" size={18} color="#FFFFFF" />
            <Text style={styles.dismissText}>{alert?.allClear ? 'Dismiss notice' : 'Silence & Acknowledge'}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: '#07111BD9', justifyContent: 'center', alignItems: 'center', padding: 20 },
  dialog: { width: '100%', maxWidth: 460, borderRadius: 20, borderWidth: 2, overflow: 'hidden', elevation: 24 },
  alertBanner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 10, paddingHorizontal: 16 },
  alertBannerText: { color: '#FFFFFF', fontSize: 12, fontWeight: '900', letterSpacing: 1.1 },
  dialogBody: { padding: 22, alignItems: 'center' },
  alertIcon: { width: 56, height: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  eyebrow: { fontSize: 11, fontWeight: '800', letterSpacing: 1, textAlign: 'center' },
  title: { fontSize: 20, lineHeight: 26, fontWeight: '800', textAlign: 'center', marginTop: 8 },
  message: { fontSize: 15, lineHeight: 22, textAlign: 'center', marginTop: 10, marginBottom: 20 },
  dismiss: { width: '100%', minHeight: 48, borderRadius: 12, paddingHorizontal: 20, flexDirection: 'row', gap: 8, justifyContent: 'center', alignItems: 'center' },
  openMap: { borderWidth: 1.5, backgroundColor: 'transparent', marginBottom: 10 },
  dismissText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
});
