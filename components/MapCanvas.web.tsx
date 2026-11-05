import { createElement, type ElementType, useCallback, useEffect, useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import type { LocationObject } from 'expo-location';
import { createMapHtml } from '../lib/mapHtml';
import type { ForecastModel, MapBaseLayer, MapOverlay, MapWeatherLayer } from '../lib/mapTypes';

export default function MapCanvas({ location, isFocused = true, overlays = [], onMapPress, onWeatherLayerError, onSatelliteLayerError, baseLayer = 'street', weatherLayers = [], drawingMode = false, forecastHour = 3, forecastModel = 'icon' }: { location: LocationObject | null; isFocused?: boolean; overlays?: MapOverlay[]; onMapPress?: (point: { latitude: number; longitude: number }) => void; onWeatherLayerError?: (layer?: string) => void; onSatelliteLayerError?: () => void; baseLayer?: MapBaseLayer; weatherLayers?: MapWeatherLayer[]; drawingMode?: boolean; forecastHour?: number; forecastModel?: ForecastModel }) {
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const loadedRef = useRef(false);
  const centeredWhileFocusedRef = useRef(false);
  const mapHtml = useMemo(() => createMapHtml(), []);
  const sendLayers = useCallback(() => frameRef.current?.contentWindow?.postMessage({ type: 'sentinel-map-layers', baseLayer, weatherLayers, drawingMode, forecastHour, forecastModel }, '*'), [baseLayer, weatherLayers, drawingMode, forecastHour, forecastModel]);
  const sendLocation = useCallback(() => {
    if (!location) return;
    const point = JSON.stringify({
      latitude: location.coords.latitude,
      longitude: location.coords.longitude,
      accuracy: location.coords.accuracy,
    });
    frameRef.current?.contentWindow?.postMessage({ type: 'sentinel-location', point }, '*');
  }, [location]);

  const centerOnLocation = useCallback(() => {
    if (!isFocused) { centeredWhileFocusedRef.current = false; return; }
    if (!location || !loadedRef.current || centeredWhileFocusedRef.current) return;
    centeredWhileFocusedRef.current = true;
    frameRef.current?.contentWindow?.postMessage({ type: 'sentinel-center-location' }, '*');
  }, [isFocused, location]);

  const sendOverlays = useCallback(() => {
    const encoded = JSON.stringify(overlays).replace(/</g, '\\u003c');
    frameRef.current?.contentWindow?.postMessage({ type: 'sentinel-overlays', overlays: encoded }, '*');
  }, [overlays]);

  useEffect(() => { sendLocation(); }, [sendLocation]);
  useEffect(() => { centerOnLocation(); }, [centerOnLocation]);
  useEffect(() => { sendOverlays(); }, [sendOverlays]);
  useEffect(() => { sendLayers(); }, [sendLayers]);
  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.data?.type === 'sentinel-map-click' && onMapPress) onMapPress(event.data.point);
      if (event.data?.type === 'sentinel-map-ready') { loadedRef.current = true; sendLocation(); sendOverlays(); sendLayers(); centerOnLocation(); }
      if (event.data?.type === 'sentinel-weather-layer-error') onWeatherLayerError?.(event.data.layer);
      if (event.data?.type === 'sentinel-satellite-layer-error') onSatelliteLayerError?.();
    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [onMapPress, onWeatherLayerError, onSatelliteLayerError, sendLocation, sendOverlays, sendLayers, centerOnLocation]);

  // Web-only iframe DOM integration; native rendering uses MapCanvas.native.tsx.
  // eslint-disable-next-line react-hooks/refs
  const frame = createElement('iframe' as ElementType, {
    ref: frameRef,
    title: 'Live community safety map',
    srcDoc: mapHtml,
    sandbox: 'allow-scripts',
    referrerPolicy: 'strict-origin',
    loading: 'eager',
    onLoad: () => { loadedRef.current = true; sendLocation(); sendOverlays(); sendLayers(); centerOnLocation(); },
    style: { width: '100%', height: '100%', border: 0, display: 'block' },
  });

  return <View style={styles.frame}>{frame}</View>;
}

const styles = StyleSheet.create({ frame: { flex: 1 } });
