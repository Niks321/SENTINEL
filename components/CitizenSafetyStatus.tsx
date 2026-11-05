import { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { Button } from './Button';
import { subscribeCitizenSafety, updateCitizenSafety, type SafetyStatus } from '../lib/citizenSafetyService';
import { publishLiveLocation } from '../lib/liveLocationService';
import { useAuth } from '../providers/AuthProvider';
import { useTheme } from '../theme';

const choices: { value: SafetyStatus; label: string; icon: keyof typeof MaterialCommunityIcons.glyphMap }[] = [
  { value: 'safe', label: 'Safe', icon: 'check-circle-outline' },
  { value: 'needs_help', label: 'Need help', icon: 'hand-heart-outline' },
  { value: 'evacuated', label: 'Evacuated', icon: 'home-export-outline' },
  { value: 'staying_home', label: 'Staying home', icon: 'home-outline' },
];

export function CitizenSafetyStatus() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const [status, setStatus] = useState<SafetyStatus>('unknown');
  const [selected, setSelected] = useState<SafetyStatus>('unknown');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    return subscribeCitizenSafety(user.uid, value => {
      setStatus(value?.status ?? 'unknown');
      setSelected(value?.status ?? 'unknown');
      setReason(value?.reason ?? '');
    });
  }, [user]);

  const save = async () => {
    if (!user || selected === 'unknown') return;
    if (selected === 'staying_home' && !reason.trim()) { Alert.alert('Reason required', 'Add a short reason for staying at home.'); return; }
    setSaving(true);
    try {
      let permission = await Location.getForegroundPermissionsAsync();
      if (!permission.granted) permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) throw new Error('Allow location while using SENTINEL so responders can see where you are with your status.');
      const point = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      await publishLiveLocation(user.uid, { latitude: point.coords.latitude, longitude: point.coords.longitude, accuracy: point.coords.accuracy });
      await updateCitizenSafety(user.uid, selected, reason);
      Alert.alert('Status shared', 'Your safety status and current location were shared with authorized responders while SENTINEL is open.');
    }
    catch (error) { Alert.alert('Unable to update status', error instanceof Error ? error.message : 'Try again when you are online.'); }
    finally { setSaving(false); }
  };

  return <View>
    <Text style={[styles.current, { color: colors.muted }]}>Current status: <Text style={{ color: colors.text, fontWeight: '700' }}>{choices.find(item => item.value === status)?.label ?? 'Not shared'}</Text></Text>
    <View style={styles.choices}>{choices.map(item => {
      const active = selected === item.value;
      return <Pressable key={item.value} accessibilityRole="button" accessibilityState={{ selected: active }} onPress={() => setSelected(item.value)} style={[styles.choice, { backgroundColor: active ? colors.blueSurface : colors.surface, borderColor: active ? colors.primary : colors.border }]}><MaterialCommunityIcons name={item.icon} size={17} color={active ? colors.primary : colors.muted} /><Text style={{ fontSize: 11, color: active ? colors.primary : colors.text, fontWeight: active ? '700' : '600' }}>{item.label}</Text></Pressable>;
    })}</View>
    {selected === 'staying_home' && <TextInput value={reason} onChangeText={setReason} placeholder="Reason (required)" placeholderTextColor={colors.muted} multiline style={[styles.reason, { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text }]} />}
    <Button title={saving ? 'Saving status…' : 'Share status'} onPress={() => void save()} loading={saving} style={{ marginTop: 12 }} />
    <Text style={[styles.privacy, { color: colors.muted }]}>Sharing status also sends your current GPS location to authorized responders while SENTINEL is open.</Text>
  </View>;
}

const styles = StyleSheet.create({
  current: { fontSize: 12, marginBottom: 10 }, choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, choice: { minHeight: 46, borderWidth: 1, borderRadius: 9, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 6 }, reason: { minHeight: 78, borderWidth: 1, borderRadius: 9, padding: 11, marginTop: 10, textAlignVertical: 'top' }, privacy: { fontSize: 11, lineHeight: 16, marginTop: 8 },
});
