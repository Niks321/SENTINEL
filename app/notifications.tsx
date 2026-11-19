import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Card } from '../components/Card';
import { BackButton } from '../components/BackButton';
import { ScreenHeader } from '../components/ScreenHeader';
import { isAllClearBroadcast, subscribeLatestBroadcast, type SafetyBroadcast } from '../lib/responderService';
import { isRealtimeDatabaseConfigured } from '../lib/firebase';
import { useAuth } from '../providers/AuthProvider';
import { useTheme } from '../theme';

export default function NotificationsScreen() {
  const { colors, spacing } = useTheme();
  const { user } = useAuth();
  const [alerts, setAlerts] = useState<SafetyBroadcast[]>([]);
  const [error, setError] = useState(isRealtimeDatabaseConfigured ? '' : 'Firebase Realtime Database is not configured for safety notices.');
  useEffect(() => {
    if (!isRealtimeDatabaseConfigured) return;
    return subscribeLatestBroadcast(item => { setAlerts(item ? [item] : []); setError(''); }, reason => setError(reason.message || 'Could not load safety notices.'));
  }, []);
  return <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}><ScrollView contentContainerStyle={{ padding: spacing.base, paddingBottom: 40 }}>
    <BackButton label={user ? 'Home' : 'Sign in'} onPress={() => router.replace(user ? '/(tabs)' : '/(auth)/login')} />
    <ScreenHeader title="Safety notice" subtitle="The latest announcement from your response team" right={!user ? <Pressable accessibilityRole="button" onPress={() => router.replace('/(auth)/login')} style={styles.signIn}><Text style={{ color: colors.primary, fontSize: 12, fontWeight: '800' }}>Sign in</Text></Pressable> : undefined} />
    {error ? <Card style={styles.status}><MaterialCommunityIcons name="cloud-alert-outline" size={20} color={colors.danger} /><Text style={{ color: colors.danger, flex: 1, fontSize: 12 }}>{error}</Text></Card> : null}
    {!error && !alerts.length ? <Card style={styles.status}><MaterialCommunityIcons name="bell-check-outline" size={20} color={colors.primary} /><Text style={{ color: colors.muted, flex: 1, fontSize: 13 }}>No safety notice is available yet. The latest notice will appear here while you are connected.</Text></Card> : null}
    {alerts.map(alert => { const allClear = isAllClearBroadcast(alert); const noticeColor = allClear ? colors.success : alert.warningLevel === 'red' ? colors.danger : colors.secondary; return <Card key={alert.id} style={styles.alert}>
      <View style={[styles.icon, { backgroundColor: allClear ? colors.successSurface : colors.dangerSurface }]}><MaterialCommunityIcons name={allClear ? 'check-decagram-outline' : 'alert-outline'} size={20} color={noticeColor} /></View>
      <View style={{ flex: 1 }}><Text style={[styles.category, { color: noticeColor }]}>{allClear ? 'ALL CLEAR' : alert.category.toUpperCase()} · RESPONSE TEAM</Text><Text style={[styles.title, { color: colors.text }]}>{alert.title}</Text><Text style={[styles.message, { color: colors.muted }]}>{alert.message}</Text><Text style={[styles.time, { color: colors.muted }]}>{Number.isFinite(alert.createdAt) ? new Date(alert.createdAt).toLocaleString() : 'Just published'}</Text></View>
      {!allClear && alert.category.toLowerCase().includes('evacuation') && <Pressable accessibilityRole="button" onPress={() => router.push(user ? '/(tabs)/map' : '/(auth)/login')} style={[styles.evacuationLink, { backgroundColor: colors.dangerSurface }]}><MaterialCommunityIcons name="map-marker-path" size={17} color={colors.danger} /><Text style={{ color: colors.danger, fontSize: 11, fontWeight: '800' }}>{user ? 'Open evacuation map' : 'Sign in to open map'}</Text></Pressable>}
    </Card>; })}
  </ScrollView></SafeAreaView>;
}

const styles = StyleSheet.create({ status: { flexDirection: 'row', alignItems: 'center', gap: 10 }, alert: { flexDirection: 'row', alignItems: 'flex-start', gap: 11, marginBottom: 10, flexWrap: 'wrap' }, icon: { width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' }, category: { fontSize: 9, fontWeight: '800', letterSpacing: .6 }, title: { fontSize: 15, fontWeight: '800', marginTop: 4 }, message: { fontSize: 13, lineHeight: 19, marginTop: 5 }, time: { fontSize: 10, marginTop: 8 }, signIn: { minHeight: 38, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 9, backgroundColor: '#1F4E9C12' }, evacuationLink: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 6, marginLeft: 49, paddingHorizontal: 10, borderRadius: 9 } });
