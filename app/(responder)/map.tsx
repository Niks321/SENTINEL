import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useIsFocused } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import MapCanvas from '../../components/MapCanvas';
import { Card } from '../../components/Card';
import { ResponderHeader } from '../../components/ResponderHeader';
import { SectionTitle } from '../../components/SectionTitle';
import { useResponderData } from '../../hooks/useResponderData';
import { useDeviceLocation } from '../../hooks/useDeviceLocation';
import { useAuth } from '../../providers/AuthProvider';
import { removeMapFeature, saveMapFeature, subscribeActiveWarning, updateDistressSignalStatus, type ActiveWarning, type MapFeature, type WarningLevel } from '../../lib/responderService';
import { getMapWeatherErrorMessage, toggleMapWeatherLayer, type ForecastModel, type MapBaseLayer, type MapOverlay, type MapWeatherLayer } from '../../lib/mapTypes';
import { useTheme } from '../../theme';
import { MapLegend } from '../../components/MapLegend';
import { MapLayerControls } from '../../components/MapLayerControls';
import { MAPTILER_API_KEY } from '../../lib/mapConfig';
import { MapForecastTimeline } from '../../components/MapForecastTimeline';
import { getVulnerableMarkerSymbol, MAP_MARKER_SYMBOLS } from '../../lib/mapMarkerSymbols';
import { buildEvacuationAssignments, buildEvacuationPeople, findRoadEvacuationRoute, formatDistance, formatDuration, type RoadEvacuationRoute } from '../../lib/evacuationPlanner';

type FeatureType = MapFeature['type'];
type Point = { latitude: number; longitude: number };
const markerTools: { type: FeatureType; label: string; icon: keyof typeof MaterialCommunityIcons.glyphMap }[] = [
  { type: 'evacuation', label: 'Evacuation', icon: 'home-group' },
  { type: 'police', label: 'Police', icon: 'police-station' },
  { type: 'fire', label: 'Fire station', icon: 'fire-truck' },
  { type: 'mdrrmo', label: 'MDRRMO', icon: 'lifebuoy' },
  { type: 'vulnerable', label: 'Vulnerable person', icon: 'account-alert-outline' },
];
const vulnerableCategories = ['Senior Citizen', 'Pregnant Woman', 'Children', 'PWD', 'Other vulnerable person'];

function distanceLabel(feature: MapFeature) {
  return feature.radiusMeters ? `${feature.radiusMeters} m radius` : 'Point marker';
}

export default function ResponderMapScreen() {
  const isFocused = useIsFocused();
  const { colors, spacing } = useTheme();
  const { width, height } = useWindowDimensions();
  const { user } = useAuth();
  const { features, signals, locations, citizens, statuses } = useResponderData();
  const { location, placeName } = useDeviceLocation();
  const [type, setType] = useState<FeatureType>('evacuation');
  const [mode, setMode] = useState<'marker' | 'danger' | 'route' | null>(null);
  const [showVulnerable, setShowVulnerable] = useState(true);
  const [drawnPoints, setDrawnPoints] = useState<Point[]>([]);
  const [label, setLabel] = useState('');
  const [warningLevel, setWarningLevel] = useState<WarningLevel | 'green'>('green');
  const [activeWarning, setActiveWarning] = useState<ActiveWarning | null>(null);
  const [vulnerableCategory, setVulnerableCategory] = useState(vulnerableCategories[0]);
  const [showVulnerableCategories, setShowVulnerableCategories] = useState(false);
  const [roadRoutes, setRoadRoutes] = useState<Record<string, RoadEvacuationRoute | null>>({});
  const [routingId, setRoutingId] = useState('');
  const [routeStart, setRouteStart] = useState<Point | null>(null);
  const [saving, setSaving] = useState(false);
  const [updatingSignalId, setUpdatingSignalId] = useState('');
  const [mapMessage, setMapMessage] = useState('Select a tool, then tap the map to place it.');
  const [baseLayer, setBaseLayer] = useState<MapBaseLayer>(MAPTILER_API_KEY ? 'satellite' : 'street');
  const [weatherLayers, setWeatherLayers] = useState<MapWeatherLayer[]>(['satelliteLive', 'typhoons']);
  const [forecastHour, setForecastHour] = useState(6);
  const [forecastModel, setForecastModel] = useState<ForecastModel>('icon');
  const [mapError, setMapError] = useState('');
  const [showLegend, setShowLegend] = useState(false);
  const [showOperations, setShowOperations] = useState(false);
  const [showMapLayers, setShowMapLayers] = useState(width >= 1180);
  const [showEvacuationPlan, setShowEvacuationPlan] = useState(false);
  const vulnerableCitizenIds = useMemo(() => new Set(citizens.filter(citizen => citizen.supportNeeds?.some(need => need.toLowerCase() !== 'no additional assistance needs')).map(citizen => citizen.uid)), [citizens]);
  const evacuationPeople = useMemo(() => buildEvacuationPeople(citizens, statuses, locations, signals, features), [citizens, statuses, locations, signals, features]);
  const citizenNeedsById = useMemo(() => new Map(citizens.map(citizen => [citizen.uid, Array.isArray(citizen.supportNeeds) ? citizen.supportNeeds.filter(need => need.toLowerCase() !== 'no additional assistance needs') : []])), [citizens]);
  const displayFeatures = useMemo(() => features.map(feature => feature.type === 'danger' ? { ...feature, warningLevel: activeWarning ? (activeWarning.warningLevel === 'none' ? 'green' : activeWarning.warningLevel) : feature.warningLevel ?? 'green' } : feature), [features, activeWarning]);
  const evacuationAssignments = useMemo(() => buildEvacuationAssignments(evacuationPeople, displayFeatures), [evacuationPeople, displayFeatures]);

  useEffect(() => {
    try { return subscribeActiveWarning(setActiveWarning, error => setMapError(error.message)); }
    catch (error) { console.warn('Could not subscribe to active map warnings.', error); return undefined; }
  }, []);

  const overlays = useMemo<MapOverlay[]>(() => [
    ...displayFeatures.map(feature => ({ ...feature, type: feature.type })),
    ...(showEvacuationPlan ? evacuationAssignments.flatMap(assignment => { const routed = roadRoutes[assignment.id]; return routed ? [{ id: `evac-route-${assignment.id}`, type: 'route', name: `Road route - ${assignment.name}`, latitude: assignment.latitude, longitude: assignment.longitude, coordinates: routed.coordinates, destinationName: routed.shelter.name, destinationLatitude: routed.shelter.latitude, destinationLongitude: routed.shelter.longitude, description: `${formatDistance(routed.distanceMeters)} - ${formatDuration(routed.durationSeconds)}. Check current local conditions.` }] : []; }) : []),
    ...signals.filter(signal => signal.status !== 'resolved').map(signal => ({ id: signal.signalId, type: 'distress', name: `Distress Ãƒâ€šÃ‚Â· ${signal.name}`, latitude: signal.latitude, longitude: signal.longitude, radiusMeters: signal.radiusMeters, description: signal.status })),
    ...Object.entries(locations).flatMap(([uid, point]) => {
      const vulnerable = vulnerableCitizenIds.has(uid);
      if (vulnerable && !showVulnerable) return [];
      const needs = citizenNeedsById.get(uid) ?? [];
      const accuracy = point.accuracy == null ? 'Accuracy unavailable' : `Approx. ${Math.round(point.accuracy)} m GPS accuracy`;
      return [{ id: `citizen-${uid}`, type: vulnerable ? 'vulnerable' : 'citizen', name: vulnerable ? `Assistance needed · ${needs.join(', ') || 'profile support'}` : 'Sharing live location', latitude: point.latitude, longitude: point.longitude, description: vulnerable ? `${needs.join(', ')} · ${accuracy}` : accuracy }];
    }),
    ...(routeStart ? [{ id: 'route-start-preview', type: 'route', name: 'Route in progress', latitude: routeStart.latitude, longitude: routeStart.longitude, coordinates: [routeStart, ...drawnPoints] }] : []),
    ...(mode === 'danger' && drawnPoints.length ? [{ id: 'danger-draft', type: 'danger', name: 'Danger area draft', latitude: drawnPoints[0].latitude, longitude: drawnPoints[0].longitude, warningLevel, coordinates: drawnPoints }] : []),
    ...((mode === 'danger' || mode === 'route') ? drawnPoints.map((point, index) => ({ id: `drawing-point-${index}`, type: 'draw-point', name: `Drawing point ${index + 1}`, latitude: point.latitude, longitude: point.longitude, pointNumber: index + 1 })) : []),
  ], [displayFeatures, signals, locations, vulnerableCitizenIds, citizenNeedsById, showVulnerable, routeStart, drawnPoints, mode, showEvacuationPlan, evacuationAssignments, roadRoutes, warningLevel]);
  const vulnerableSharingCount = Object.keys(locations).filter(uid => vulnerableCitizenIds.has(uid)).length;
  const retryWeatherLayers = () => { const active = weatherLayers; setMapError(''); setWeatherLayers([]); setTimeout(() => setWeatherLayers(active), 80); }
  const toggleWeatherLayer = (layer: MapWeatherLayer) => { setMapError(''); setWeatherLayers(current => toggleMapWeatherLayer(current, layer)); };

  const saveAtPoint = async (point: Point, coordinates?: Point[]) => {
    if (!user || saving) return;
    const labelText = label.trim();
    const fallbackLabel = [...markerTools, { type: 'danger' as const, label: 'Danger zone', icon: 'alert-outline' as const }, { type: 'route' as const, label: 'Route', icon: 'routes' as const }].find(tool => tool.type === type)?.label ?? 'Map item';
    const count = features.filter(feature => feature.type === type).length + 1;
    const name = labelText || (type === 'route' ? `Response route ${count}` : type === 'vulnerable' ? `${fallbackLabel} - ${vulnerableCategory} ${count}` : `${fallbackLabel} ${count}`);
    setSaving(true);
    try {
      await saveMapFeature(user, {
        type,
        name,
        latitude: point.latitude,
        longitude: point.longitude,
        ...(type === 'danger' ? { warningLevel } : {}),
        ...(type === 'vulnerable' ? { description: `Assistance category: ${vulnerableCategory}` } : {}),
        ...(coordinates ? { coordinates } : {}),
      });
      setLabel('');
      setShowVulnerableCategories(false);
      setRouteStart(null);
      setDrawnPoints([]);
      setMode(null);
      setMapMessage(`${name} added to the map.`);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Check your responder access and internet connection.';
      setMapMessage(`Could not add map item: ${message}`);
    } finally {
      setSaving(false);
    }
  };

  const findRoadRoute = async (assignment: (typeof evacuationAssignments)[number]) => {
    if (routingId) return;
    setRoutingId(assignment.id);
    setMapMessage(`Finding a road-network route for ${assignment.name}...`);
    try {
      const route = await findRoadEvacuationRoute(assignment, displayFeatures);
      setRoadRoutes(current => ({ ...current, [assignment.id]: route }));
      setMapMessage(route ? `Road-network route found for ${assignment.name}. Verify current local conditions.` : 'No road route avoiding all marked danger zones was returned. Ask the local response team for directions.');
    } catch (error) {
      setMapMessage(error instanceof Error ? error.message : 'Road routing failed. Ask the local response team for directions.');
    } finally { setRoutingId(''); }
  };
  const placeOnMap = (point: Point) => {
    if (saving) return;
    if (mode === 'danger') {
      setDrawnPoints(points => [...points, point]);
      setMapMessage(`Outline point ${drawnPoints.length + 1} added. Add more points, then finish the danger area.`);
      return;
    }
    if (mode === 'marker') {
      void saveAtPoint(point);
      return;
    }
    if (mode !== 'route') return;
    if (!routeStart) {
      setRouteStart(point);
      setDrawnPoints([point]);
      setMapMessage('Route start set. Tap more points to shape the route, then finish it.');
      return;
    }
    setDrawnPoints(points => [...points, point]);
    setMapMessage(`Route point ${drawnPoints.length + 1} added. Add more points, then finish the route.`);
  };

  const finishDrawing = () => {
    const minimum = mode === 'danger' ? 3 : 2;
    if (drawnPoints.length < minimum) { setMapMessage(`Add at least ${minimum} points to finish this drawing.`); return; }
    const midpoint = { latitude: drawnPoints.reduce((sum, point) => sum + point.latitude, 0) / drawnPoints.length, longitude: drawnPoints.reduce((sum, point) => sum + point.longitude, 0) / drawnPoints.length };
    void saveAtPoint(midpoint, drawnPoints);
  };

  const removeFeature = async (feature: MapFeature) => {
    setMapMessage(`Removing ${feature.name}...`);
    try { await removeMapFeature(feature.id); setMapMessage(`${feature.name} was deleted from the shared map.`); }
    catch (error) {
      const message = error instanceof Error ? error.message : 'Check database access and internet.';
      setMapMessage(`Could not delete ${feature.name}: ${message}`);
      if (Platform.OS !== 'web') Alert.alert('Could not delete map item', message);
    }
  };
  const deleteFeature = (feature: MapFeature) => {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm(`Delete "${feature.name}" from the shared map?`)) void removeFeature(feature);
      return;
    }
    Alert.alert('Remove map item?', feature.name, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => void removeFeature(feature) },
    ]);
  };
  const changeDistressStatus = async (signal: (typeof signals)[number], status: 'assigned' | 'on_the_way' | 'acknowledged' | 'resolved') => {
    if (!user || updatingSignalId) return;
    setUpdatingSignalId(signal.signalId);
    try {
      await updateDistressSignalStatus(signal, status, user);
      setMapMessage(status === 'resolved' ? 'Distress case closed and removed from the active queue.' : `Distress case updated to "${status.replace('_', ' ')}". The citizen will see this update in the app.`);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Check database access and internet.';
      setMapMessage(`Could not update distress case: ${message}`);
      if (Platform.OS !== 'web') Alert.alert('Update failed', message);
    } finally { setUpdatingSignalId(''); }
  };

  return <SafeAreaView style={{ flex: 1, backgroundColor: colors.background, overflow: 'hidden' }}>
    <View style={StyleSheet.absoluteFill}><MapCanvas location={location} isFocused={isFocused} overlays={overlays} onMapPress={placeOnMap} drawingMode={mode === 'danger' || mode === 'route'} baseLayer={baseLayer} weatherLayers={weatherLayers} forecastHour={forecastHour} forecastModel={forecastModel} onWeatherLayerError={layer => setMapError(getMapWeatherErrorMessage(layer))} onSatelliteLayerError={() => setMapError('Satellite imagery could not load. Retry the layer or check your connection.')} /></View>
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
    {showOperations && <ScrollView style={[styles.operationsPanel, { backgroundColor: `${colors.surface}F2`, borderColor: colors.border, width: Math.min(410, width - 16), maxHeight: Math.min(height * .72, 760), left: 8 }]} contentContainerStyle={{ padding: spacing.base, paddingBottom: 24 }}>
      <ResponderHeader title="Operations map" subtitle="Place response markers and monitor live activity" />
      {mapError ? <Text accessibilityRole="alert" style={{ color: colors.danger, fontSize: 11, paddingVertical: 5 }}>{mapError}</Text> : null}

      <Card style={styles.toolbar}>
        <View style={styles.toolbarTop}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.toolbarTitle, { color: colors.text }]}>Map tools</Text>
            <Text style={[styles.helper, { color: colors.muted }]}>{mapMessage}</Text>
          </View>
          {saving && <ActivityIndicator color={colors.primary} />}
        </View>
        <Text style={[styles.helper, { color: colors.text, marginTop: 12 }]}>What would you like to do?</Text>
        <View style={styles.toolList}>
          {[{ id: 'marker', title: 'Add a marker', icon: 'map-marker-plus-outline' as const }, { id: 'danger', title: 'Draw danger area', icon: 'vector-polygon' as const }, { id: 'route', title: 'Draw route', icon: 'routes' as const }].map(action => <Pressable key={action.id} accessibilityRole="button" accessibilityState={{ selected: mode === action.id }} onPress={() => { setMode(action.id as 'marker' | 'danger' | 'route'); setType(action.id === 'marker' ? 'evacuation' : action.id as FeatureType); setDrawnPoints([]); setRouteStart(null); setMapMessage(action.id === 'marker' ? 'Choose a marker type, then tap its location.' : action.id === 'danger' ? 'Tap the map for each boundary point. Add at least three, then finish.' : 'Tap the map to trace the route, then finish.'); }} style={[styles.tool, { backgroundColor: mode === action.id ? colors.primary : colors.surface, borderColor: mode === action.id ? colors.primary : colors.border }]}><MaterialCommunityIcons name={action.icon} size={18} color={mode === action.id ? '#FFFFFF' : colors.primary} /><Text style={{ color: mode === action.id ? '#FFFFFF' : colors.text, fontSize: 12, fontWeight: '700' }}>{action.title}</Text></Pressable>)}
          <Pressable accessibilityRole="button" accessibilityLabel={`${showVulnerable ? 'Hide' : 'Show'} ${vulnerableSharingCount} citizens with assistance needs who are sharing location`} onPress={() => setShowVulnerable(value => !value)} style={[styles.tool, { backgroundColor: showVulnerable ? colors.blueSurface : colors.surface, borderColor: colors.border }]}><MaterialCommunityIcons name="account-alert-outline" size={18} color="#7B4EA3" /><Text style={{ color: colors.text, fontSize: 12, fontWeight: '600' }}>{showVulnerable ? 'Hide' : 'Show'} vulnerable ({vulnerableSharingCount})</Text></Pressable>
          <Pressable accessibilityRole="button" accessibilityState={{ selected: showEvacuationPlan }} onPress={() => { setShowEvacuationPlan(value => !value); setMode(null); }} style={[styles.tool, { backgroundColor: showEvacuationPlan ? colors.dangerSurface : colors.surface, borderColor: showEvacuationPlan ? colors.danger : colors.border }]}><MaterialCommunityIcons name="account-arrow-right-outline" size={18} color={colors.danger} /><Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>{showEvacuationPlan ? 'Hide evacuation plan' : 'Build evacuation plan'}</Text></Pressable>
        </View>
        {mode === 'danger' && <View style={{ marginBottom: 8 }}><Text style={[styles.caption, { color: colors.text, marginBottom: 5 }]}>Manual zone status (a broadcast changes all zones automatically)</Text><View style={styles.toolList}>{([{ level: 'green', title: 'Green - No active warning', color: '#2E9B63' }, { level: 'yellow', title: 'Yellow - Prepare', color: '#E6B422' }, { level: 'orange', title: 'Orange - Prepare to evacuate', color: '#EF7D22' }, { level: 'red', title: 'Red - Evacuate', color: '#D32F2F' }] as const).map(item => <Pressable key={item.level} accessibilityRole="button" accessibilityState={{ selected: warningLevel === item.level }} onPress={() => setWarningLevel(item.level)} style={[styles.tool, { backgroundColor: warningLevel === item.level ? `${item.color}25` : colors.surface, borderColor: warningLevel === item.level ? item.color : colors.border }]}><MaterialCommunityIcons name="alert-outline" size={16} color={item.color} /><Text style={{ color: colors.text, fontSize: 11, fontWeight: '700' }}>{item.title}</Text></Pressable>)}</View></View>}
        {mode === 'marker' && <View style={styles.toolList}>{markerTools.map(tool => <Pressable key={tool.type} accessibilityRole="button" accessibilityState={{ selected: type === tool.type }} onPress={() => { setType(tool.type); setShowVulnerableCategories(false); }} style={[styles.tool, { backgroundColor: type === tool.type ? colors.blueSurface : colors.surface, borderColor: type === tool.type ? colors.primary : colors.border }]}><Text style={styles.mapSymbol}>{tool.type === 'vulnerable' ? getVulnerableMarkerSymbol(vulnerableCategory) : MAP_MARKER_SYMBOLS[tool.type]}</Text><Text style={{ color: colors.text, fontSize: 12, fontWeight: '600' }}>{tool.label}</Text></Pressable>)}</View>}
        {mode === 'marker' && type === 'vulnerable' && <View style={{ marginBottom: 8 }}><Text style={[styles.caption, { color: colors.text, marginBottom: 5 }]}>Assistance category is saved with the map marker</Text><Pressable accessibilityRole="button" accessibilityLabel={`Assistance category: ${vulnerableCategory}`} accessibilityState={{ expanded: showVulnerableCategories }} onPress={() => setShowVulnerableCategories(value => !value)} style={[styles.categorySelect, { borderColor: colors.border, backgroundColor: colors.surface }]}><MaterialCommunityIcons name="account-alert-outline" size={18} color="#7B4EA3" /><Text style={{ color: colors.text, flex: 1, fontSize: 12, fontWeight: '700' }}>{vulnerableCategory}</Text><MaterialCommunityIcons name={showVulnerableCategories ? 'chevron-up' : 'chevron-down'} size={19} color={colors.muted} /></Pressable>{showVulnerableCategories && <View style={[styles.categoryMenu, { backgroundColor: colors.surface, borderColor: colors.border }]}>{vulnerableCategories.map(category => <Pressable key={category} accessibilityRole="button" accessibilityState={{ selected: category === vulnerableCategory }} onPress={() => { setVulnerableCategory(category); setShowVulnerableCategories(false); }} style={[styles.categoryOption, category === vulnerableCategory && { backgroundColor: colors.blueSurface }]}><Text style={{ color: colors.text, fontSize: 12, fontWeight: category === vulnerableCategory ? '700' : '500' }}>{category}</Text>{category === vulnerableCategory && <MaterialCommunityIcons name="check" size={17} color={colors.primary} />}</Pressable>)}</View>}</View>}
        <View style={styles.toolbarBottom}>
          <TextInput value={label} onChangeText={setLabel} placeholder="Label for next placement (optional)" placeholderTextColor={colors.muted} returnKeyType="done" style={[styles.labelInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]} />
          {(mode === 'danger' || mode === 'route') && <View style={{ flexDirection: 'row', gap: 7 }}><Pressable accessibilityRole="button" onPress={finishDrawing} disabled={saving} style={[styles.tool, { backgroundColor: colors.primary, borderColor: colors.primary }]}><Text style={{ color: '#fff', fontSize: 12, fontWeight: '700' }}>Finish ({drawnPoints.length})</Text></Pressable><Pressable accessibilityRole="button" onPress={() => { setDrawnPoints([]); setRouteStart(null); setMode(null); setMapMessage('Drawing cancelled. Choose what to do next.'); }} style={[styles.tool, { borderColor: colors.border }]}><Text style={{ color: colors.text, fontSize: 12, fontWeight: '600' }}>Cancel</Text></Pressable></View>}
        </View>
      </Card>

      {showEvacuationPlan && <Card style={{ marginTop: 10, gap: 8 }}>
        <Text style={[styles.itemName, { color: colors.text }]}>Evacuation planning aid</Text>
        <Text style={[styles.caption, { color: colors.muted }]}>Prioritizes open distress signals, people marked as needing help, and vulnerable profiles with shared live locations. Road routes are calculated on request and checked against marked danger polygons.</Text>
        {evacuationAssignments.map((assignment, index) => <View key={assignment.id} style={[styles.evacuationRow, { borderColor: colors.border, backgroundColor: assignment.inDangerZone ? colors.dangerSurface : colors.surfaceAlt }]}>
          <View style={[styles.priorityBadge, { backgroundColor: assignment.inDangerZone ? colors.danger : assignment.priority === 'vulnerable' ? '#7B4EA3' : colors.primary }]}><Text style={styles.priorityText}>{index + 1}</Text></View>
          <View style={{ flex: 1 }}><Text style={[styles.itemName, { color: colors.text }]}>{assignment.name}</Text><Text style={[styles.caption, { color: colors.muted }]}>{assignment.inDangerZone ? 'Inside a marked danger zone - ' : ''}{assignment.reason}</Text><Text style={[styles.caption, { color: roadRoutes[assignment.id] ? colors.primary : colors.muted }]}>{roadRoutes[assignment.id] ? `${roadRoutes[assignment.id]!.shelter.name} - ${formatDistance(roadRoutes[assignment.id]!.distanceMeters)} - ${formatDuration(roadRoutes[assignment.id]!.durationSeconds)}` : assignment.shelter ? `Nearest marked center: ${assignment.shelter.name} - ${formatDistance(assignment.distanceMeters)}` : 'No marked evacuation center available'}</Text><Pressable accessibilityRole="button" disabled={!assignment.shelter || Boolean(routingId)} onPress={() => void findRoadRoute(assignment)} style={[styles.routeButton, { backgroundColor: colors.blueSurface, opacity: !assignment.shelter || routingId ? .55 : 1 }]}><MaterialCommunityIcons name="directions" size={15} color={colors.primary} /><Text style={{ color: colors.primary, fontSize: 10, fontWeight: '700' }}>{routingId === assignment.id ? 'Finding road route...' : roadRoutes[assignment.id] ? 'Refresh road route' : 'Find road route'}</Text></Pressable></View>
        </View>)}
        {!evacuationAssignments.length && <Text style={[styles.caption, { color: colors.muted }]}>No active distress locations or citizens currently sharing live location.</Text>}
        <Text style={[styles.caption, { color: colors.danger }]}>Road routes use a public OpenStreetMap routing demo and may be incomplete or outdated. The service does not know flooding, road closures, transport, shelter capacity, or official orders. Verify every route with responders and follow local authorities.</Text>
      </Card>}

      <Text style={[styles.caption, { color: colors.muted }]}>Citizens with assistance needs appear here only while they share live location. Citizens can add needs in Profile.</Text>
      <Text style={[styles.caption, { color: colors.muted }]}>{signals.length} distress signals Ãƒâ€šÃ‚Â· {Object.keys(locations).length} shared locations Ãƒâ€šÃ‚Â· {features.length} map items</Text>

      <SectionTitle title="Map items" subtitle="Items placed on the map and visible to citizens" />
      <Card style={styles.tableCard}>
        <ScrollView horizontal showsHorizontalScrollIndicator>
          <View style={{ minWidth: 690 }}>
            <View style={[styles.tableHeader, { backgroundColor: colors.surfaceAlt, borderBottomColor: colors.border }]}>
              <Text style={[styles.tableHeading, styles.typeColumn, { color: colors.muted }]}>TYPE</Text>
              <Text style={[styles.tableHeading, styles.nameColumn, { color: colors.muted }]}>MAP ITEM</Text>
              <Text style={[styles.tableHeading, styles.coordinateColumn, { color: colors.muted }]}>LOCATION</Text>
              <Text style={[styles.tableHeading, styles.radiusColumn, { color: colors.muted }]}>COVERAGE</Text>
              <View style={styles.actionColumn} />
            </View>
            {features.length ? features.map((feature, index) => {
              const tool = [...markerTools, { type: 'danger' as const, label: 'Danger area', icon: 'alert-outline' as const }, { type: 'route' as const, label: 'Route', icon: 'routes' as const }].find(item => item.type === feature.type);
              return <View key={feature.id} style={[styles.tableRow, { borderBottomColor: colors.border }, index === features.length - 1 && { borderBottomWidth: 0 }]}>
                <View style={[styles.typeColumn, styles.tableType]}><Text style={styles.mapSymbol}>{(feature.type === 'vulnerable' ? getVulnerableMarkerSymbol(feature.description || feature.name) : MAP_MARKER_SYMBOLS[feature.type]) ?? 'ðŸ“'}</Text><Text numberOfLines={1} style={[styles.tableText, { color: colors.text }]}>{tool?.label ?? feature.type}</Text></View>
                <Text numberOfLines={2} style={[styles.nameColumn, styles.tableText, { color: colors.text }]}>{feature.name}</Text>
                <Text numberOfLines={2} style={[styles.coordinateColumn, styles.tableText, { color: colors.muted }]}>{feature.latitude.toFixed(5)}, {feature.longitude.toFixed(5)}</Text>
                <Text numberOfLines={1} style={[styles.radiusColumn, styles.tableText, { color: colors.muted }]}>{feature.coordinates?.length ? `${feature.coordinates.length} points` : distanceLabel(feature)}</Text>
                <View style={styles.actionColumn}><Pressable accessibilityRole="button" accessibilityLabel={`Delete ${feature.name}`} onPress={() => deleteFeature(feature)} style={styles.deleteButton}><MaterialCommunityIcons name="delete-outline" size={19} color={colors.danger} /><Text style={{ color: colors.danger, fontSize: 10, fontWeight: '700' }}>Delete</Text></Pressable></View>
              </View>;
            }) : <View style={styles.emptyTable}><MaterialCommunityIcons name="map-marker-plus-outline" size={20} color={colors.muted} /><Text style={[styles.helper, { color: colors.muted }]}>No map items yet. Choose a tool and tap the map to place one.</Text></View>}
          </View>
        </ScrollView>
      </Card>

      <SectionTitle title="Distress signals" subtitle="Acknowledge a signal or mark it resolved after follow-up" />
      {signals.filter(signal => signal.status !== 'resolved').map(signal => <Card key={signal.signalId} style={styles.signalCard}>
        <View style={[styles.signalIcon, { backgroundColor: colors.dangerSurface }]}><MaterialCommunityIcons name="alarm-light-outline" size={20} color={colors.danger} /></View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.itemName, { color: colors.text }]}>{signal.name || 'Citizen distress signal'}</Text>
          <Text style={[styles.caption, { color: colors.muted }]}>{signal.status.replace('_', ' ')} Ã‚Â· {signal.latitude.toFixed(5)}, {signal.longitude.toFixed(5)} Ã‚Â· GPS Ã‚Â±{Math.round(signal.accuracyMeters)} m</Text>
          {signal.assignedResponder && <Text style={[styles.caption, { color: colors.primary }]}>Assigned to {signal.assignedResponder}</Text>}
          <View style={styles.signalActions}>{([{ status: 'assigned', title: 'Assign to me' }, { status: 'on_the_way', title: 'On the way' }, { status: 'acknowledged', title: 'Acknowledge' }, { status: 'resolved', title: 'Resolve' }] as const).map(action => <Pressable key={action.status} disabled={Boolean(updatingSignalId)} onPress={() => void changeDistressStatus(signal, action.status)} style={[styles.statusAction, { backgroundColor: action.status === 'resolved' ? colors.dangerSurface : colors.blueSurface, opacity: updatingSignalId === signal.signalId ? .55 : 1 }]}><Text style={{ color: action.status === 'resolved' ? colors.danger : colors.primary, fontSize: 10, fontWeight: '700' }}>{updatingSignalId === signal.signalId ? 'UpdatingÃ¢â‚¬Â¦' : action.title}</Text></Pressable>)}</View>
        </View>
      </Card>)}
      {!signals.some(signal => signal.status !== 'resolved') && <Card><Text style={[styles.helper, { color: colors.muted }]}>No active distress signals.</Text></Card>}

    </ScrollView>}
    {showMapLayers ? <View style={[styles.mapLayersPanel, { backgroundColor: '#182B2A', borderColor: '#415557', width: Math.min(390, width - 16), maxHeight: Math.min(height * .76, 760), left: 8 }]}><View style={styles.layersHeading}><View style={{ flexDirection: 'row', gap: 5 }}><Pressable accessibilityRole="button" accessibilityState={{ selected: !showLegend }} onPress={() => setShowLegend(false)} style={[styles.adminPanelTab, !showLegend && { backgroundColor: colors.primary }]}><MaterialCommunityIcons name="layers-outline" size={15} color="#fff" /><Text style={{ color: '#fff', fontSize: 11, fontWeight: '700' }}>Layers</Text></Pressable><Pressable accessibilityRole="button" accessibilityState={{ selected: showLegend }} onPress={() => setShowLegend(true)} style={[styles.adminPanelTab, showLegend && { backgroundColor: colors.primary }]}><MaterialCommunityIcons name="map-legend" size={15} color="#fff" /><Text style={{ color: '#fff', fontSize: 11, fontWeight: '700' }}>Legend</Text></Pressable></View><Pressable accessibilityRole="button" accessibilityLabel="Hide map layers" onPress={() => { setShowMapLayers(false); setShowLegend(false); }} style={styles.closeLegend}><MaterialCommunityIcons name="chevron-up" size={18} color="#EAF0F3" /></Pressable></View>{showLegend ? <ScrollView style={{ flexShrink: 1 }} nestedScrollEnabled showsVerticalScrollIndicator={false}><MapLegend audience="responder" compact weatherLayers={weatherLayers} /></ScrollView> : <><ScrollView nestedScrollEnabled showsVerticalScrollIndicator={false}><MapLayerControls baseLayer={baseLayer} weatherLayers={weatherLayers} satelliteAvailable={Boolean(MAPTILER_API_KEY)} onBaseLayerChange={setBaseLayer} onWeatherLayerToggle={toggleWeatherLayer} /></ScrollView>{mapError ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Text accessibilityRole="alert" style={{ color: '#FFD3C8', fontSize: 10, paddingVertical: 5, flex: 1 }}>{mapError}</Text><Pressable accessibilityRole="button" onPress={retryWeatherLayers} style={styles.retryButton}><Text style={{ color: '#FFFFFF', fontSize: 10, fontWeight: '700' }}>Retry</Text></Pressable></View> : null}</>}</View> : null}
    {weatherLayers.some(layer => ['rainForecast', 'wind', 'clouds', 'temperature', 'humidity', 'pressure'].includes(layer)) && <MapForecastTimeline hour={forecastHour} onChange={setForecastHour} model={forecastModel} onModelChange={setForecastModel} />}
    <View style={styles.mapControlBar}>
      <Pressable accessibilityRole="button" accessibilityLabel={showOperations ? 'Hide operations tools' : 'Show operations tools'} accessibilityState={{ selected: showOperations }} onPress={() => { const open = !showOperations; setShowOperations(open); setShowMapLayers(false); setShowLegend(false); }} style={[styles.mapControlButton, { backgroundColor: showOperations ? colors.primary : colors.surface, borderColor: showOperations ? colors.primary : colors.border }]}><MaterialCommunityIcons name={showOperations ? 'close' : 'tune-variant'} size={18} color={showOperations ? '#FFFFFF' : colors.primary} /><Text style={[styles.mapControlText, { color: showOperations ? '#FFFFFF' : colors.text }]}>Operations</Text>{showOperations && <View style={styles.controlIndicator} />}</Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={showMapLayers ? 'Hide map layers' : 'Show map layers'} accessibilityState={{ selected: showMapLayers }} onPress={() => { const open = !showMapLayers; setShowMapLayers(open); setShowOperations(false); setShowLegend(false); }} style={[styles.mapControlButton, { backgroundColor: showMapLayers ? colors.primary : colors.surface, borderColor: showMapLayers ? colors.primary : colors.border }]}><MaterialCommunityIcons name={showMapLayers ? 'close' : 'layers-outline'} size={18} color={showMapLayers ? '#FFFFFF' : colors.primary} /><Text style={[styles.mapControlText, { color: showMapLayers ? '#FFFFFF' : colors.text }]}>Layers</Text>{showMapLayers && <View style={styles.controlIndicator} />}</Pressable>
    </View>
    {!showOperations && !showMapLayers && <View pointerEvents="none" style={[styles.mapBadge, { backgroundColor: colors.surface, top: 52 }]}><MaterialCommunityIcons name="crosshairs-gps" size={15} color={colors.primary} /><Text numberOfLines={1} style={[styles.mapBadgeText, { color: colors.text }]}>{placeName || 'Operations area'}</Text></View>}
    </View>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
   operationsPanel: { position: 'absolute', top: 58, left: 8, borderWidth: 1, borderRadius: 14, overflow: 'hidden', elevation: 12 }, mapLayersPanel: { position: 'absolute', top: 58, left: 8, borderWidth: 1, borderRadius: 14, padding: 9, elevation: 12 }, mapControlBar: { position: 'absolute', top: 8, left: 8, flexDirection: 'row', gap: 7 }, mapControlButton: { minHeight: 42, minWidth: 112, borderWidth: 1, borderRadius: 11, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, elevation: 8 }, mapControlText: { fontSize: 11, fontWeight: '800' }, controlIndicator: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#FFFFFF', marginLeft: 1 }, layersHeading: { minHeight: 38, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingLeft: 5 }, categorySelect: { minHeight: 44, borderWidth: 1, borderRadius: 9, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 9 }, categoryMenu: { borderWidth: 1, borderRadius: 9, marginTop: 4, overflow: 'hidden' }, categoryOption: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 11 }, routeButton: { alignSelf: 'flex-start', marginTop: 7, minHeight: 36, borderRadius: 8, paddingHorizontal: 9, flexDirection: 'row', alignItems: 'center', gap: 5 }, toolbar: { padding: 12, marginBottom: 12 }, toolbarTop: { flexDirection: 'row', alignItems: 'center', gap: 10 }, toolbarTitle: { fontSize: 15, fontWeight: '700' }, helper: { fontSize: 12, lineHeight: 17, marginTop: 3 }, toolList: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, paddingVertical: 8 }, tool: { minHeight: 44, paddingHorizontal: 11, borderRadius: 8, borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 6 }, toolbarBottom: { flexDirection: 'row', alignItems: 'center', gap: 9 }, labelInput: { flex: 1, minWidth: 140, height: 44, borderWidth: 1, borderRadius: 8, paddingHorizontal: 11, fontSize: 13 }, radiusControl: { minHeight: 44, borderWidth: 1, borderRadius: 8, flexDirection: 'row', alignItems: 'center' }, radiusButton: { width: 40, height: 42, alignItems: 'center', justifyContent: 'center' },
  mapBadge: { position: 'absolute', alignSelf: 'center', maxWidth: '70%', minHeight: 34, borderRadius: 8, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 6, opacity: 0.96 }, mapBadgeText: { fontSize: 11, fontWeight: '600' }, legendPanel: { position: 'absolute', right: 10, top: 52, width: 225, borderRadius: 12, borderWidth: 1, padding: 6, maxHeight: '75%' }, legendHeading: { minHeight: 32, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 5 }, legendButton: { position: 'absolute', right: 10, top: 52, minHeight: 40, borderRadius: 10, borderWidth: 1, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 5 }, closeLegend: { width: 34, height: 34, borderWidth: 1, borderColor: '#9AA8B8', borderRadius: 9, alignItems: 'center', justifyContent: 'center' }, adminPanelTab: { minHeight: 32, borderRadius: 8, paddingHorizontal: 8, backgroundColor: '#718091', flexDirection: 'row', alignItems: 'center', gap: 5 }, retryButton: { minHeight: 34, borderRadius: 7, backgroundColor: '#3F6580', paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' }, mapSymbol: { width: 20, textAlign: 'center', fontSize: 16 }, caption: { fontSize: 11, lineHeight: 17, marginTop: 7 }, tableCard: { padding: 0, overflow: 'hidden' }, tableHeader: { minHeight: 37, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, borderBottomWidth: 1 }, tableHeading: { fontSize: 9, fontWeight: '700', letterSpacing: 0.6 }, tableRow: { minHeight: 57, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, borderBottomWidth: StyleSheet.hairlineWidth }, typeColumn: { width: 145 }, nameColumn: { width: 175, paddingRight: 8 }, coordinateColumn: { width: 150, paddingRight: 8 }, radiusColumn: { width: 125 }, actionColumn: { width: 68, alignItems: 'center' }, tableType: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingRight: 8 }, tableText: { fontSize: 11, lineHeight: 16 }, emptyTable: { minHeight: 76, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 14 }, deleteButton: { minWidth: 58, minHeight: 44, flexDirection: 'row', gap: 3, alignItems: 'center', justifyContent: 'center' }, signalCard: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 8 }, signalActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }, statusAction: { minHeight: 40, borderRadius: 7, paddingHorizontal: 9, justifyContent: 'center' }, signalIcon: { width: 38, height: 38, borderRadius: 9, alignItems: 'center', justifyContent: 'center' }, itemName: { fontSize: 13, fontWeight: '700' }, evacuationRow: { borderWidth: 1, borderRadius: 9, padding: 9, flexDirection: 'row', alignItems: 'center', gap: 8 }, priorityBadge: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' }, priorityText: { color: '#FFFFFF', fontSize: 11, fontWeight: '900' },
});

