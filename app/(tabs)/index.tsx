import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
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

      <SectionTitle title="Your safety status" />
      <CitizenDistressNotice />
      <CitizenSafetyAlerts />
      <Card><CitizenSafetyStatus /></Card>

      <SectionTitle title="Need urgent help?" subtitle="Send your distress signal or contact emergency services." />
      <DistressSignalButton />
      <Pressable onPress={() => router.push('/(tabs)/communication')} style={({ pressed }) => [styles.callCard, { backgroundColor: colors.danger, opacity: pressed ? 0.88 : 1 }]}><View style={styles.callIcon}><MaterialCommunityIcons name="phone" size={21} color={colors.danger} /></View><View style={{ flex: 1 }}><Text style={styles.callTitle}>Emergency contacts</Text><Text style={styles.callCopy}>View nearby hotlines and response services</Text></View><MaterialCommunityIcons name="chevron-right" size={21} color="#FFFFFF" /></Pressable>

      <SectionTitle title={placeName ? `Local conditions · ${placeName.split(',')[0]}` : 'Local conditions'} />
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
    </ScrollView>
    <ScrollHint visible={scrollHint.visible} />
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  callCard: { minHeight: 76, borderRadius: 10, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  callIcon: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  callTitle: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  callCopy: { color: '#FFFFFFDD', fontSize: 12, marginTop: 4 },
  notificationButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: 12 },
  weatherCard: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  weatherIcon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  weatherCopy: { flex: 1 }, title: { fontSize: 15, fontWeight: '700' }, body: { fontSize: 13, lineHeight: 19, marginTop: 4 },
});
