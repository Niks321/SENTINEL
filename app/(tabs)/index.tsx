import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Card } from '../../components/Card';
import { CitizenSafetyStatus } from '../../components/CitizenSafetyStatus';
import { DistressSignalButton } from '../../components/DistressSignalButton';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SectionTitle } from '../../components/SectionTitle';
import { ScrollHint, useScrollHint } from '../../components/ScrollHint';
import { useAuth } from '../../providers/AuthProvider';
import { useTheme } from '../../theme';
import { useDeviceLocation } from '../../hooks/useDeviceLocation';
import { useWeather } from '../../hooks/useWeather';
import { CitizenDistressNotice } from '../../components/CitizenDistressNotice';
import { CitizenSafetyAlerts } from '../../components/CitizenSafetyAlerts';

export default function DashboardScreen() {
  const { colors, spacing } = useTheme();
  const { user } = useAuth();
  const { width } = useWindowDimensions();
  const scrollHint = useScrollHint();
  const greetingName = user?.displayName?.split(' ')[0] || user?.email?.split('@')[0] || 'Citizen';
  const { location, placeName } = useDeviceLocation();
  const { weather, isLoading, hasError } = useWeather(location?.coords.latitude, location?.coords.longitude);
  const rainChance = weather?.forecast[0]?.rainChance;
  const weatherTitle = weather?.rainTiming || weather?.current || (isLoading ? 'Checking local weather' : 'Weather update unavailable');

  return <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
    <ScrollView
      contentContainerStyle={{ paddingHorizontal: spacing.base, paddingTop: spacing.md, paddingBottom: 44 }}
      onLayout={scrollHint.onLayout}
      onContentSizeChange={scrollHint.onContentSizeChange}
      onScroll={scrollHint.onScroll}
      scrollEventThrottle={scrollHint.scrollEventThrottle}
    >
      <ScreenHeader title={`Good day, ${greetingName}`} subtitle={placeName || 'Your local safety information'} right={<Pressable accessibilityRole="button" accessibilityLabel="Notifications" onPress={() => router.push('/notifications')} style={[styles.notificationButton, { backgroundColor: colors.surface, borderColor: colors.border }]}><MaterialCommunityIcons name="bell-outline" size={21} color={colors.primary} /></Pressable>} />

      <Pressable accessibilityRole="button" accessibilityLabel="Open local weather" onPress={() => router.push('/(tabs)/weather')} style={[styles.statusHero, { backgroundColor: colors.navy }]}>
        <View style={styles.heroTopline}>
          <View style={styles.liveRow}><View style={styles.liveDot} /><Text style={styles.liveText}>LOCAL BRIEFING</Text></View>
          <MaterialCommunityIcons name="weather-partly-cloudy" size={26} color="#FFFFFF" />
        </View>
        <Text style={styles.statusHeroTitle}>{placeName ? placeName.split(',')[0] : 'Your community'}</Text>
        <Text style={styles.statusHeroSubtitle}>{weatherTitle}</Text>
        <View style={styles.heroBottom}>
          <Text style={styles.heroMeta}>{rainChance != null ? `${rainChance}% chance of rain today` : 'Tap for local weather and alerts'}</Text>
          <View style={styles.heroArrow}><MaterialCommunityIcons name="arrow-up-right" size={18} color="#16324F" /></View>
        </View>
        <View pointerEvents="none" style={styles.heroOrb} />
      </Pressable>

      <View style={styles.quickActions}>
        <QuickAction icon="map-outline" label="Live map" onPress={() => router.push('/(tabs)/map')} colors={colors} />
        <QuickAction icon="weather-cloudy" label="Forecast" onPress={() => router.push('/(tabs)/weather')} colors={colors} />
        <QuickAction icon="phone-in-talk-outline" label="Hotlines" onPress={() => router.push('/(tabs)/communication')} colors={colors} />
      </View>

      <CitizenDistressNotice />
      <CitizenSafetyAlerts />

      <View style={[styles.dashboardColumns, width >= 980 && styles.dashboardColumnsWide]}>
        <View style={styles.primaryColumn}>
          <SectionTitle title="Emergency help" subtitle="For immediate danger, send your location to responders." />
          <Card style={styles.distressCard}><DistressSignalButton /></Card>
          <Pressable onPress={() => router.push('/(tabs)/communication')} style={({ pressed }) => [styles.callCard, { backgroundColor: colors.secondary, opacity: pressed ? 0.88 : 1 }]}><View style={styles.callIcon}><MaterialCommunityIcons name="phone" size={21} color={colors.secondary} /></View><View style={{ flex: 1 }}><Text style={styles.callTitle}>Emergency hotlines</Text><Text style={styles.callCopy}>Call local responders and support services</Text></View><MaterialCommunityIcons name="chevron-right" size={21} color="#16324F" /></Pressable>
        </View>

        <View style={[styles.secondaryColumn, width >= 980 && styles.secondaryColumnWide]}>
          <SectionTitle title="Safety check-in" subtitle="Share how you are doing with responders." />
          <Card><CitizenSafetyStatus /></Card>

          <SectionTitle title="Today’s conditions" />
          <Pressable accessibilityRole="button" onPress={() => router.push('/(tabs)/weather')}>
            <Card style={styles.weatherCard}>
              <View style={[styles.weatherIcon, { backgroundColor: colors.blueSurface }]}><MaterialCommunityIcons name={rainChance != null && rainChance > 0 ? 'weather-rainy' : 'weather-partly-cloudy'} size={22} color={colors.primary} /></View>
              <View style={styles.weatherCopy}>
                <Text style={[styles.title, { color: colors.text }]}>{weatherTitle}</Text>
                {rainChance != null && <Text style={[styles.body, { color: colors.muted }]}>{`${rainChance}% chance of rain today`}</Text>}
                <Text style={[styles.body, { color: colors.muted }]}>{weather?.todayAdvice || (hasError ? 'Open the conditions page to retry the forecast.' : 'Tap to see the weekly forecast and hazards.')}</Text>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={21} color={colors.muted} />
            </Card>
          </Pressable>
        </View>
      </View>
    </ScrollView>
    <ScrollHint visible={scrollHint.visible} />
  </SafeAreaView>;
}

function QuickAction({ icon, label, onPress, colors }: { icon: keyof typeof MaterialCommunityIcons.glyphMap; label: string; onPress: () => void; colors: ReturnType<typeof useTheme>['colors'] }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.quickAction, { backgroundColor: colors.surface, borderColor: colors.border, opacity: pressed ? 0.76 : 1 }]}>
    <View style={[styles.quickIcon, { backgroundColor: colors.navy }]}><MaterialCommunityIcons name={icon} size={19} color="#FFFFFF" /></View>
    <Text style={[styles.quickLabel, { color: colors.text }]}>{label}</Text>
    <MaterialCommunityIcons name="arrow-up-right" size={14} color={colors.secondary} />
  </Pressable>;
}

const styles = StyleSheet.create({
  statusHero: { minHeight: 188, borderRadius: 20, padding: 20, marginTop: 20, marginBottom: 14, overflow: 'hidden' },
  heroTopline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  liveRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#FF6B35' },
  liveText: { color: '#D5DFE8', fontSize: 9, fontWeight: '900', letterSpacing: 1.15 },
  statusHeroTitle: { color: '#FFFFFF', fontSize: 25, fontWeight: '800', letterSpacing: -0.7 },
  statusHeroSubtitle: { color: '#D5DFE8', fontSize: 14, lineHeight: 20, marginTop: 4 },
  heroBottom: { marginTop: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heroMeta: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  heroArrow: { width: 32, height: 32, borderRadius: 11, backgroundColor: '#FF6B35', alignItems: 'center', justifyContent: 'center' },
  heroOrb: { position: 'absolute', width: 180, height: 180, borderRadius: 90, right: -95, top: 72, borderWidth: 28, borderColor: '#FFFFFF0C' },
  quickActions: { flexDirection: 'row', gap: 9, marginBottom: 6 },
  quickAction: { flex: 1, minHeight: 76, borderWidth: 1, borderRadius: 15, paddingHorizontal: 10, paddingVertical: 9, justifyContent: 'space-between' },
  quickIcon: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  quickLabel: { fontSize: 11, fontWeight: '800', marginTop: 6 },
  dashboardColumns: { flexDirection: 'column' },
  dashboardColumnsWide: { flexDirection: 'row', alignItems: 'flex-start', gap: 24 },
  primaryColumn: { flex: 1, minWidth: 0 },
  secondaryColumn: { flex: 1, minWidth: 0 },
  secondaryColumnWide: { flex: 0.72, maxWidth: 390 },
  distressCard: { borderColor: '#FF6B35', borderWidth: 1.5, padding: 16 },
  callCard: { minHeight: 82, borderRadius: 18, paddingHorizontal: 15, flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12 },
  callIcon: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  callTitle: { color: '#16324F', fontSize: 14, fontWeight: '800' },
  callCopy: { color: '#16324FCC', fontSize: 12, marginTop: 4 },
  notificationButton: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: 16 },
  weatherCard: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  weatherIcon: { width: 44, height: 44, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  weatherCopy: { flex: 1 }, title: { fontSize: 15, fontWeight: '700' }, body: { fontSize: 13, lineHeight: 19, marginTop: 4 },
});
