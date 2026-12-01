import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ScreenHeader } from '../components/ScreenHeader';
import { WeatherAndHazards } from '../components/WeatherAndHazards';
import { useDeviceLocation } from '../hooks/useDeviceLocation';
import { useTheme } from '../theme';

export default function LocalConditionsScreen() {
  const { colors, spacing } = useTheme();
  const { location, placeName, state, errorMessage, retry } = useDeviceLocation();

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView contentContainerStyle={[styles.scrollContent, { paddingHorizontal: spacing.base, paddingTop: spacing.md }]}>
        <View style={styles.pageContainer}>
          <ScreenHeader
            title="Weather monitor"
            subtitle={placeName ? `Conditions near ${placeName}` : 'Local forecast & hazard updates'}
          />
          {state !== 'active' ? (
            <View style={[styles.location, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <MaterialCommunityIcons name="map-marker-outline" size={20} color={colors.primary} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.locationTitle, { color: colors.text }]}>
                  {state === 'loading' ? 'Finding your location…' : 'Current location unavailable'}
                </Text>
                <Text style={[styles.locationSub, { color: colors.muted }]}>
                  {errorMessage || 'Allow location access to load local conditions.'}
                </Text>
              </View>
              <Pressable onPress={() => { void retry(); }} style={styles.retry}>
                <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 12 }}>Retry</Text>
              </Pressable>
            </View>
          ) : null}

          <WeatherAndHazards latitude={location?.coords.latitude} longitude={location?.coords.longitude} locationName={placeName} />

          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/(tabs)/map')}
            style={[styles.mapButton, { backgroundColor: colors.navy }]}
          >
            <MaterialCommunityIcons name="map-search-outline" size={20} color="#FFFFFF" />
            <Text style={styles.mapButtonText}>Open safety map</Text>
            <MaterialCommunityIcons name="arrow-right" size={18} color={colors.secondary} />
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  scrollContent: { paddingBottom: 32 },
  pageContainer: { width: '100%', maxWidth: 960, alignSelf: 'center' },
  location: { minHeight: 62, borderWidth: 1, borderRadius: 12, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, marginBottom: 12 },
  locationTitle: { fontSize: 13, fontWeight: '700' },
  locationSub: { fontSize: 11, lineHeight: 16, marginTop: 2 },
  retry: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 6 },
  mapButton: { minHeight: 52, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 16, marginTop: 14 },
  mapButtonText: { color: '#FFFFFF', flex: 1, fontSize: 13, fontWeight: '800' },
});
