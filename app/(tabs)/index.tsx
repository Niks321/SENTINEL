import { useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Card } from '../../components/Card';
import { CitizenSafetyStatus } from '../../components/CitizenSafetyStatus';
import { DistressSignalButton } from '../../components/DistressSignalButton';
import { SectionTitle } from '../../components/SectionTitle';
import { useAuth } from '../../providers/AuthProvider';
import { useTheme } from '../../theme';
import { useDeviceLocation } from '../../hooks/useDeviceLocation';
import { useWeather } from '../../hooks/useWeather';
import { subscribeActiveWarning, subscribeCitizenDistress, subscribeLatestBroadcast } from '../../lib/responderService';
import { getDismissedNotificationIdsSnapshot, subscribeDismissedNotifications } from '../../lib/dismissedNotifications';

export default function DashboardScreen() {
  const { colors, spacing } = useTheme();
  const { user } = useAuth();
  const { width } = useWindowDimensions();
  const greetingName = user?.displayName?.split(' ')[0] || user?.email?.split('@')[0] || 'Citizen';
  const { location, placeName } = useDeviceLocation();
  const { weather, isLoading } = useWeather(location?.coords.latitude, location?.coords.longitude);
  const rainChance = weather?.forecast[0]?.rainChance;
  const weatherTitle = weather?.rainTiming || weather?.current || (isLoading ? 'Checking local weather' : 'Weather update unavailable');
  const isWide = width >= 920;
  const [warningId, setWarningId] = useState('');
  const [broadcastId, setBroadcastId] = useState('');
  const [distressKey, setDistressKey] = useState('');
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(() => getDismissedNotificationIdsSnapshot());

  useEffect(() => subscribeDismissedNotifications(() => {
    setDismissedIds(new Set(getDismissedNotificationIdsSnapshot()));
  }), []);

  useEffect(() => {
    try {
      const stopWarning = subscribeActiveWarning(
        w => setWarningId(w && w.warningLevel !== 'none' ? `warning:${w.broadcastId || w.updatedAt}` : ''),
        () => setWarningId(''),
      );
      const stopBroadcast = subscribeLatestBroadcast(
        b => setBroadcastId(b ? `broadcast:${b.id}` : ''),
        () => setBroadcastId(''),
      );
      return () => {
        stopWarning();
        stopBroadcast();
      };
    } catch {
      return undefined;
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    try {
      return subscribeCitizenDistress(
        user.uid,
        d => setDistressKey(d && d.status !== 'resolved' ? `distress:${d.signalId}:${d.status}` : ''),
        () => setDistressKey(''),
      );
    } catch {
      return undefined;
    }
  }, [user]);

  const hasWarning = Boolean(warningId && !dismissedIds.has(warningId));
  const hasBroadcast = Boolean(broadcastId && !dismissedIds.has(broadcastId));
  const hasDistress = Boolean(distressKey && !dismissedIds.has(distressKey));
  const notificationCount = Number(hasWarning) + Number(hasBroadcast && !hasWarning) + Number(hasDistress);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView contentContainerStyle={[styles.scrollContent, { paddingHorizontal: spacing.base, paddingTop: spacing.md }]}>
        <View style={styles.pageContainer}>
          {/* Clean Top Bar */}
          <View style={styles.topBar}>
            <View style={styles.topBarCopy}>
              <Text style={[styles.brandEyebrow, { color: colors.muted }]}>SENTINEL</Text>
              <Text style={[styles.greetingTitle, { color: colors.text }]}>{`Hello, ${greetingName}`}</Text>
              <View style={styles.locationRow}>
                <MaterialCommunityIcons name="map-marker-outline" size={14} color={colors.muted} />
                <Text numberOfLines={1} style={[styles.locationText, { color: colors.muted }]}>
                  {placeName || 'Local safety area'}
                </Text>
              </View>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Notifications${notificationCount > 0 ? `, ${notificationCount} active` : ''}`}
              onPress={() => router.push('/notifications')}
              style={({ pressed }) => [
                styles.notificationButton,
                { backgroundColor: colors.surface, borderColor: notificationCount > 0 ? colors.secondary : colors.border, opacity: pressed ? 0.75 : 1 },
              ]}
            >
              <MaterialCommunityIcons name="bell-outline" size={20} color={colors.primary} />
              {notificationCount > 0 ? (
                <View style={[styles.notifBadge, { backgroundColor: colors.secondary }]}>
                  <Text style={[styles.notifBadgeText, { color: colors.navy }]}>{notificationCount}</Text>
                </View>
              ) : null}
            </Pressable>
          </View>

          {/* Unified Local Briefing Card (30% Navy) */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open local weather"
            onPress={() => router.push('/(tabs)/weather')}
            style={({ pressed }) => [styles.heroCard, { backgroundColor: colors.navy, opacity: pressed ? 0.94 : 1 }]}
          >
            <View style={styles.heroTop}>
              <View style={styles.livePill}>
                <View style={[styles.liveDot, { backgroundColor: colors.secondary }]} />
                <Text style={styles.liveText}>LOCAL CONDITIONS</Text>
              </View>
              <MaterialCommunityIcons
                name={rainChance != null && rainChance > 0 ? 'weather-rainy' : 'weather-partly-cloudy'}
                size={22}
                color="#FFFFFF"
              />
            </View>
            <Text style={styles.heroPlace}>{placeName ? placeName.split(',')[0] : 'Your community'}</Text>
            <Text style={styles.heroSummary}>{weatherTitle}</Text>
            <View style={styles.heroFooter}>
              <Text style={styles.heroMeta}>
                {rainChance != null ? `${rainChance}% chance of rain today` : 'Tap for forecast and advisories'}
              </Text>
              <MaterialCommunityIcons name="arrow-right" size={18} color={colors.secondary} />
            </View>
          </Pressable>

          {/* Compact 3-Action Bar */}
          <View style={styles.quickRow}>
            <QuickPill icon="map-outline" label="Safety map" onPress={() => router.push('/(tabs)/map')} colors={colors} />
            <QuickPill icon="weather-cloudy" label="Forecast" onPress={() => router.push('/(tabs)/weather')} colors={colors} />
            <QuickPill icon="phone-in-talk-outline" label="Hotlines" onPress={() => router.push('/(tabs)/communication')} colors={colors} />
          </View>

          {/* Main 2-Zone Layout */}
          <View style={[styles.columns, isWide && styles.columnsWide]}>
            <View style={styles.primaryCol}>
              <SectionTitle title="Emergency SOS" subtitle="Send your GPS location to responders" />
              <Card style={[styles.distressCard, { borderColor: colors.secondary }]}>
                <DistressSignalButton />
              </Card>
              <Pressable
                accessibilityRole="button"
                onPress={() => { void Linking.openURL('tel:911'); }}
                style={({ pressed }) => [styles.call911Bar, { backgroundColor: colors.secondary, opacity: pressed ? 0.9 : 1 }]}
              >
                <MaterialCommunityIcons name="phone-alert-outline" size={20} color={colors.navy} />
                <Text style={[styles.call911Text, { color: colors.navy }]}>Call 911 for immediate danger</Text>
                <MaterialCommunityIcons name="chevron-right" size={20} color={colors.navy} />
              </Pressable>
            </View>

            <View style={[styles.secondaryCol, isWide && styles.secondaryColWide]}>
              <SectionTitle title="Safety check-in" subtitle="Share your current status" />
              <Card>
                <CitizenSafetyStatus />
              </Card>
            </View>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function QuickPill({
  icon,
  label,
  onPress,
  colors,
}: {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  label: string;
  onPress: () => void;
  colors: ReturnType<typeof useTheme>['colors'];
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.quickPill,
        { backgroundColor: colors.surface, borderColor: colors.border, opacity: pressed ? 0.8 : 1 },
      ]}
    >
      <MaterialCommunityIcons name={icon} size={18} color={colors.navy} />
      <Text numberOfLines={1} style={[styles.quickLabel, { color: colors.text }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  scrollContent: { paddingBottom: 32 },
  pageContainer: { width: '100%', maxWidth: 1080, alignSelf: 'center' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 14,
  },
  topBarCopy: { flex: 1, minWidth: 0 },
  brandEyebrow: { fontSize: 10, fontWeight: '800', letterSpacing: 1.2 },
  greetingTitle: { fontSize: 24, fontWeight: '800', letterSpacing: -0.5, marginTop: 2 },
  locationRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3 },
  locationText: { fontSize: 12, flex: 1 },
  notificationButton: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 13,
    flexShrink: 0,
  },
  notifBadge: {
    position: 'absolute',
    top: -5,
    right: -5,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifBadgeText: { fontSize: 10, fontWeight: '900' },
  heroCard: {
    borderRadius: 18,
    padding: 18,
    marginBottom: 12,
  },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF14',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  liveDot: { width: 6, height: 6, borderRadius: 3 },
  liveText: { color: '#EAF0F6', fontSize: 10, fontWeight: '800', letterSpacing: 0.8 },
  heroPlace: { color: '#FFFFFF', fontSize: 20, fontWeight: '800', letterSpacing: -0.3 },
  heroSummary: { color: '#D5DFE8', fontSize: 13, lineHeight: 19, marginTop: 3 },
  heroFooter: { marginTop: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  heroMeta: { color: '#FFFFFF', fontSize: 12, fontWeight: '700', flex: 1 },
  quickRow: { flexDirection: 'row', gap: 10, marginBottom: 4 },
  quickPill: {
    flex: 1,
    minHeight: 46,
    borderWidth: 1,
    borderRadius: 13,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  quickLabel: { fontSize: 12, fontWeight: '800' },
  columns: { flexDirection: 'column', gap: 4 },
  columnsWide: { flexDirection: 'row', alignItems: 'flex-start', gap: 24 },
  primaryCol: { flex: 1, minWidth: 0 },
  secondaryCol: { flex: 1, minWidth: 0 },
  secondaryColWide: { flex: 0.8, maxWidth: 400 },
  distressCard: { borderWidth: 1.5, padding: 15 },
  call911Bar: {
    minHeight: 50,
    borderRadius: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 10,
  },
  call911Text: { flex: 1, fontSize: 13, fontWeight: '800' },
});
