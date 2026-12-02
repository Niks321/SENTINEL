import { useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Card } from '../components/Card';
import { BackButton } from '../components/BackButton';
import { ScreenHeader } from '../components/ScreenHeader';
import {
  isAllClearBroadcast,
  subscribeActiveWarning,
  subscribeCitizenDistress,
  subscribeLatestBroadcast,
  type ActiveWarning,
  type DistressStatus,
  type SafetyBroadcast,
} from '../lib/responderService';
import { isRealtimeDatabaseConfigured } from '../lib/firebase';
import { dismissNotificationId, getDismissedNotificationIdsSnapshot, subscribeDismissedNotifications } from '../lib/dismissedNotifications';
import { useAuth } from '../providers/AuthProvider';
import { useTheme } from '../theme';

type CitizenDistressState = {
  signalId: string;
  status: DistressStatus;
  message: string;
  updatedAt: number;
} | null;

export default function NotificationsScreen() {
  const { colors, spacing } = useTheme();
  const { user } = useAuth();
  const [warning, setWarning] = useState<ActiveWarning | null>(null);
  const [latestBroadcast, setLatestBroadcast] = useState<SafetyBroadcast | null>(null);
  const [distressNotice, setDistressNotice] = useState<CitizenDistressState>(null);
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(() => getDismissedNotificationIdsSnapshot());
  const [error, setError] = useState(
    isRealtimeDatabaseConfigured ? '' : 'Firebase Realtime Database is not configured for safety notices.',
  );

  useEffect(() => subscribeDismissedNotifications(() => {
    setDismissedIds(new Set(getDismissedNotificationIdsSnapshot()));
  }), []);

  useEffect(() => {
    if (!isRealtimeDatabaseConfigured) return;
    const stopBroadcast = subscribeLatestBroadcast(
      item => {
        setLatestBroadcast(item);
        setError('');
      },
      reason => setError(reason.message || 'Could not load safety notices.'),
    );
    const stopWarning = subscribeActiveWarning(
      value => setWarning(value),
      () => undefined,
    );
    return () => {
      stopBroadcast();
      stopWarning();
    };
  }, []);

  useEffect(() => {
    if (!isRealtimeDatabaseConfigured || !user) return;
    return subscribeCitizenDistress(
      user.uid,
      value => setDistressNotice(value),
      () => setDistressNotice(null),
    );
  }, [user]);

  const distressKey = distressNotice ? `distress:${distressNotice.signalId}:${distressNotice.status}` : '';
  const warningKey = warning && warning.warningLevel !== 'none' ? `warning:${warning.broadcastId || warning.updatedAt}` : '';
  const broadcastKey = latestBroadcast ? `broadcast:${latestBroadcast.id}` : '';
  const showDistress = Boolean(distressNotice && !dismissedIds.has(distressKey));
  const showActiveWarning = Boolean(warning && warning.warningLevel !== 'none' && !dismissedIds.has(warningKey));
  const broadcastMatchesWarning = Boolean(
    latestBroadcast && warning && warning.warningLevel !== 'none' && warning.broadcastId === latestBroadcast.id,
  );
  const showBroadcast = Boolean(
    latestBroadcast && !broadcastMatchesWarning && !dismissedIds.has(broadcastKey),
  );
  const hasAny = showDistress || showActiveWarning || showBroadcast;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView contentContainerStyle={[styles.scrollContent, { padding: spacing.base }]}>
        <View style={styles.pageContainer}>
          <BackButton label={user ? 'Dashboard' : 'Sign in'} onPress={() => router.replace(user ? '/(tabs)' : '/(auth)/login')} />
          <ScreenHeader
            title="Notifications"
            subtitle="All emergency alerts, warnings, and distress updates"
            right={
              !user ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.replace('/(auth)/login')}
                  style={styles.signIn}
                >
                  <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '800' }}>Sign in</Text>
                </Pressable>
              ) : undefined
            }
          />

          {error ? (
            <Card style={styles.statusCard}>
              <MaterialCommunityIcons name="cloud-alert-outline" size={20} color={colors.danger} />
              <Text style={{ color: colors.danger, flex: 1, fontSize: 12 }}>{error}</Text>
            </Card>
          ) : null}

          {!error && !hasAny ? (
            <Card style={styles.statusCard}>
              <MaterialCommunityIcons name="bell-check-outline" size={22} color={colors.primary} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.emptyTitle, { color: colors.text }]}>All caught up</Text>
                <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>
                  No active warnings, broadcasts, or distress updates right now.
                </Text>
              </View>
            </Card>
          ) : null}

          {/* 1. Citizen Distress Signal Update */}
          {showDistress && distressNotice ? (
            <Card
              style={[
                styles.alertCard,
                {
                  borderColor: distressNotice.status === 'resolved' ? colors.success : colors.secondary,
                  backgroundColor: distressNotice.status === 'resolved' ? colors.successSurface : colors.dangerSurface,
                  borderWidth: 1.5,
                },
              ]}
            >
              <View style={styles.alertRow}>
                <View
                  style={[
                    styles.icon,
                    { backgroundColor: distressNotice.status === 'resolved' ? colors.success : colors.secondary },
                  ]}
                >
                  <MaterialCommunityIcons
                    name={distressNotice.status === 'resolved' ? 'check-circle-outline' : 'alarm-light-outline'}
                    size={20}
                    color="#FFFFFF"
                  />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text
                    style={[
                      styles.category,
                      { color: distressNotice.status === 'resolved' ? colors.success : colors.secondary },
                    ]}
                  >
                    {`DISTRESS REQUEST · ${(distressNotice.status ?? 'unassigned').replace(/_/g, ' ').toUpperCase()}`}
                  </Text>
                  <Text style={[styles.title, { color: colors.text }]}>
                    {distressNotice.status === 'resolved' ? 'Distress request resolved' : 'Emergency response update'}
                  </Text>
                  <Text style={[styles.message, { color: colors.text }]}>
                    {(distressNotice.message ?? '').replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, 'MDRRMO Response Team')}
                  </Text>
                  <Text style={[styles.time, { color: colors.muted }]}>
                    {distressNotice.updatedAt ? new Date(distressNotice.updatedAt).toLocaleString() : 'Just now'}
                  </Text>
                </View>
                {distressNotice.status === 'resolved' ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => { void dismissNotificationId(distressKey); }}
                    style={{ padding: 4 }}
                  >
                    <MaterialCommunityIcons name="close" size={18} color={colors.muted} />
                  </Pressable>
                ) : null}
              </View>
              {distressNotice.status !== 'resolved' ? (
                <View style={styles.actionsRow}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => { void Linking.openURL('tel:911'); }}
                    style={[styles.actionBtn, { backgroundColor: colors.secondary }]}
                  >
                    <MaterialCommunityIcons name="phone-alert-outline" size={15} color={colors.navy} />
                    <Text style={[styles.actionBtnText, { color: colors.navy }]}>Call 911</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => router.push('/(tabs)/communication')}
                    style={[styles.actionBtn, styles.actionBtnOutline, { borderColor: colors.navy }]}
                  >
                    <MaterialCommunityIcons name="phone-in-talk-outline" size={15} color={colors.navy} />
                    <Text style={[styles.actionBtnText, { color: colors.navy }]}>Hotlines</Text>
                  </Pressable>
                </View>
              ) : null}
            </Card>
          ) : null}

          {/* 2. Active Safety Warning */}
          {showActiveWarning && warning ? (
            <Card style={[styles.alertCard, { borderColor: colors.secondary, borderWidth: 1.5 }]}>
              <View style={styles.alertRow}>
                <View style={[styles.icon, { backgroundColor: colors.dangerSurface }]}>
                  <MaterialCommunityIcons name="alert-outline" size={20} color={colors.secondary} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.category, { color: colors.secondary }]}>
                    {`${warning.warningLevel.toUpperCase()} WARNING · ${warning.disasterType.toUpperCase()}`}
                  </Text>
                  <Text style={[styles.title, { color: colors.text }]}>{warning.title}</Text>
                  <Text style={[styles.message, { color: colors.muted }]}>{warning.message}</Text>
                  <Text style={[styles.time, { color: colors.muted }]}>
                    {warning.updatedAt ? new Date(warning.updatedAt).toLocaleString() : 'Active now'}
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => { void dismissNotificationId(warningKey); }}
                  style={{ padding: 4 }}
                >
                  <MaterialCommunityIcons name="close" size={18} color={colors.muted} />
                </Pressable>
              </View>
              {warning.warningLevel === 'red' || warning.warningLevel === 'orange' ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push(user ? '/(tabs)/map' : '/(auth)/login')}
                  style={[styles.actionBtn, { backgroundColor: colors.navy, alignSelf: 'flex-start' }]}
                >
                  <MaterialCommunityIcons name="map-marker-path" size={16} color="#FFFFFF" />
                  <Text style={[styles.actionBtnText, { color: '#FFFFFF' }]}>
                    {user ? 'Open safety map' : 'Sign in to open map'}
                  </Text>
                </Pressable>
              ) : null}
            </Card>
          ) : null}

          {/* 3. Latest Broadcast / All Clear */}
          {showBroadcast && latestBroadcast ? (
            <Card style={styles.alertCard}>
              <View style={styles.alertRow}>
                <View
                  style={[
                    styles.icon,
                    {
                      backgroundColor: isAllClearBroadcast(latestBroadcast)
                        ? colors.successSurface
                        : colors.dangerSurface,
                    },
                  ]}
                >
                  <MaterialCommunityIcons
                    name={isAllClearBroadcast(latestBroadcast) ? 'check-decagram-outline' : 'bullhorn-outline'}
                    size={20}
                    color={isAllClearBroadcast(latestBroadcast) ? colors.success : colors.secondary}
                  />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text
                    style={[
                      styles.category,
                      {
                        color: isAllClearBroadcast(latestBroadcast)
                          ? colors.success
                          : colors.secondary,
                      },
                    ]}
                  >
                    {`${isAllClearBroadcast(latestBroadcast) ? 'ALL CLEAR' : latestBroadcast.category.toUpperCase()} · RESPONSE TEAM`}
                  </Text>
                  <Text style={[styles.title, { color: colors.text }]}>{latestBroadcast.title}</Text>
                  <Text style={[styles.message, { color: colors.muted }]}>{latestBroadcast.message}</Text>
                  <Text style={[styles.time, { color: colors.muted }]}>
                    {Number.isFinite(latestBroadcast.createdAt)
                      ? new Date(latestBroadcast.createdAt).toLocaleString()
                      : 'Just published'}
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => { void dismissNotificationId(broadcastKey); }}
                  style={{ padding: 4 }}
                >
                  <MaterialCommunityIcons name="close" size={18} color={colors.muted} />
                </Pressable>
              </View>
            </Card>
          ) : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  scrollContent: { paddingBottom: 40 },
  pageContainer: { width: '100%', maxWidth: 760, alignSelf: 'center' },
  statusCard: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  emptyTitle: { fontSize: 15, fontWeight: '800' },
  alertCard: { gap: 12, marginBottom: 12 },
  alertRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  icon: { width: 40, height: 40, borderRadius: 11, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  category: { fontSize: 10, fontWeight: '900', letterSpacing: 0.7 },
  title: { fontSize: 15, fontWeight: '800', marginTop: 3 },
  message: { fontSize: 13, lineHeight: 19, marginTop: 4 },
  time: { fontSize: 11, marginTop: 6 },
  signIn: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 9, backgroundColor: '#FFFFFF20' },
  actionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  actionBtn: { minHeight: 38, borderRadius: 10, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 6 },
  actionBtnOutline: { borderWidth: 1, backgroundColor: 'transparent' },
  actionBtnText: { fontSize: 12, fontWeight: '800' },
});
