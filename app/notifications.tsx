import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Card } from '../components/Card';
import { ScreenHeader } from '../components/ScreenHeader';
import { subscribeSafetyBroadcasts, type SafetyBroadcast } from '../lib/responderService';
import { isRealtimeDatabaseConfigured } from '../lib/firebase';
import { useTheme } from '../theme';

export default function NotificationsScreen() {
  const { colors, spacing } = useTheme();
  const [alerts, setAlerts] = useState<SafetyBroadcast[]>([]);
  const [error, setError] = useState(isRealtimeDatabaseConfigured ? '' : 'Firebase Realtime Database is not configured for safety notices.');
  useEffect(() => {
    if (!isRealtimeDatabaseConfigured) return;
    return subscribeSafetyBroadcasts(items => { setAlerts(items); setError(''); }, reason => setError(reason.message || 'Could not load safety notices.'));
  }, []);
  return <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}><ScrollView contentContainerStyle={{ padding: spacing.base, paddingBottom: 40 }}>
    <ScreenHeader title="Safety notices" subtitle="Live announcements from your response team" right={<Pressable accessibilityRole="button" accessibilityLabel="Message response team" onPress={() => router.push('/(tabs)/messages')} style={[styles.chatButton, { backgroundColor: colors.primary }]}><MaterialCommunityIcons name="message-text-outline" size={19} color="#fff" /></Pressable>} />
    {error ? <Card style={styles.status}><MaterialCommunityIcons name="cloud-alert-outline" size={20} color={colors.danger} /><Text style={{ color: colors.danger, flex: 1, fontSize: 12 }}>{error}</Text></Card> : null}
    {!error && !alerts.length ? <Card style={styles.status}><MaterialCommunityIcons name="bell-check-outline" size={20} color={colors.primary} /><Text style={{ color: colors.muted, flex: 1, fontSize: 13 }}>No safety notices have been published yet. New notices will appear here while you are connected.</Text></Card> : null}
    {alerts.map(alert => <Card key={alert.id} style={styles.alert}>
      <View style={[styles.icon, { backgroundColor: colors.dangerSurface }]}><MaterialCommunityIcons name="alert-outline" size={20} color={colors.danger} /></View>
      <View style={{ flex: 1 }}><Text style={[styles.category, { color: colors.secondary }]}>{alert.category.toUpperCase()} · RESPONSE TEAM</Text><Text style={[styles.title, { color: colors.text }]}>{alert.title}</Text><Text style={[styles.message, { color: colors.muted }]}>{alert.message}</Text><Text style={[styles.time, { color: colors.muted }]}>{Number.isFinite(alert.createdAt) ? new Date(alert.createdAt).toLocaleString() : 'Just published'}</Text></View>
      {alert.category.toLowerCase().includes('evacuation') && <Pressable accessibilityRole="button" onPress={() => router.push('/(tabs)/map')} style={[styles.evacuationLink, { backgroundColor: colors.dangerSurface }]}><MaterialCommunityIcons name="map-marker-path" size={17} color={colors.danger} /><Text style={{ color: colors.danger, fontSize: 11, fontWeight: '800' }}>Open evacuation map</Text></Pressable>}
    </Card>)}
  </ScrollView></SafeAreaView>;
}

const styles = StyleSheet.create({ chatButton: { width: 42, height: 42, borderRadius: 10, alignItems: 'center', justifyContent: 'center' }, status: { flexDirection: 'row', alignItems: 'center', gap: 10 }, alert: { flexDirection: 'row', alignItems: 'flex-start', gap: 11, marginBottom: 10, flexWrap: 'wrap' }, icon: { width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' }, category: { fontSize: 9, fontWeight: '800', letterSpacing: .6 }, title: { fontSize: 15, fontWeight: '800', marginTop: 4 }, message: { fontSize: 13, lineHeight: 19, marginTop: 5 }, time: { fontSize: 10, marginTop: 8 }, evacuationLink: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 6, marginLeft: 49, paddingHorizontal: 10, borderRadius: 9 } });
