import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Card } from '../../components/Card';
import { ResponderHeader } from '../../components/ResponderHeader';
import { WeatherAndHazards } from '../../components/WeatherAndHazards';
import { ScrollHint, useScrollHint } from '../../components/ScrollHint';
import { useDeviceLocation } from '../../hooks/useDeviceLocation';
import { useTheme } from '../../theme';

export default function ResponderWeatherScreen() {
  const { colors, spacing } = useTheme();
  const { location, placeName, state, errorMessage, retry } = useDeviceLocation();
  const scrollHint = useScrollHint();

  return <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
    <ScrollView contentContainerStyle={{ padding: spacing.base, paddingBottom: 40 }} onLayout={scrollHint.onLayout} onContentSizeChange={scrollHint.onContentSizeChange} onScroll={scrollHint.onScroll} scrollEventThrottle={scrollHint.scrollEventThrottle}>
      <ResponderHeader title="Weather & hazards" subtitle="Local forecast and recent hazard reports" />
      <Card style={[styles.location, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <MaterialCommunityIcons name={state === 'active' ? 'map-marker-check-outline' : 'map-marker-outline'} size={21} color={colors.primary} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700' }}>{placeName || (state === 'loading' ? 'Finding response center location…' : 'Location unavailable')}</Text>
          <Text style={{ color: colors.muted, fontSize: 11, lineHeight: 16, marginTop: 3 }}>{state === 'active' ? 'Conditions are based on this device location.' : errorMessage || 'Allow location access to load nearby conditions.'}</Text>
        </View>
        {state !== 'active' && <Pressable accessibilityRole="button" onPress={() => void retry()} style={styles.retry}><Text style={{ color: colors.primary, fontWeight: '700', fontSize: 12 }}>Retry</Text></Pressable>}
      </Card>
      <WeatherAndHazards latitude={location?.coords.latitude} longitude={location?.coords.longitude} locationName={placeName} />
      <Pressable accessibilityRole="button" onPress={() => router.push('/(responder)/map')} style={[styles.mapButton, { backgroundColor: colors.navy }]}><MaterialCommunityIcons name="map-search-outline" size={20} color="#fff" /><Text style={styles.mapButtonText}>Open operations map</Text><MaterialCommunityIcons name="arrow-right" size={18} color="#fff" /></Pressable>
      <Text style={[styles.note, { color: colors.muted }]}>Use official local authority advisories during emergencies. Weather and hazard data can be delayed.</Text>
    </ScrollView>
    <ScrollHint visible={scrollHint.visible} />
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  location: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  retry: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  mapButton: { minHeight: 52, borderRadius: 10, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, marginTop: 14 },
  mapButtonText: { color: '#fff', flex: 1, fontSize: 13, fontWeight: '700' },
  note: { fontSize: 11, lineHeight: 17, textAlign: 'center', marginTop: 14, marginHorizontal: 8 },
});
