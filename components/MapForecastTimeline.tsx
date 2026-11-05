import { useEffect, useState } from 'react';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { ForecastModel } from '../lib/mapTypes';

// Include short lead times for immediate planning, then spread out across the next 72 hours.
const forecastHours = [0, 1, 3, 6, 12, 24, 48, 72];

function formatForecastHour(hour: number) {
  if (hour === 0) return '0 h lead';
  if (hour < 24) return `+${hour} h`;
  const days = Math.floor(hour / 24);
  const remainder = hour % 24;
  return remainder ? `+${days}d ${remainder}h` : `+${days}d`;
}

export function MapForecastTimeline({ hour, onChange, model, onModelChange }: { hour: number; onChange: (hour: number) => void; model: ForecastModel; onModelChange: (model: ForecastModel) => void }) {
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      const index = forecastHours.indexOf(hour);
      onChange(forecastHours[(index + 1) % forecastHours.length]);
    }, 2500);
    return () => clearInterval(timer);
  }, [playing, hour, onChange]);

  const shift = (direction: -1 | 1) => {
    const index = Math.max(0, forecastHours.indexOf(hour));
    onChange(forecastHours[(index + direction + forecastHours.length) % forecastHours.length]);
  };

  return <View style={styles.container}>
    <View style={styles.models}>{(['icon', 'gfs'] as const).map(value => <Pressable key={value} accessibilityRole="button" accessibilityLabel={`Use ${value.toUpperCase()} forecast model`} accessibilityState={{ selected: model === value }} onPress={() => onModelChange(value)} style={[styles.modelButton, model === value && styles.modelSelected]}><Text style={[styles.modelText, model === value && styles.modelTextSelected]}>{value.toUpperCase()}</Text></Pressable>)}</View>
    <Pressable accessibilityRole="button" accessibilityLabel="Previous forecast time" onPress={() => shift(-1)} style={styles.button}><MaterialCommunityIcons name="skip-previous" size={19} color="#FFFFFF" /></Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel={playing ? 'Pause forecast timeline' : 'Play forecast timeline'} onPress={() => setPlaying(value => !value)} style={styles.playButton}><MaterialCommunityIcons name={playing ? 'pause' : 'play'} size={21} color="#FFFFFF" /></Pressable>
    <Text style={styles.time}>{formatForecastHour(hour)}</Text>
    <View style={styles.track}>{forecastHours.map(value => <Pressable accessibilityRole="button" accessibilityLabel={value === 0 ? 'Show current model estimate' : `Show forecast ${formatForecastHour(value)} ahead`} key={value} onPress={() => onChange(value)} style={[styles.tick, hour === value && styles.activeTick]} />)}</View>
    <Pressable accessibilityRole="button" accessibilityLabel="Next forecast time" onPress={() => shift(1)} style={styles.button}><MaterialCommunityIcons name="skip-next" size={19} color="#FFFFFF" /></Pressable>
  </View>;
}

const styles = StyleSheet.create({
  container: { position: 'absolute', bottom: 10, alignSelf: 'center', minHeight: 50, borderRadius: 16, paddingHorizontal: 9, backgroundColor: '#172331E8', borderWidth: 1, borderColor: '#FFFFFF2B', flexDirection: 'row', alignItems: 'center', gap: 6, elevation: 10 },
  models: { flexDirection: 'row', gap: 3, padding: 3, backgroundColor: '#FFFFFF14', borderRadius: 9 }, modelButton: { minHeight: 32, justifyContent: 'center', paddingHorizontal: 7, borderRadius: 7 }, modelSelected: { backgroundColor: '#F4C75E' }, modelText: { color: '#E7EDF2', fontSize: 9, fontWeight: '700' }, modelTextSelected: { color: '#172331' },
  button: { width: 32, height: 38, alignItems: 'center', justifyContent: 'center' },
  playButton: { width: 36, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: '#FFFFFF20' },
  time: { minWidth: 38, color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  track: { width: 74, flexDirection: 'row', alignItems: 'center', gap: 5 },
  tick: { flex: 1, height: 5, borderRadius: 4, backgroundColor: '#91A2B2' },
  activeTick: { height: 8, backgroundColor: '#F4C75E' },
});
