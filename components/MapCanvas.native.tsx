import { useCallback, useEffect, useMemo, useRef, type ForwardRefExoticComponent, type RefAttributes } from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { WebView } from 'react-native-webview';
import type { LocationObject } from 'expo-location';
import { createMapHtml } from '../lib/mapHtml';
import type { ForecastModel, MapBaseLayer, MapOverlay, MapWeatherLayer } from '../lib/mapTypes';

type MapWebViewHandle = { injectJavaScript: (script: string) => void };
type NativeMapWebViewProps = {
  originWhitelist: string[];
  source: { html: string };
  javaScriptEnabled: boolean;
  domStorageEnabled: boolean;
  scrollEnabled: boolean;
  bounces: boolean;
  onLoadEnd: () => void;
  onMessage: (event: { nativeEvent: { data: string } }) => void;
  style: StyleProp<ViewStyle>;
};

export default function MapCanvas({ location, isFocused = true, overlays = [], onMapPress, onWeatherLayerError, onSatelliteLayerError, baseLayer = 'street', weatherLayers = [], drawingMode = false, forecastHour = 3, forecastModel = 'icon' }: { location: LocationObject | null; isFocused?: boolean; overlays?: MapOverlay[]; onMapPress?: (point: { latitude: number; longitude: number }) => void; onWeatherLayerError?: (layer?: string) => void; onSatelliteLayerError?: () => void; baseLayer?: MapBaseLayer; weatherLayers?: MapWeatherLayer[]; drawingMode?: boolean; forecastHour?: number; forecastModel?: ForecastModel }) {
  const webViewRef = useRef<MapWebViewHandle | null>(null);
  const loadedRef = useRef(false);
  const centeredWhileFocusedRef = useRef(false);
  const mapHtml = useMemo(() => createMapHtml(), []);
  const updateLayers = useCallback(() => {
    webViewRef.current?.injectJavaScript(`window.updateSentinelMapLayers(${JSON.stringify({ baseLayer, weatherLayers, drawingMode, forecastHour, forecastModel })}); true;`);
  }, [baseLayer, weatherLayers, drawingMode, forecastHour, forecastModel]);

  const updateLocation = useCallback(() => {
    if (!location) return;
    const point = JSON.stringify({
      latitude: location.coords.latitude,
      longitude: location.coords.longitude,
      accuracy: location.coords.accuracy,
    });
    webViewRef.current?.injectJavaScript(`window.updateSentinelLocation(${point}); true;`);
  }, [location]);

  const centerOnLocation = useCallback(() => {
    if (!isFocused) { centeredWhileFocusedRef.current = false; return; }
    if (!location || !loadedRef.current || centeredWhileFocusedRef.current) return;
    centeredWhileFocusedRef.current = true;
    webViewRef.current?.injectJavaScript('window.centerSentinelOnLocation(); true;');
  }, [isFocused, location]);

  const updateOverlays = useCallback(() => {
    const features = JSON.stringify(overlays).replace(/</g, '\\u003c');
    webViewRef.current?.injectJavaScript(`window.updateSentinelOverlays(${features}); true;`);
  }, [overlays]);

  const handleMessage = useCallback((event: { nativeEvent: { data: string } }) => {
    try {
      const message = JSON.parse(event.nativeEvent.data);
      if (message.type === 'sentinel-map-click' && onMapPress) onMapPress(message.point);
      if (message.type === 'sentinel-weather-layer-error') onWeatherLayerError?.(message.layer);
      if (message.type === 'sentinel-satellite-layer-error') onSatelliteLayerError?.();
    } catch { /* Ignore unrelated map web messages. */ }
  }, [onMapPress, onWeatherLayerError, onSatelliteLayerError]);

  useEffect(() => { updateLocation(); }, [updateLocation]);
  useEffect(() => { centerOnLocation(); }, [centerOnLocation]);
  useEffect(() => { updateOverlays(); }, [updateOverlays]);
  useEffect(() => { updateLayers(); }, [updateLayers]);

  const NativeMapWebView = WebView as unknown as ForwardRefExoticComponent<NativeMapWebViewProps & RefAttributes<MapWebViewHandle>>;
  return <NativeMapWebView
    ref={webViewRef}
    originWhitelist={['*']}
    source={{ html: mapHtml }}
    javaScriptEnabled
    domStorageEnabled
    scrollEnabled={false}
    bounces={false}
    onLoadEnd={() => { loadedRef.current = true; updateLocation(); updateOverlays(); updateLayers(); centerOnLocation(); }}
    onMessage={handleMessage}
    style={styles.webView}
  />;
}

const styles = StyleSheet.create({ webView: { flex: 1, backgroundColor: '#e9eef5' } });
