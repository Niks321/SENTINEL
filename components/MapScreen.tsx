import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import MapCanvas from './MapCanvas';
import { useDeviceLocation } from '../hooks/useDeviceLocation';
import { CITIZEN_ALLOWED_MAP_TYPES, isEvacuationRouteTrigger, subscribeActiveWarning, subscribeLatestBroadcast, subscribeMapFeatures, type ActiveWarning, type MapFeature, type SafetyBroadcast } from '../lib/responderService';
import { findRoadEvacuationRoute, formatDistance, formatDuration } from '../lib/evacuationPlanner';
import { getMapWeatherErrorMessage, toggleMapWeatherLayer, type ForecastModel, type MapBaseLayer, type MapOverlay, type MapWeatherLayer } from '../lib/mapTypes';
import { MapLegend } from './MapLegend';
import { MapLayerControls } from './MapLayerControls';
import { MAPTILER_API_KEY } from '../lib/mapConfig';
import { MapForecastTimeline } from './MapForecastTimeline';

export default function MapScreen() {
  const { width } = useWindowDimensions();
  const routeParams = useLocalSearchParams<{ evacuationRoute?: string; triggerId?: string }>();
  const { location, placeName } = useDeviceLocation();
  const [sharedFeatures, setSharedFeatures] = useState<MapFeature[]>([]);
  const [alerts, setAlerts] = useState<SafetyBroadcast[]>([]);
  const [activeWarning, setActiveWarning] = useState<ActiveWarning | null>(null);
  const [evacuationRoute, setEvacuationRoute] = useState<MapOverlay | null>(null);
  const [evacuationMessage, setEvacuationMessage] = useState('');
  const [routing, setRouting] = useState(false);
  const [routeTriggerId, setRouteTriggerId] = useState('');
  const [baseLayer, setBaseLayer] = useState<MapBaseLayer>(MAPTILER_API_KEY ? 'satellite' : 'street');
  const [weatherLayers, setWeatherLayers] = useState<MapWeatherLayer[]>(['satelliteLive', 'typhoons']);
  const [forecastHour, setForecastHour] = useState(6);
  const [forecastModel, setForecastModel] = useState<ForecastModel>('icon');
  const [showLayers, setShowLayers] = useState(() => width >= 900);
  const [showLegend, setShowLegend] = useState(false);
  const [mapError, setMapError] = useState('');
  const isFocused = useIsFocused();
  const routedWarning = useRef('');
  const wide = width >= 900;

  useEffect(() => {
    try {
      return subscribeMapFeatures(
        values => setSharedFeatures(
          Object.entries(values)
            .map(([id, item]) => ({ ...item, id }))
            .filter(feature => CITIZEN_ALLOWED_MAP_TYPES.has(feature.type)),
        ),
        () => setSharedFeatures([]),
      );
    } catch { return undefined; }
  }, []);

  useEffect(() => {
    let initialLoad = true;
    let seenId = '';
    try { return subscribeLatestBroadcast(item => {
      setAlerts(item ? [item] : []);
      if (initialLoad) { seenId = item?.id ?? ''; initialLoad = false; return; }
      const recentEnoughToRoute = Boolean(item && Number.isFinite(item.createdAt) && Date.now() - item.createdAt <= 5 * 60 * 1000 && item.createdAt <= Date.now() + 60_000);
      if (item && item.id !== seenId && recentEnoughToRoute && isEvacuationRouteTrigger(item)) setRouteTriggerId(item.id);
      seenId = item?.id ?? '';
    }, () => undefined); }
    catch { return undefined; }
  }, []);

  useEffect(() => {
    try { return subscribeActiveWarning(setActiveWarning, () => undefined); }
    catch { return undefined; }
  }, []);

  const activeLevel = activeWarning?.warningLevel && activeWarning.warningLevel !== 'none' ? activeWarning.warningLevel : null;
  const displayFeatures = useMemo(() => sharedFeatures.map(feature => feature.type === 'danger' ? { ...feature, warningLevel: activeWarning ? (activeWarning.warningLevel === 'none' ? 'green' : activeWarning.warningLevel) : feature.warningLevel ?? 'green' } : feature), [sharedFeatures, activeWarning]);
  const evacuationAlert = activeLevel === 'red' ? alerts[0] : alerts.find(alert => alert.category?.toLowerCase().includes('evacuation'));
  const overlays = useMemo<MapOverlay[]>(() => [
    ...displayFeatures.map(feature => ({ ...feature, type: feature.type })),
    ...(evacuationRoute ? [evacuationRoute] : []),
  ], [displayFeatures, evacuationRoute]);
  const planEvacuation = useCallback(async () => {
    if (!location) { setEvacuationMessage('Turn on location to plan from your current position.'); return; }
    if (routing) return;
    setRouting(true);
    setEvacuationMessage('Finding a road-network route and checking marked danger zones...');
    const person = { id: 'citizen-current-location', name: 'Your location', latitude: location.coords.latitude, longitude: location.coords.longitude, priority: 'other' as const, reason: 'Current device location', priorityPoints: 0, supportNeeds: [], source: 'citizen' as const };
    try {
      const route = await findRoadEvacuationRoute(person, displayFeatures);
      if (!route) {
        setEvacuationRoute(null);
        setEvacuationMessage('No road route avoiding all marked danger zones was returned. Ask your local response team for directions.');
        return;
      }
      setMapError('');
      setEvacuationRoute({ id: 'citizen-evacuation-route', type: 'route', name: `Suggested road route to ${route.shelter.name}`, latitude: person.latitude, longitude: person.longitude, coordinates: route.coordinates, destinationName: route.shelter.name, destinationLatitude: route.shelter.latitude, destinationLongitude: route.shelter.longitude, description: `${formatDistance(route.distanceMeters)} - ${formatDuration(route.durationSeconds)}. Public road-network suggestion; closures and flooding are not verified.` });
      setEvacuationMessage(`${route.shelter.name} - ${formatDistance(route.distanceMeters)} - ${formatDuration(route.durationSeconds)}. Check with responders before travel.`);
    } catch (error) {
      setEvacuationRoute(null);
      setEvacuationMessage(error instanceof Error ? error.message : 'Road routing failed. Ask your local response team for directions.');
    } finally { setRouting(false); }
  }, [displayFeatures, location, routing]);
  useEffect(() => {
    const warningId = activeWarning?.broadcastId ?? String(activeWarning?.updatedAt ?? '');
    const commandId = routeTriggerId || (routeParams.evacuationRoute === '1' ? routeParams.triggerId || 'route-request' : '');
    const requestId = commandId ? `route:${commandId}` : activeLevel === 'red' && warningId ? `warning:${warningId}` : '';
    if (!location || !requestId || routedWarning.current === requestId) return;
    routedWarning.current = requestId;
    void planEvacuation();
    if (routeParams.evacuationRoute === '1') router.setParams({ evacuationRoute: undefined, triggerId: undefined });
  }, [activeLevel, activeWarning?.broadcastId, activeWarning?.updatedAt, location, planEvacuation, routeTriggerId, routeParams.evacuationRoute, routeParams.triggerId]);
  const toggleWeatherLayer = (layer: MapWeatherLayer) => {
    setMapError('');
    setWeatherLayers(current => toggleMapWeatherLayer(current, layer));
  };
  const retryWeatherLayers = () => { const active = weatherLayers; setMapError(''); setWeatherLayers([]); setTimeout(() => setWeatherLayers(active), 80); };

  return <SafeAreaView style={[styles.screen, { backgroundColor: '#16324F' }]} edges={['top']}>
    <View style={StyleSheet.absoluteFill}>
      <MapCanvas location={location} isFocused={isFocused} overlays={overlays} baseLayer={baseLayer} weatherLayers={weatherLayers} forecastHour={forecastHour} forecastModel={forecastModel} onWeatherLayerError={layer => setMapError(getMapWeatherErrorMessage(layer))} onSatelliteLayerError={() => setMapError('Satellite imagery could not load. Retry the layer or check your connection.')} />
    </View>
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      <View style={[styles.brandBar, { backgroundColor: '#16324FF2', borderColor: '#FFFFFF35' }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Return to citizen dashboard" onPress={() => router.replace('/(tabs)')} style={styles.brandMark}><MaterialCommunityIcons name="shield-check" size={20} color="#FF6B35" /></Pressable>
        <View style={styles.headingCopy}><Text style={styles.kicker}>SENTINEL · COMMUNITY MAP</Text><Text numberOfLines={1} style={styles.place}>{placeName || 'Philippines'}</Text></View>
        <Pressable accessibilityRole="button" accessibilityLabel="Open weather and hazards" onPress={() => router.push('/(tabs)/weather')} style={styles.headerAction}><MaterialCommunityIcons name="weather-partly-rainy" size={21} color="#FFFFFF" /></Pressable>
      </View>

      <View pointerEvents="box-none" style={[styles.leftDock, wide && styles.leftDockWide]}>
        {(showLayers || showLegend) ? <View style={[styles.layerPanel, { backgroundColor: '#16324FF2', borderColor: '#FFFFFF35', width: wide ? 272 : Math.min(300, width - 24) }]}>
          <View style={styles.panelHeading}><View style={styles.panelTabs}><Pressable accessibilityRole="button" accessibilityState={{ selected: showLayers }} onPress={() => { setShowLayers(true); setShowLegend(false); }} style={[styles.panelTab, showLayers && styles.panelTabSelected]}><MaterialCommunityIcons name="layers-outline" size={15} color={showLayers ? '#16324F' : '#FFFFFF'} /><Text style={[styles.layersButtonText, showLayers && styles.panelTabTextSelected]}>Layers</Text></Pressable><Pressable accessibilityRole="button" accessibilityState={{ selected: showLegend }} onPress={() => { setShowLegend(true); setShowLayers(false); }} style={[styles.panelTab, showLegend && styles.panelTabSelected]}><MaterialCommunityIcons name="map-legend" size={15} color={showLegend ? '#16324F' : '#FFFFFF'} /><Text style={[styles.layersButtonText, showLegend && styles.panelTabTextSelected]}>Legend</Text></Pressable></View><Pressable accessibilityRole="button" accessibilityLabel="Hide map tools" onPress={() => { setShowLayers(false); setShowLegend(false); }} style={styles.iconButton}><MaterialCommunityIcons name="chevron-up" size={20} color="#EAF0F3" /></Pressable></View>
          {showLayers ? <><ScrollView style={styles.layerScroll} nestedScrollEnabled showsVerticalScrollIndicator={false}><MapLayerControls baseLayer={baseLayer} weatherLayers={weatherLayers} satelliteAvailable={Boolean(MAPTILER_API_KEY)} onBaseLayerChange={setBaseLayer} onWeatherLayerToggle={toggleWeatherLayer} /></ScrollView>{mapError ? <View style={styles.errorRow}><Text accessibilityRole="alert" style={[styles.error, { flex: 1 }]}>{mapError}</Text><Pressable accessibilityRole="button" onPress={retryWeatherLayers} style={styles.retryButton}><Text style={styles.retryText}>Retry</Text></Pressable></View> : null}</> : <ScrollView style={styles.legendScroll} nestedScrollEnabled showsVerticalScrollIndicator={false}><MapLegend audience="citizen" compact weatherLayers={weatherLayers} /></ScrollView>}
        </View> : <View style={styles.toolToggles}><Pressable accessibilityRole="button" accessibilityLabel="Show map layers" onPress={() => { setShowLayers(true); setShowLegend(false); }} style={styles.layersButton}><MaterialCommunityIcons name="layers-outline" size={19} color="#FFFFFF" /><Text style={styles.layersButtonText}>Layers{weatherLayers.length ? ` · ${weatherLayers.length}` : ''}</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel="Show map legend" onPress={() => { setShowLegend(true); setShowLayers(false); }} style={styles.layersButton}><MaterialCommunityIcons name="map-legend" size={17} color="#FFFFFF" /><Text style={styles.layersButtonText}>Legend</Text></Pressable></View>}
      </View>
      {weatherLayers.some(layer => ['rainForecast', 'wind', 'clouds', 'temperature', 'humidity', 'pressure'].includes(layer)) && <MapForecastTimeline hour={forecastHour} onChange={setForecastHour} model={forecastModel} onModelChange={setForecastModel} />}
      {evacuationAlert && <View style={[styles.evacuationCard, { backgroundColor: '#711F27F2', borderColor: '#FFD2D2' }]}><View style={{ flex: 1 }}><Text style={styles.evacuationTitle}>{evacuationAlert.title}</Text><Text numberOfLines={2} style={styles.evacuationMessage}>{evacuationAlert.message}</Text>{evacuationMessage ? <Text style={styles.evacuationStatus}>{evacuationMessage}</Text> : null}</View><Pressable accessibilityRole="button" onPress={() => void planEvacuation()} disabled={routing} style={[styles.evacuationButton, routing && { opacity: .65 }]}><MaterialCommunityIcons name="directions" size={17} color="#711F27" /><Text style={styles.evacuationButtonText}>{routing ? 'Finding route…' : evacuationRoute ? 'Update route' : 'Find center'}</Text></Pressable></View>}
      {sharedFeatures.length > 0 && <View pointerEvents="none" style={[styles.featureBadge, { bottom: weatherLayers.some(layer => ['rainForecast', 'wind', 'clouds', 'temperature', 'humidity', 'pressure'].includes(layer)) ? 66 : 12 }]}><MaterialCommunityIcons name="map-marker-multiple" size={14} color="#EAF0F3" /><Text style={styles.hintText}>{sharedFeatures.length} community markers</Text></View>}
    </View>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, overflow: 'hidden' },
  brandBar: { position: 'absolute', top: 8, left: 12, right: 12, maxWidth: 530, alignSelf: 'center', minHeight: 58, borderRadius: 16, borderWidth: 1, paddingHorizontal: 9, flexDirection: 'row', alignItems: 'center', gap: 9, elevation: 8 },
  brandMark: { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF17' },
  headingCopy: { flex: 1, gap: 2 }, kicker: { color: '#BDCCCE', fontSize: 9, fontWeight: '800', letterSpacing: 1 }, place: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  headerAction: { width: 40, height: 40, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF17' },
  leftDock: { position: 'absolute', top: 78, left: 12, maxHeight: '78%' }, leftDockWide: { top: 80 },
  layerPanel: { borderWidth: 1, borderRadius: 13, paddingHorizontal: 11, paddingVertical: 8, elevation: 9, maxHeight: '100%' },
  layerScroll: { flexShrink: 1 },
  panelHeading: { minHeight: 38, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, panelTitle: { color: '#BBC8CC', fontSize: 10, fontWeight: '900', letterSpacing: 1 },
  panelTabs: { flexDirection: 'row', gap: 5 }, panelTab: { minHeight: 32, borderRadius: 8, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#FFFFFF12' }, panelTabSelected: { backgroundColor: '#FF6B35' }, panelTabTextSelected: { color: '#16324F' }, toolToggles: { flexDirection: 'row', gap: 7 },
  iconButton: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  layersButton: { minHeight: 44, borderRadius: 11, backgroundColor: '#16324FF2', borderColor: '#FFFFFF35', borderWidth: 1, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', gap: 7, elevation: 8 }, layersButtonText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  errorRow: { flexDirection: 'row', alignItems: 'center', gap: 6 }, error: { color: '#FFD3C8', fontSize: 11, lineHeight: 16, paddingHorizontal: 3, paddingBottom: 4 }, retryButton: { minHeight: 34, borderRadius: 7, backgroundColor: '#FF6B35', paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' }, retryText: { color: '#16324F', fontSize: 10, fontWeight: '800' },
  legendScroll: { flexShrink: 1, maxHeight: 250 },
  featureBadge: { position: 'absolute', right: 12, bottom: 12, borderRadius: 8, backgroundColor: '#16324FD9', paddingHorizontal: 9, minHeight: 31, flexDirection: 'row', alignItems: 'center', gap: 5 }, hintText: { color: '#FFFFFF', fontSize: 10, fontWeight: '600' },
  evacuationCard: { position: 'absolute', left: 12, right: 12, bottom: 72, maxWidth: 540, alignSelf: 'center', borderWidth: 1, borderRadius: 12, padding: 10, flexDirection: 'row', alignItems: 'center', gap: 10, elevation: 12 }, evacuationTitle: { color: '#FFFFFF', fontSize: 12, fontWeight: '900' }, evacuationMessage: { color: '#FFE9E9', fontSize: 10, lineHeight: 14, marginTop: 3 }, evacuationStatus: { color: '#FFFFFF', fontSize: 9, lineHeight: 13, marginTop: 4 }, evacuationButton: { minHeight: 40, borderRadius: 9, backgroundColor: '#FFFFFF', paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 }, evacuationButtonText: { color: '#711F27', fontSize: 10, fontWeight: '800' },
});
