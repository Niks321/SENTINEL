import { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, TextInput, Vibration, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { sendDistressSignal } from '../lib/distressService';
import { triggerLocalEmergencyNotification } from '../lib/notifications';
import { buildCitizenSosSmsBody, openSmsComposer, resolveMdrrmoSmsNumber } from '../lib/smsAlertService';
import { useDeviceLocation } from '../hooks/useDeviceLocation';
import { useAuth } from '../providers/AuthProvider';
import { useTheme } from '../theme';

const needTypes = ['General emergency', 'Medical help', 'Rescue or trapped', 'Evacuation assistance', 'Fire', 'Safety or security', 'Other'];

async function getCurrentOrLastLocation(): Promise<Location.LocationObject> {
  const timeoutPromise = new Promise<never>((_, reject) => {
    setTimeout(() => reject(new Error('GPS timed out')), 10_000);
  });
  try {
    return await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      timeoutPromise,
    ]);
  } catch {
    const lastKnown = await Location.getLastKnownPositionAsync();
    if (lastKnown) return lastKnown;
    return await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low });
  }
}

export function DistressSignalButton() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const { location, municipalityName } = useDeviceLocation();
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [needType, setNeedType] = useState(needTypes[0]);
  const [details, setDetails] = useState('');
  const [showNeeds, setShowNeeds] = useState(false);

  const send = async () => {
    if (!user || sending) return;
    setSending(true);
    setFeedback('');
    try {
      let permission = await Location.getForegroundPermissionsAsync();
      if (!permission.granted) permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) {
        throw new Error('Location access is needed to include your GPS position. Enable location access in Settings, or call 911 now.');
      }
      const point = await getCurrentOrLastLocation();
      const signal = await sendDistressSignal(user, {
        latitude: point.coords.latitude,
        longitude: point.coords.longitude,
        accuracy: typeof point.coords.accuracy === 'number' && Number.isFinite(point.coords.accuracy) ? point.coords.accuracy : -1,
        needType,
        details,
      });
      const gpsNote = signal.accuracyKnown
        ? `Your GPS estimate has about ${Math.round(signal.accuracyMeters)} m of uncertainty.`
        : 'GPS accuracy could not be reported; the coordinates are marked as accuracy unknown.';
      if (Platform.OS !== 'web') {
        try {
          Vibration.vibrate([0, 250, 120, 250], false);
        } catch {
          // Ignore if vibration is unavailable.
        }
      }
      void triggerLocalEmergencyNotification({
        title: 'SENTINEL Distress Signal Active',
        body: `Your ${needType.toLowerCase()} request was sent to responders. Keep your phone available or call 911 for immediate danger.`,
        data: { kind: 'distress', signalId: signal.signalId },
      });
      setFeedback(`${signal.statusSynced ? 'Distress signal sent to the response queue.' : 'Distress signal saved for responders, but your status confirmation could not sync. Do not send it again yet.'} ${gpsNote} Keep your phone available. Call 911 for immediate danger.`);
    } catch (error) {
      setFeedback(error instanceof Error ? `Signal not sent: ${error.message}` : 'Signal not sent. Try again or call 911 for immediate help.');
    } finally {
      setSending(false);
    }
  };

  const sendViaSms = async () => {
    setFeedback('');
    try {
      let coords = location?.coords;
      if (!coords) {
        const perm = await Location.getForegroundPermissionsAsync();
        if (perm.granted) {
          const fallbackPoint = await getCurrentOrLastLocation().catch(() => null);
          coords = fallbackPoint?.coords;
        }
      }
      const smsNumber = resolveMdrrmoSmsNumber(municipalityName);
      const body = buildCitizenSosSmsBody({
        name: user?.displayName || user?.email,
        needType,
        latitude: coords?.latitude ?? null,
        longitude: coords?.longitude ?? null,
        accuracyMeters: coords?.accuracy ?? null,
        details,
      });
      await openSmsComposer(smsNumber, body);
      setFeedback(`Opened SMS app to ${smsNumber} with your GPS SOS. Tap Send in your SMS app (works without mobile data).`);
    } catch (error) {
      setFeedback(error instanceof Error ? `SMS not opened: ${error.message}` : 'Could not open SMS composer. Dial 911.');
    }
  };

  return <>
    <Text style={[styles.fieldLabel, { color: colors.text }]}>What kind of help do you need?</Text>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: showNeeds }} onPress={() => setShowNeeds(value => !value)} style={[styles.needSelect, { borderColor: colors.border, backgroundColor: colors.surface }]}><MaterialCommunityIcons name="hand-heart-outline" size={18} color={colors.danger} /><Text style={{ flex: 1, color: colors.text, fontSize: 12, fontWeight: '700' }}>{needType}</Text><MaterialCommunityIcons name={showNeeds ? 'chevron-up' : 'chevron-down'} size={19} color={colors.muted} /></Pressable>
    {showNeeds && <View style={[styles.needMenu, { backgroundColor: colors.surface, borderColor: colors.border }]}>{needTypes.map(item => <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected: item === needType }} onPress={() => { setNeedType(item); setShowNeeds(false); }} style={[styles.needOption, item === needType && { backgroundColor: colors.dangerSurface }]}><Text style={{ color: colors.text, fontSize: 12 }}>{item}</Text>{item === needType && <MaterialCommunityIcons name="check" size={17} color={colors.danger} />}</Pressable>)}</View>}
    <TextInput value={details} onChangeText={setDetails} maxLength={500} placeholder="Optional note for responders" placeholderTextColor={colors.muted} style={[styles.details, { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text }]} />
    <Pressable accessibilityRole="button" accessibilityLabel="Send distress signal with current location" disabled={!user || sending} onPress={() => void send()} style={({ pressed }) => [styles.action, { backgroundColor: colors.dangerSurface, borderColor: colors.danger, opacity: pressed || sending ? 0.78 : 1 }]}>
      <View style={[styles.icon, { backgroundColor: colors.danger }]}>{sending ? <ActivityIndicator color="#FFFFFF" /> : <MaterialCommunityIcons name="signal-variant" size={22} color="#FFFFFF" />}</View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.title, { color: colors.danger }]}>{sending ? 'Sending distress signal…' : 'Send distress signal'}</Text>
        <Text style={[styles.copy, { color: colors.text }]}>Send your GPS location to Firebase, including its reported accuracy.</Text>
      </View>
      {!sending && <MaterialCommunityIcons name="chevron-right" size={21} color={colors.danger} />}
    </Pressable>
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Send offline SOS via SMS"
      onPress={() => void sendViaSms()}
      style={({ pressed }) => [styles.smsAction, { borderColor: colors.navy, backgroundColor: colors.surface, opacity: pressed ? 0.8 : 1 }]}
    >
      <MaterialCommunityIcons name="message-alert-outline" size={18} color={colors.navy} />
      <Text style={[styles.smsActionText, { color: colors.navy }]}>No internet? Send SOS via SMS</Text>
    </Pressable>
    <Text style={[styles.note, { color: feedback.startsWith('Signal not sent') || feedback.startsWith('SMS not opened') ? colors.danger : feedback ? colors.success : colors.muted }]}>{feedback || 'Your current GPS location will be shared with the response team. Use SMS if you have no internet connection.'}</Text>
  </>;
}

const styles = StyleSheet.create({
  fieldLabel: { fontSize: 12, fontWeight: '700', marginTop: 12, marginBottom: 6 }, needSelect: { minHeight: 44, borderWidth: 1, borderRadius: 9, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 8 }, needMenu: { borderWidth: 1, borderRadius: 9, marginTop: 4, overflow: 'hidden' }, needOption: { minHeight: 40, paddingHorizontal: 11, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, details: { minHeight: 44, borderWidth: 1, borderRadius: 9, paddingHorizontal: 10, marginVertical: 8, fontSize: 12 },
  action: { minHeight: 84, borderRadius: 12, borderWidth: 1, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 11 },
  smsAction: { minHeight: 44, borderRadius: 10, borderWidth: 1, marginTop: 8, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  smsActionText: { fontSize: 12, fontWeight: '800' },
  icon: { width: 44, height: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 15, fontWeight: '700' },
  copy: { fontSize: 12, lineHeight: 17, marginTop: 4 },
  note: { fontSize: 11, lineHeight: 16, marginTop: 7, marginHorizontal: 2 },
});
