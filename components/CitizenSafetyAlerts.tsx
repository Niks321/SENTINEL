import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Card } from './Card';
import { isAllClearBroadcast, subscribeActiveWarning, subscribeLatestBroadcast, type ActiveWarning, type SafetyBroadcast, type WarningLevel } from '../lib/responderService';
import { useTheme } from '../theme';

export function CitizenSafetyAlerts() {
  const { colors } = useTheme();
  const [warning, setWarning] = useState<ActiveWarning | null>(null);
  const [latestBroadcast, setLatestBroadcast] = useState<SafetyBroadcast | null>(null);
  const [dismissedClearId, setDismissedClearId] = useState('');
  useEffect(() => {
    try { return subscribeActiveWarning(setWarning, () => setWarning(null)); }
    catch { return undefined; }
  }, []);
  useEffect(() => {
    try { return subscribeLatestBroadcast(setLatestBroadcast, () => setLatestBroadcast(null)); }
    catch { return undefined; }
  }, []);
  // Broadcast history includes route requests and previously cleared warnings.
  // Only the active state should appear as a current warning on the dashboard.
  if (!warning || warning.warningLevel === 'none') {
    if (!latestBroadcast || !isAllClearBroadcast(latestBroadcast) || dismissedClearId === latestBroadcast.id) return null;
    return <Card style={styles.card}>
      <View style={[styles.icon, { backgroundColor: colors.successSurface }]}><MaterialCommunityIcons name="check-decagram-outline" size={20} color={colors.success} /></View>
      <View style={{ flex: 1 }}><Text style={[styles.eyebrow, { color: colors.success }]}>ALL CLEAR · RESPONSE TEAM</Text><Text style={[styles.title, { color: colors.text }]}>{latestBroadcast.title}</Text><Text style={[styles.message, { color: colors.muted }]}>{latestBroadcast.message}</Text></View>
      <Pressable accessibilityRole="button" accessibilityLabel="Dismiss all-clear notice" onPress={() => setDismissedClearId(latestBroadcast.id)} style={{ padding: 4, alignSelf: 'flex-start' }}>
        <MaterialCommunityIcons name="close" size={18} color={colors.muted} />
      </Pressable>
    </Card>;
  }
  const levelColor: Record<WarningLevel, string> = { yellow: '#B88900', orange: '#D96712', red: '#D32F2F' };
  const color = levelColor[warning.warningLevel];
  return <Card style={styles.card}>
    <View style={[styles.icon, { backgroundColor: `${color}20` }]}><MaterialCommunityIcons name="alert-outline" size={20} color={color} /></View>
    <View style={{ flex: 1 }}><Text style={[styles.eyebrow, { color }]}>{warning.warningLevel.toUpperCase()} WARNING · {warning.disasterType.toUpperCase()}</Text><Text style={[styles.title, { color: colors.text }]}>{warning.title}</Text><Text style={[styles.message, { color: colors.muted }]}>{warning.message}</Text></View>
  </Card>;
}

const styles = StyleSheet.create({ card: { flexDirection: 'row', gap: 10, marginBottom: 10 }, icon: { width: 38, height: 38, borderRadius: 9, alignItems: 'center', justifyContent: 'center' }, eyebrow: { fontSize: 9, fontWeight: '800', letterSpacing: .5 }, title: { fontSize: 13, fontWeight: '800', marginTop: 3 }, message: { fontSize: 12, lineHeight: 17, marginTop: 3 } });
