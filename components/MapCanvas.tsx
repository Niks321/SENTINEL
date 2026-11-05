import { StyleSheet, Text, View } from 'react-native';
import type { LocationObject } from 'expo-location';
import { useTheme } from '../theme';
import type { ForecastModel, MapBaseLayer, MapOverlay, MapWeatherLayer } from '../lib/mapTypes';

export default function MapCanvas({ location, isFocused: _isFocused = true, overlays = [], onMapPress, baseLayer: _baseLayer = 'street', weatherLayers: _weatherLayers = [], drawingMode: _drawingMode = false, forecastHour: _forecastHour = 3, forecastModel: _forecastModel = 'icon' }: { location: LocationObject | null; isFocused?: boolean; overlays?: MapOverlay[]; onMapPress?: (point: { latitude: number; longitude: number }) => void; baseLayer?: MapBaseLayer; weatherLayers?: MapWeatherLayer[]; drawingMode?: boolean; forecastHour?: number; forecastModel?: ForecastModel; onWeatherLayerError?: (layer?: string) => void; onSatelliteLayerError?: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.fallback, { backgroundColor: colors.surfaceAlt }]}>
      <Text style={{ color: colors.muted, textAlign: 'center' }}>
        {location ? 'Map view is not supported on this platform.' : 'Waiting for your location.'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({ fallback: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16 } });
