import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { MapBaseLayer, MapWeatherLayer } from '../lib/mapTypes';

const weatherOptions: { id: MapWeatherLayer; label: string; hint: string; icon: keyof typeof MaterialCommunityIcons.glyphMap }[] = [
  { id: 'satelliteLive', label: 'Satellite cloud imagery', hint: 'Himawari-9 infrared - about 40 min delay', icon: 'satellite-variant' },
  { id: 'satelliteRain', label: 'Satellite rainfall', hint: 'NASA GPM IMERG - 30-minute rate estimate (~4 h delay)', icon: 'weather-rainy' },
  { id: 'rain', label: 'Rain radar', hint: 'RainViewer · observed, recent 2 hours', icon: 'weather-pouring' },
  { id: 'rainForecast', label: 'Precipitation', hint: 'Open-Meteo - selected model, hourly total', icon: 'weather-rainy' },
  { id: 'wind', label: 'Wind', hint: 'Forecast speed and direction', icon: 'weather-windy' },
  { id: 'clouds', label: 'Cloud cover', hint: 'Forecast estimate', icon: 'weather-cloudy' },
  { id: 'temperature', label: 'Temperature', hint: 'Forecast at 2 m', icon: 'thermometer' },
  { id: 'humidity', label: 'Humidity', hint: 'Forecast relative humidity', icon: 'water-percent' },
  { id: 'pressure', label: 'Pressure', hint: 'Forecast sea-level pressure', icon: 'gauge' },
];
const stormOption: (typeof weatherOptions)[number] = { id: 'typhoons', label: 'Cyclones', hint: 'GDACS alerts and tracks', icon: 'weather-hurricane' };

function LayerRow({ label, hint, icon, selected, disabled, onPress }: { label: string; hint?: string; icon: keyof typeof MaterialCommunityIcons.glyphMap; selected: boolean; disabled?: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ selected, disabled }} onPress={onPress} disabled={disabled} style={({ pressed }) => [styles.row, selected && styles.selected, disabled && styles.disabled, pressed && !disabled && styles.pressed]}>
    <MaterialCommunityIcons name={icon} size={19} color={selected ? '#FFFFFF' : '#D9E3E7'} />
    <View style={styles.copy}><Text style={styles.label}>{label}</Text>{hint ? <Text numberOfLines={1} style={styles.hint}>{hint}</Text> : null}</View>
    {selected ? <MaterialCommunityIcons name="check" size={18} color="#FFFFFF" /> : null}
  </Pressable>;
}

export function MapLayerControls({ baseLayer, weatherLayers, satelliteAvailable, onBaseLayerChange, onWeatherLayerToggle }: { baseLayer: MapBaseLayer; weatherLayers: MapWeatherLayer[]; satelliteAvailable: boolean; onBaseLayerChange: (layer: MapBaseLayer) => void; onWeatherLayerToggle: (layer: MapWeatherLayer) => void }) {
  return <View style={styles.container}>
    <Text style={styles.groupLabel}>BASE MAP</Text>
    <LayerRow label="Street map" icon="map-outline" selected={baseLayer === 'street'} onPress={() => onBaseLayerChange('street')} />
    <LayerRow label="Satellite" hint={satelliteAvailable ? 'Satellite imagery' : 'Requires MapTiler key'} icon="satellite-variant" selected={baseLayer === 'satellite'} disabled={!satelliteAvailable} onPress={() => onBaseLayerChange('satellite')} />
    <Text style={[styles.groupLabel, styles.weatherLabel]}>LIVE MAPS</Text>
    {weatherOptions.slice(0, 3).map(option => <LayerRow key={option.id} label={option.label} hint={option.hint} icon={option.icon} selected={weatherLayers.includes(option.id)} onPress={() => onWeatherLayerToggle(option.id)} />)}
    <Text style={[styles.groupLabel, styles.weatherLabel]}>FORECAST MAPS - NEXT 72 HOURS</Text>
    {weatherOptions.slice(3).map(option => <LayerRow key={option.id} label={option.label} hint={option.hint} icon={option.icon} selected={weatherLayers.includes(option.id)} onPress={() => onWeatherLayerToggle(option.id)} />)}
    <Text style={[styles.groupLabel, styles.weatherLabel]}>DISASTER TRACKS</Text>
    <LayerRow label={stormOption.label} hint={stormOption.hint} icon={stormOption.icon} selected={weatherLayers.includes(stormOption.id)} onPress={() => onWeatherLayerToggle(stormOption.id)} />
    <Text style={styles.footer}>Radar is observed reflectivity. Satellite layers are estimates. Forecast layers are model guidance. Follow PAGASA and local warnings.</Text>
  </View>;
}

const styles = StyleSheet.create({
  container: { gap: 3, paddingBottom: 3 }, groupLabel: { color: '#AABABD', fontSize: 9, fontWeight: '900', letterSpacing: 1, marginTop: 4, marginLeft: 4 }, weatherLabel: { marginTop: 10 },
  row: { minHeight: 47, borderRadius: 10, paddingHorizontal: 9, flexDirection: 'row', alignItems: 'center', gap: 9 }, selected: { backgroundColor: '#FFFFFF36' }, disabled: { opacity: 0.48 }, pressed: { backgroundColor: '#FFFFFF24' }, copy: { flex: 1, gap: 2 }, label: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' }, hint: { color: '#C3D0D3', fontSize: 9 }, footer: { color: '#B7C4C7', fontSize: 9, lineHeight: 13, paddingHorizontal: 5, marginTop: 6 },
});
