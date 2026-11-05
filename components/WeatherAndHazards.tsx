import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Card } from './Card';
import { SectionTitle } from './SectionTitle';
import { useWeather } from '../hooks/useWeather';
import { useNearbyEarthquake } from '../hooks/useNearbyEarthquake';
import { useTheme } from '../theme';

function weatherIcon(description: string): keyof typeof MaterialCommunityIcons.glyphMap {
  const value = description.toLowerCase();
  if (value.includes('thunder')) return 'weather-lightning-rainy';
  if (value.includes('rain') || value.includes('drizzle') || value.includes('shower')) return 'weather-rainy';
  if (value.includes('clear')) return 'weather-sunny';
  if (value.includes('fog')) return 'weather-fog';
  return 'weather-cloudy';
}

export function WeatherAndHazards({ latitude, longitude, locationName }: { latitude?: number; longitude?: number; locationName?: string }) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const horizontal = width >= 1200;
  const { weather, isLive, isLoading, hasError, refresh } = useWeather(latitude, longitude);
  const { earthquake, loading: earthquakeLoading, error: earthquakeError } = useNearbyEarthquake(latitude, longitude);
  const currentParts = weather?.current.split(' | ') ?? [];

  return <>
    <SectionTitle title="Weather & hazards" />
    <Card style={[styles.card, horizontal && styles.horizontalCard]}>
      <View style={[styles.weatherColumn, horizontal && styles.horizontalColumn]}>
      <View style={[styles.weatherHero, { backgroundColor: colors.navy }]}>
        <View style={styles.heroTop}>
          <View style={styles.placeWrap}>
            <MaterialCommunityIcons name="map-marker-outline" size={15} color="#DCE6F3" />
            <Text numberOfLines={1} style={styles.place}>{locationName || (latitude != null && longitude != null ? `${latitude.toFixed(3)}, ${longitude.toFixed(3)}` : 'Waiting for your location')}</Text>
          </View>
          <View style={styles.liveTag}><View style={[styles.liveDot, { backgroundColor: isLive ? '#79C596' : '#D29A32' }]} /><Text style={styles.liveText}>{isLive ? 'LIVE' : 'WEATHER'}</Text></View>
        </View>
        {weather ? <View style={styles.currentRow}>
          <MaterialCommunityIcons name={weatherIcon(currentParts[0] || '')} size={39} color="#FFFFFF" />
          <View style={styles.currentCopy}><Text style={styles.temperature}>{currentParts[1] || '-- C'}</Text><Text style={styles.condition}>{currentParts[0] || 'Current conditions'}</Text></View>
        </View> : <View style={styles.unavailable}>
          {isLoading ? <Text style={styles.condition}>Loading current conditions…</Text> : <Text style={styles.condition}>{latitude == null || longitude == null ? 'Enable location to view local conditions.' : 'Current weather is unavailable.'}</Text>}
        </View>}
        {weather && <View style={styles.currentMetrics}>
          <View style={styles.metric}><MaterialCommunityIcons name="weather-windy" size={16} color="#DCE6F3" /><Text style={styles.metricText}>Wind {Math.round(weather.currentWindKmh)} km/h</Text></View>
          <View style={styles.metric}><MaterialCommunityIcons name="weather-rainy" size={16} color="#DCE6F3" /><Text style={styles.metricText}>Rain {weather.currentPrecipitationMm.toFixed(1)} mm</Text></View>
        </View>}
      </View>

      <View style={[styles.rainTiming, { backgroundColor: colors.blueSurface, borderColor: colors.border }]}>
        <View style={[styles.rainIcon, { backgroundColor: colors.surface }]}><MaterialCommunityIcons name="clock-time-four-outline" size={19} color={colors.primary} /></View>
        <View style={styles.hazardCopy}><Text style={[styles.hazardTitle, { color: colors.text }]}>Rain timing · next 24 hours</Text><Text style={{ color: colors.text, fontSize: 12, lineHeight: 18 }}>{weather?.rainTiming || (isLoading ? 'Checking the hourly forecast.' : 'Hourly rain estimate is unavailable.')}</Text><Text style={{ color: colors.muted, fontSize: 11 }}>{weather?.todayAdvice || 'Check the forecast again later.'}</Text></View>
      </View>
      <View style={[styles.rainTiming, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
        <View style={[styles.rainIcon, { backgroundColor: colors.surface }]}><MaterialCommunityIcons name="weather-pouring" size={19} color={colors.primary} /></View>
        <View style={styles.hazardCopy}><Text style={[styles.hazardTitle, { color: colors.text }]}>Rain strength</Text><Text style={{ color: colors.text, fontSize: 12, lineHeight: 18 }}>{weather?.rainStrength || 'Hourly rain intensity is unavailable.'}</Text><Text style={{ color: colors.muted, fontSize: 11 }}>{weather?.thunderTiming || 'Thunderstorm forecast unavailable.'}</Text></View>
      </View>
      </View>

      <View style={[styles.forecastColumn, horizontal && styles.horizontalColumn]}>
      <View style={styles.forecastHeader}><Text style={[styles.forecastTitle, { color: colors.text }]}>7-day forecast</Text><Text style={{ color: colors.muted, fontSize: 11 }}>Daily outlook</Text></View>
      {weather ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.weekStrip}>{weather.forecast.map((day, index) => {
        const [high = '--', rawLow = '--'] = day.temp.split(' / ');
        const low = rawLow.replace(' C', '');
        return <View key={`${day.day}-${index}`} style={[styles.dayCard, { backgroundColor: index === 0 ? colors.blueSurface : colors.surfaceAlt, borderColor: colors.border }]}>
          <Text style={[styles.weekDay, { color: colors.text }]}>{index === 0 ? 'Today' : day.day}</Text>
          <MaterialCommunityIcons name={weatherIcon(day.weather)} size={23} color={colors.primary} />
          <Text style={[styles.dayTemps, { color: colors.text }]}>{high}° <Text style={{ color: colors.muted, fontWeight: '500' }}>{low}°</Text></Text>
          <Text style={[styles.dayRain, { color: colors.primary }]}>{day.rainChance == null ? 'Rain —' : `Rain ${day.rainChance}%`}</Text>
        </View>;
      })}</ScrollView> : <View style={styles.forecastEmpty}><Text style={{ color: colors.muted, fontSize: 12 }}>{isLoading ? 'Forecast is loading.' : 'Forecast unavailable until location is set.'}</Text></View>}
      <View style={[styles.hourlyCard, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
        <View style={styles.hourlyHeader}><Text style={[styles.forecastTitle, { color: colors.text }]}>Hourly outlook</Text><Text style={{ color: colors.muted, fontSize: 10 }}>Temperature · rain chance</Text></View>
        {weather?.hourly.length ? <View style={styles.hourlyChart}>{weather.hourly.filter((_, index) => index % 3 === 0).slice(0, 8).map(hour => {
          const chance = Math.max(0, Math.min(100, hour.rainChance));
          return <View key={hour.time} style={styles.hourColumn}>
            <Text style={[styles.hourTemp, { color: colors.text }]}>{Math.round(hour.temperature)}°</Text>
            <View style={[styles.hourBarTrack, { backgroundColor: colors.surface }]}><View style={[styles.hourBar, { height: `${Math.max(8, chance)}%`, backgroundColor: chance >= 60 ? '#3189D1' : '#75B9E9' }]} /></View>
            <Text style={[styles.hourRain, { color: colors.primary }]}>{chance}%</Text>
            <Text style={[styles.hourTime, { color: colors.muted }]}>{new Intl.DateTimeFormat('en-PH', { hour: 'numeric', hour12: true, timeZone: 'Asia/Manila' }).format(new Date(`${hour.time}:00+08:00`))}</Text>
          </View>;
        })}</View> : <Text style={{ color: colors.muted, fontSize: 11, paddingHorizontal: 12, paddingBottom: 12 }}>Hourly outlook is unavailable.</Text>}
      </View>
      </View>

      <View style={[styles.hazardSection, horizontal && styles.horizontalColumn]}>
        <Text style={[styles.forecastTitle, { color: colors.text }]}>Weather risks today</Text>
        {weather?.hazards.length ? weather.hazards.map((hazard, index) => <View key={`${hazard.title}-${index}`} style={[styles.hazard, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
          <View style={[styles.hazardIcon, { backgroundColor: colors.secondarySurface }]}><MaterialCommunityIcons name={hazard.icon as keyof typeof MaterialCommunityIcons.glyphMap} size={20} color={colors.secondary} /></View>
          <View style={styles.hazardCopy}><Text style={[styles.hazardTitle, { color: colors.text }]}>{hazard.title}</Text><Text style={{ color: colors.muted, fontSize: 11, lineHeight: 16 }}>{hazard.message}</Text></View>
        </View>) : <View style={[styles.hazard, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
          <View style={[styles.hazardIcon, { backgroundColor: colors.successSurface }]}><MaterialCommunityIcons name="check-circle-outline" size={20} color={colors.success} /></View>
          <View style={styles.hazardCopy}><Text style={[styles.hazardTitle, { color: colors.text }]}>No elevated weather risks</Text><Text style={{ color: colors.muted, fontSize: 11, lineHeight: 16 }}>{weather ? 'No strong rain, wind, heat, or UV signal in today’s forecast.' : 'Weather risk information is unavailable.'}</Text></View>
        </View>}
        <View style={[styles.hazard, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
          <View style={[styles.hazardIcon, { backgroundColor: colors.blueSurface }]}><MaterialCommunityIcons name="earth" size={20} color={colors.primary} /></View>
          <View style={styles.hazardCopy}><Text style={[styles.hazardTitle, { color: colors.text }]}>Recent nearby earthquakes</Text><Text style={{ color: colors.muted, fontSize: 11, lineHeight: 16 }}>{earthquake ? `Magnitude ${earthquake.magnitude.toFixed(1)} · ${earthquake.place} · ${new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila' }).format(earthquake.time)}` : earthquakeLoading ? 'Checking recent events within 300 km.' : earthquakeError ? 'Earthquake information is temporarily unavailable.' : 'No magnitude 2.5+ events found within 300 km in the past 7 days.'}</Text></View>
        </View>
        <Text style={{ color: colors.muted, fontSize: 10, lineHeight: 15 }}>Forecast estimates are not official warnings. Follow local authorities during emergencies.</Text>
      </View>

      <View style={[styles.sourceRow, horizontal && styles.horizontalFooter]}>
        <Text style={{ color: colors.muted, fontSize: 10 }}>{isLive ? 'Weather data · Open-Meteo' : hasError ? 'Weather service unavailable' : 'Weather data pending'}</Text>
        {hasError && <Pressable accessibilityRole="button" onPress={() => void refresh()} hitSlop={8} style={styles.retry}><Text style={{ color: colors.primary, fontSize: 11, fontWeight: '700' }}>Retry</Text></Pressable>}
        {isLoading && weather && <Text style={{ color: colors.muted, fontSize: 10 }}>Updating…</Text>}
      </View>
    </Card>
  </>;
}

const styles = StyleSheet.create({
  card: { padding: 0, overflow: 'hidden' }, horizontalCard: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'stretch' }, weatherColumn: { gap: 8 }, forecastColumn: { paddingHorizontal: 12, paddingTop: 3, paddingBottom: 8 }, horizontalColumn: { flex: 1, minWidth: 280, borderRightWidth: StyleSheet.hairlineWidth, borderRightColor: '#D5DEE9' }, horizontalFooter: { width: '100%', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#D5DEE9' }, weatherHero: { paddingHorizontal: 16, paddingVertical: 15 }, heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }, placeWrap: { flexDirection: 'row', alignItems: 'center', gap: 5, flex: 1 }, place: { color: '#DCE6F3', fontSize: 11, fontWeight: '600', flex: 1 },
  liveTag: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 20, paddingHorizontal: 8, paddingVertical: 5, backgroundColor: '#FFFFFF18' }, liveDot: { width: 6, height: 6, borderRadius: 3 }, liveText: { color: '#FFFFFF', fontSize: 9, fontWeight: '800', letterSpacing: 0.8 },
  currentMetrics: { flexDirection: 'row', gap: 16, marginTop: 11 }, metric: { flexDirection: 'row', alignItems: 'center', gap: 5 }, metricText: { color: '#DCE6F3', fontSize: 11, fontWeight: '600' },
  currentRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14 }, currentCopy: { gap: 1 }, temperature: { color: '#FFFFFF', fontSize: 27, lineHeight: 32, fontWeight: '800' }, condition: { color: '#DCE6F3', fontSize: 12, fontWeight: '600' }, unavailable: { minHeight: 67, justifyContent: 'center', marginTop: 4 },
  forecastHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 15, paddingTop: 16, paddingBottom: 6 }, forecastTitle: { fontSize: 13, fontWeight: '800' }, forecastRow: { minHeight: 50, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 15, gap: 9 }, day: { width: 43, fontSize: 12, fontWeight: '700' }, forecastConditionWrap: { flex: 1, gap: 3 }, forecastCondition: { fontSize: 11 }, range: { fontSize: 11, fontWeight: '700' }, forecastEmpty: { paddingHorizontal: 15, paddingVertical: 15 },
  weekStrip: { gap: 8, paddingHorizontal: 12, paddingVertical: 5 }, dayCard: { width: 91, minHeight: 124, borderWidth: 1, borderRadius: 11, paddingHorizontal: 8, paddingVertical: 9, alignItems: 'center', justifyContent: 'space-between' }, weekDay: { fontSize: 11, fontWeight: '800' }, dayTemps: { fontSize: 12, fontWeight: '800' }, dayRain: { fontSize: 9, fontWeight: '700' }, hourlyCard: { marginHorizontal: 12, marginTop: 9, borderWidth: 1, borderRadius: 11, paddingBottom: 8 }, hourlyHeader: { paddingHorizontal: 11, paddingTop: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, hourlyChart: { minHeight: 114, paddingHorizontal: 8, paddingTop: 10, flexDirection: 'row', justifyContent: 'space-between', gap: 4 }, hourColumn: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 3 }, hourTemp: { fontSize: 10, fontWeight: '700' }, hourBarTrack: { width: '62%', height: 37, borderRadius: 5, overflow: 'hidden', justifyContent: 'flex-end' }, hourBar: { width: '100%', borderRadius: 5 }, hourRain: { fontSize: 8, fontWeight: '700' }, hourTime: { fontSize: 8 },
  rainTiming: { marginHorizontal: 12, marginTop: 8, padding: 11, borderRadius: 10, borderWidth: 1, flexDirection: 'row', alignItems: 'flex-start', gap: 10 }, rainIcon: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' }, hazardSection: { paddingHorizontal: 12, paddingTop: 16, gap: 8 }, hazard: { padding: 10, borderRadius: 10, borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }, hazardIcon: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' }, hazardCopy: { flex: 1, gap: 3 }, hazardTitle: { fontSize: 12, fontWeight: '700' }, sourceRow: { minHeight: 34, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 15, paddingBottom: 6, marginTop: 5 }, retry: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 3 },
});
