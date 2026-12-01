import { MaterialCommunityIcons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import { Card } from './Card';
import { SectionTitle } from './SectionTitle';
import { useTheme } from '../theme';
import type { MapWeatherLayer } from '../lib/mapTypes';
import { MAP_MARKER_SYMBOLS } from '../lib/mapMarkerSymbols';

type Legend = { label: string; icon: keyof typeof MaterialCommunityIcons.glyphMap; color: string; symbol?: string };
const citizenLegend: Legend[] = [
  { label: 'Your location', icon: 'map-marker', color: '#1F4E9C', symbol: MAP_MARKER_SYMBOLS.location },
  { label: 'Green zone · no active warning', icon: 'check-circle-outline', color: '#2E9B63' },
  { label: 'Yellow warning zone · prepare', icon: 'alert-outline', color: '#E6B422' },
  { label: 'Orange warning zone · prepare to evacuate', icon: 'alert-outline', color: '#EF7D22' },
  { label: 'Red warning zone · evacuate', icon: 'alert-outline', color: '#D32F2F' },
  { label: 'Evacuation center', icon: 'home-group', color: '#1F4E9C', symbol: MAP_MARKER_SYMBOLS.evacuation },
  { label: 'Police station', icon: 'police-station', color: '#1769AA', symbol: MAP_MARKER_SYMBOLS.police },
  { label: 'Fire station', icon: 'fire-truck', color: '#E06A2D', symbol: MAP_MARKER_SYMBOLS.fire },
  { label: 'Hospital / medical facility', icon: 'hospital-building', color: '#0E7490', symbol: MAP_MARKER_SYMBOLS.hospital },
  { label: 'MDRRMO / response station', icon: 'lifebuoy', color: '#2E7D4F', symbol: MAP_MARKER_SYMBOLS.mdrrmo },
];
const vulnerableLegend: Legend[] = [
  { label: 'Older adult / senior', icon: 'account-alert-outline', color: '#7B4EA3', symbol: MAP_MARKER_SYMBOLS.vulnerableOlderAdult },
  { label: 'Child / infant', icon: 'account-alert-outline', color: '#7B4EA3', symbol: MAP_MARKER_SYMBOLS.vulnerableChild },
  { label: 'Person with disability / mobility need', icon: 'account-alert-outline', color: '#7B4EA3', symbol: MAP_MARKER_SYMBOLS.vulnerableDisability },
  { label: 'Pregnant person', icon: 'account-alert-outline', color: '#7B4EA3', symbol: MAP_MARKER_SYMBOLS.vulnerablePregnant },
  { label: 'Medical assistance', icon: 'account-alert-outline', color: '#7B4EA3', symbol: MAP_MARKER_SYMBOLS.vulnerableMedical },
];
const responderLegend: Legend[] = [
  ...citizenLegend.slice(1),
  ...vulnerableLegend,
  { label: 'Citizen sharing location', icon: 'map-marker-account-outline', color: '#14213D', symbol: MAP_MARKER_SYMBOLS.citizen },
  { label: 'Distress signal', icon: 'alarm-light-outline', color: '#D32F2F', symbol: MAP_MARKER_SYMBOLS.distress },
  { label: 'Drawn response route', icon: 'routes', color: '#1F4E9C', symbol: MAP_MARKER_SYMBOLS.route },
];

export function MapLegend({ audience, compact = false, weatherLayers = [] }: { audience: 'citizen' | 'responder'; compact?: boolean; weatherLayers?: MapWeatherLayer[] }) {
  const { colors } = useTheme();
  const items = [
    ...(audience === 'responder' ? responderLegend : citizenLegend),
    ...(weatherLayers.includes('satelliteLive') ? [{ label: 'Himawari-9 infrared satellite · NASA GIBS', icon: 'satellite-variant' as const, color: '#DCE6F3' }] : []),
    ...(weatherLayers.includes('satelliteRain') ? [{ label: 'NASA GPM IMERG - 30-minute precipitation rate (mm/h), about 4-hour delay', icon: 'weather-rainy' as const, color: '#20A8A8' }] : []),
    ...(weatherLayers.includes('rain') ? [{ label: 'Rain radar · transparent = no detected echoes', icon: 'weather-rainy' as const, color: '#2876D2' }] : []),
    ...(weatherLayers.includes('rainForecast') ? [{ label: 'Open-Meteo forecast - precipitation per hour (mm), interpolated sampled points', icon: 'weather-pouring' as const, color: '#E67E22' }] : []),
    ...(weatherLayers.includes('wind') ? [{ label: 'Forecast wind · speed and direction', icon: 'weather-windy' as const, color: '#1769AA' }] : []),
    ...(weatherLayers.includes('clouds') ? [{ label: 'Forecast cloud cover', icon: 'weather-cloudy' as const, color: '#697586' }] : []),
    ...(weatherLayers.includes('temperature') ? [{ label: 'Forecast temperature · °C', icon: 'thermometer' as const, color: '#E85D3F' }] : []),
    ...(weatherLayers.includes('humidity') ? [{ label: 'Forecast relative humidity · %', icon: 'water-percent' as const, color: '#2876D2' }] : []),
    ...(weatherLayers.includes('pressure') ? [{ label: 'Forecast sea-level pressure · hPa', icon: 'gauge' as const, color: '#8B5CF6' }] : []),
    ...(weatherLayers.includes('typhoons') ? [{ label: 'GDACS tropical cyclone alerts / tracks', icon: 'weather-hurricane' as const, color: '#D32F2F' }] : []),
  ];
  return <>
    {!compact && <SectionTitle title="Map legend" />}
    <Card style={[styles.card, compact && styles.compactCard]}>
      {items.map(item => <View key={item.label} style={[styles.item, compact && styles.compactItem]}>
        {item.symbol ? <Text style={styles.symbol}>{item.symbol}</Text> : <MaterialCommunityIcons name={item.icon} size={17} color={item.color} />}
        <Text style={[styles.label, { color: colors.text }]}>{item.label}</Text>
      </View>)}
      {weatherLayers.includes('rainForecast') && <View style={[styles.scale, compact && styles.compactScale]}><Text style={[styles.scaleTitle, { color: colors.text }]}>Forecast accumulation (mm per hour)</Text><View style={styles.scaleRow}>{[['#D9F0FF', '>0-0.5'], ['#9BE7FF', '0.5-2'], ['#35A7F2', '2-5'], ['#43BD75', '5-10'], ['#F3DA3D', '10-20'], ['#E53935', '20+']].map(([color, label]) => <View key={label} style={styles.scaleItem}><View style={[styles.swatch, { backgroundColor: color }]} /><Text style={[styles.scaleLabel, { color: colors.muted }]}>{label}</Text></View>)}</View><Text style={[styles.scaleLabel, { color: colors.muted }]}>0 mm is transparent; dashed cells have no model sample. Bands are not official hazard thresholds.</Text></View>}
      {weatherLayers.includes('wind') && <View style={[styles.scale, compact && styles.compactScale]}><Text style={[styles.scaleTitle, { color: colors.text }]}>Forecast wind · km/h</Text><View style={styles.scaleRow}>{[['#5142A5', '0'], ['#3587CF', '15'], ['#42B99B', '35'], ['#E7D24C', '60'], ['#F28C28', '90'], ['#D53675', '120+']].map(([color, label]) => <View key={label} style={styles.scaleItem}><View style={[styles.swatch, { backgroundColor: color }]} /><Text style={[styles.scaleLabel, { color: colors.muted }]}>{label}</Text></View>)}</View><Text style={[styles.scaleLabel, { color: colors.muted }]}>Arrows show wind direction; dashes show flow.</Text></View>}
    </Card>
  </>;
}

const styles = StyleSheet.create({ card: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 }, compactCard: { flexDirection: 'column', flexWrap: 'nowrap', gap: 3, padding: 8 }, item: { minHeight: 26, flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 150 }, compactItem: { minHeight: 24, minWidth: 0 }, symbol: { width: 20, textAlign: 'center', fontSize: 16 }, label: { fontSize: 11, fontWeight: '500' }, scale: { width: '100%', gap: 5, marginTop: 5 }, compactScale: { marginTop: 8 }, scaleTitle: { fontSize: 10, fontWeight: '700' }, scaleRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, scaleItem: { alignItems: 'center', gap: 2 }, swatch: { width: 24, height: 8, borderRadius: 3 }, scaleLabel: { fontSize: 8 } });
