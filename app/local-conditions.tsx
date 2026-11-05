import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ScreenHeader } from '../components/ScreenHeader';
import { WeatherAndHazards } from '../components/WeatherAndHazards';
import { ScrollHint, useScrollHint } from '../components/ScrollHint';
import { useDeviceLocation } from '../hooks/useDeviceLocation';
import { useTheme } from '../theme';

export default function LocalConditionsScreen() {
  const { colors, spacing } = useTheme();
  const { location, placeName, state, errorMessage, retry } = useDeviceLocation();
  const scrollHint = useScrollHint();

  return <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
    <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.base, paddingTop: spacing.md, paddingBottom: 48 }} onLayout={scrollHint.onLayout} onContentSizeChange={scrollHint.onContentSizeChange} onScroll={scrollHint.onScroll} scrollEventThrottle={scrollHint.scrollEventThrottle}>
      <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}><MaterialCommunityIcons name="arrow-left" size={20} color={colors.primary} /><Text style={{ color: colors.primary, fontSize: 13, fontWeight: '700' }}>Back to dashboard</Text></Pressable>
      <ScreenHeader title="Weather monitor" subtitle={placeName ? `Current conditions near ${placeName}` : 'Local forecast and hazard updates'} />
      <View style={[styles.location, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <MaterialCommunityIcons name={state === 'active' ? 'map-marker-check-outline' : 'map-marker-outline'} size={20} color={colors.primary} />
        <View style={{ flex: 1 }}><Text style={[styles.locationTitle, { color: colors.text }]}>{placeName || (state === 'loading' ? 'Finding your location…' : 'Current location unavailable')}</Text><Text style={{ color: colors.muted, fontSize: 11, lineHeight: 16, marginTop: 3 }}>{state === 'active' ? 'Forecast uses your device location.' : errorMessage || 'Allow location access to load local conditions.'}</Text></View>
        {state !== 'active' && <Pressable onPress={() => void retry()} style={styles.retry}><Text style={{ color: colors.primary, fontWeight: '700', fontSize: 12 }}>Retry</Text></Pressable>}
      </View>
      <WeatherAndHazards latitude={location?.coords.latitude} longitude={location?.coords.longitude} locationName={placeName} />
      <Pressable accessibilityRole="button" onPress={() => router.push('/(tabs)/map')} style={[styles.mapButton, { backgroundColor: colors.navy }]}><MaterialCommunityIcons name="map-search-outline" size={20} color="#FFFFFF" /><Text style={styles.mapButtonText}>Open safety map</Text><MaterialCommunityIcons name="arrow-right" size={18} color="#FFFFFF" /></Pressable>
      <Text style={[styles.note, { color: colors.muted }]}>Weather and hazard feeds are informational. Follow instructions from local authorities during an emergency.</Text>
    </ScrollView>
    <ScrollHint visible={scrollHint.visible} />
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  back: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 7 },
  location: { minHeight: 68, borderWidth: 1, borderRadius: 10, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, marginBottom: 12 },
  locationTitle: { fontSize: 13, fontWeight: '700' }, retry: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  mapButton: { minHeight: 54, borderRadius: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 14, marginTop: 14 }, mapButtonText: { color: '#FFFFFF', flex: 1, fontSize: 13, fontWeight: '700' },
  note: { fontSize: 11, lineHeight: 17, textAlign: 'center', marginTop: 14, marginHorizontal: 8 },
});
