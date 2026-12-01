import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, Vibration, View } from 'react-native';
import { router } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { useAuth } from '../providers/AuthProvider';
import { updateDistressSignalStatus, type CitizenRecord, type DistressReport } from '../lib/responderService';
import { triggerLocalEmergencyNotification } from '../lib/notifications';
import { useTheme } from '../theme';

type Props = {
  signals: DistressReport[];
  citizens: CitizenRecord[];
};

export function ResponderDistressMonitor({ signals, citizens }: Props) {
  const { colors } = useTheme();
  const { user } = useAuth();
  const playerRef = useRef<AudioPlayer | null>(null);
  const initializedRef = useRef(false);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const soundActiveRef = useRef(false);
  const [alertQueue, setAlertQueue] = useState<DistressReport[]>([]);
  const [updating, setUpdating] = useState(false);

  const getPlayer = useCallback(() => {
    if (!playerRef.current) {
      const created = createAudioPlayer(require('../assets/sounds/amber_alert.mp3'));
      created.volume = 1.0;
      playerRef.current = created;
    }
    return playerRef.current;
  }, []);

  const stopSound = useCallback(() => {
    if (Platform.OS !== 'web') {
      try { Vibration.cancel(); } catch { /* Ignore if unsupported. */ }
    }
    if (!soundActiveRef.current) return;
    soundActiveRef.current = false;
    try {
      const player = playerRef.current;
      if (player) {
        player.loop = false;
        player.pause();
      }
    } catch {
      // Ignore if player is releasing.
    }
  }, []);

  useEffect(() => () => {
    stopSound();
    try { playerRef.current?.remove(); } catch { /* Ignore */ }
    playerRef.current = null;
  }, [stopSound]);

  useEffect(() => {
    if (!alertQueue.length) return;
    const timer = setInterval(() => {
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
    return () => clearInterval(timer);
  }, [alertQueue.length]);

  useEffect(() => {
    if (!initializedRef.current) {
      if (signals.length > 0) {
        signals.forEach(item => seenIdsRef.current.add(item.signalId));
        initializedRef.current = true;
      } else {
        // Mark initialized after initial empty mount so subsequent incoming signals trigger alerts.
        const timer = setTimeout(() => { initializedRef.current = true; }, 1200);
        return () => clearTimeout(timer);
      }
      return;
    }

    const incoming = signals.filter(
      item => item.status === 'unassigned' && !seenIdsRef.current.has(item.signalId),
    );
    if (!incoming.length) return;

    incoming.forEach(item => seenIdsRef.current.add(item.signalId));
    setAlertQueue(prev => [...incoming, ...prev.filter(q => !incoming.some(i => i.signalId === q.signalId))]);

    const first = incoming[0];
    const citizen = citizens.find(c => c.uid === first.userId);
    const senderLabel = citizen?.fullName || first.name || first.email || first.userId;

    void triggerLocalEmergencyNotification({
      title: `DISTRESS SIGNAL: ${senderLabel}`,
      body: `${first.needType || 'General emergency'} at ${first.latitude.toFixed(5)}, ${first.longitude.toFixed(5)}`,
      data: { kind: 'responder-distress', signalId: first.signalId },
    });

    if (Platform.OS !== 'web') {
      try { Vibration.vibrate([0, 450, 200, 450], true); } catch { /* Ignore */ }
    }

    void (async () => {
      try {
        await setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'duckOthers', shouldRouteThroughEarpiece: false });
        const player = getPlayer();
        player.volume = 1.0;
        player.loop = true;
        await player.seekTo(0);
        player.play();
        soundActiveRef.current = true;
      } catch {
        soundActiveRef.current = false;
      }
    })();
  }, [signals, citizens, getPlayer]);

  const activeAlert = alertQueue[0] ?? null;
  if (!activeAlert) return null;

  const citizen = citizens.find(c => c.uid === activeAlert.userId);
  const displayName = citizen?.fullName || activeAlert.name || activeAlert.email || activeAlert.userId;
  const receivedAt = activeAlert.createdAt ? new Date(activeAlert.createdAt).toLocaleString() : 'Just now';

  const dismissCurrent = () => {
    stopSound();
    setAlertQueue(prev => prev.slice(1));
  };

  const handleAcknowledge = async () => {
    if (!user || updating) return;
    setUpdating(true);
    try {
      await updateDistressSignalStatus(activeAlert, 'acknowledged', user);
      dismissCurrent();
    } finally {
      setUpdating(false);
    }
  };

  const handleViewLocation = () => {
    const id = activeAlert.signalId;
    dismissCurrent();
    router.push({ pathname: '/(responder)/map', params: { focusSignalId: id } });
  };

  return (
    <View accessibilityRole="alert" style={[styles.banner, { backgroundColor: colors.navy, borderColor: colors.secondary }]}>
      <View style={[styles.badgeRow]}>
        <View style={[styles.pulseBadge, { backgroundColor: colors.secondary }]}>
          <MaterialCommunityIcons name="alarm-light" size={16} color={colors.navy} />
          <Text style={[styles.pulseText, { color: colors.navy }]}>INCOMING DISTRESS SIGNAL</Text>
        </View>
        {alertQueue.length > 1 && (
          <Text style={styles.queueCount}>+{alertQueue.length - 1} more</Text>
        )}
      </View>

      <Text style={styles.name}>{displayName}</Text>
      <Text style={styles.meta}>
        {(activeAlert.needType || 'General emergency')} · {activeAlert.latitude.toFixed(5)}, {activeAlert.longitude.toFixed(5)} · {receivedAt}
      </Text>
      {activeAlert.details ? <Text numberOfLines={2} style={styles.details}>{activeAlert.details}</Text> : null}

      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          disabled={updating}
          onPress={() => { void handleAcknowledge(); }}
          style={[styles.btn, { backgroundColor: colors.secondary, opacity: updating ? 0.65 : 1 }]}
        >
          <MaterialCommunityIcons name="check-bold" size={15} color={colors.navy} />
          <Text style={[styles.btnTextDark, { color: colors.navy }]}>{updating ? 'Updating…' : 'Acknowledge'}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={handleViewLocation}
          style={[styles.btn, styles.btnOutline]}
        >
          <MaterialCommunityIcons name="map-marker-radius" size={15} color="#FFFFFF" />
          <Text style={styles.btnTextLight}>View location</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={dismissCurrent}
          style={[styles.btn, styles.btnMuted]}
        >
          <MaterialCommunityIcons name="volume-off" size={15} color="#D5DFE8" />
          <Text style={styles.btnTextMuted}>Silence</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    margin: 12,
    marginBottom: 4,
    borderRadius: 16,
    borderWidth: 2,
    padding: 14,
    gap: 6,
    elevation: 10,
    shadowColor: '#16324F',
    shadowOpacity: 0.18,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
  },
  badgeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pulseBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  pulseText: { fontSize: 10, fontWeight: '900', letterSpacing: 0.8 },
  queueCount: { color: '#FFD2B8', fontSize: 11, fontWeight: '800' },
  name: { color: '#FFFFFF', fontSize: 16, fontWeight: '800', marginTop: 2 },
  meta: { color: '#D5DFE8', fontSize: 12, lineHeight: 17 },
  details: { color: '#FFFFFF', fontSize: 12, fontStyle: 'italic', opacity: 0.92 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 },
  btn: { minHeight: 38, borderRadius: 10, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 6 },
  btnOutline: { borderWidth: 1, borderColor: '#FFFFFF55', backgroundColor: '#FFFFFF14' },
  btnMuted: { backgroundColor: '#FFFFFF0D' },
  btnTextDark: { fontSize: 12, fontWeight: '800' },
  btnTextLight: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  btnTextMuted: { color: '#D5DFE8', fontSize: 12, fontWeight: '700' },
});
