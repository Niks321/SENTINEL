import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useIsFocused, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import MapCanvas from '../../components/MapCanvas';
import { Card } from '../../components/Card';
import { ResponderHeader } from '../../components/ResponderHeader';
import { SectionTitle } from '../../components/SectionTitle';
import { useResponderData } from '../../hooks/useResponderData';
import { useDeviceLocation } from '../../hooks/useDeviceLocation';
import { useAuth } from '../../providers/AuthProvider';
import { removeMapFeature, saveMapFeature, subscribeActiveWarning, updateDistressSignalStatus, type ActiveWarning, type MapFeature, type WarningLevel } from '../../lib/responderService';
import type { MapOverlay } from '../../lib/mapTypes';
import { useTheme } from '../../theme';
import { getVulnerableMarkerSymbol, MAP_MARKER_SYMBOLS } from '../../lib/mapMarkerSymbols';
import { buildEvacuationAssignments, buildEvacuationPeople, findRoadApproachRoute, findRoadEvacuationRoute, formatDistance, formatDuration, type RoadApproachRoute, type RoadEvacuationRoute } from '../../lib/evacuationPlanner';

type FeatureType = MapFeature['type'];
type MapCategory = 'all' | 'pwd' | 'senior' | 'pregnant' | 'children' | 'medical' | 'evacuation' | 'danger' | 'stations';
type Point = { latitude: number; longitude: number };
const mapCategories: { id: MapCategory; label: string }[] = [
  { id: 'all', label: 'All' }, { id: 'pwd', label: 'PWD' }, { id: 'senior', label: 'Seniors' },
  { id: 'pregnant', label: 'Pregnant' }, { id: 'children', label: 'Children' }, { id: 'medical', label: 'Medical' },
  { id: 'evacuation', label: 'Evac sites' }, { id: 'danger', label: 'Danger zones' }, { id: 'stations', label: 'Response sites' },
];
function categoryMatches(category: MapCategory, value: string) {
  const text = value.toLowerCase();
  if (category === 'all') return true;
  if (category === 'pwd') return /\bpwd\b|disab|wheelchair|mobility/.test(text);
  if (category === 'senior') return /senior|elder|older adult/.test(text);
  if (category === 'pregnant') return /pregnan|maternity/.test(text);
  if (category === 'children') return /child|infant|minor/.test(text);
  if (category === 'medical') return /medical|condition|medication/.test(text);
  return false;
}
function matchesMapFeature(feature: MapFeature, category: MapCategory, search: string) {
  const text = `${feature.name} ${feature.description ?? ''} ${feature.type}`.toLowerCase();
  if (search.trim() && !text.includes(search.trim().toLowerCase())) return false;
  if (category === 'all') return true;
  if (category === 'evacuation' || category === 'danger') return feature.type === category;
  if (category === 'stations') return ['police', 'fire', 'mdrrmo', 'hospital'].includes(feature.type);
  return feature.type === 'vulnerable' && categoryMatches(category, text);
}
const markerTools: { type: FeatureType; label: string; icon: keyof typeof MaterialCommunityIcons.glyphMap }[] = [
  { type: 'evacuation', label: 'Evacuation', icon: 'home-group' },
  { type: 'police', label: 'Police', icon: 'police-station' },
  { type: 'fire', label: 'Fire station', icon: 'fire-truck' },
  { type: 'hospital', label: 'Hospital', icon: 'hospital-building' },
  { type: 'mdrrmo', label: 'MDRRMO', icon: 'lifebuoy' },
  { type: 'vulnerable', label: 'Vulnerable person', icon: 'account-alert-outline' },
];
const vulnerableCategories = ['Senior Citizen', 'Pregnant Woman', 'Children', 'PWD', 'Other vulnerable person'];

function distanceLabel(feature: MapFeature) {
  return feature.radiusMeters ? `${feature.radiusMeters} m radius` : 'Point marker';
}

export default function ResponderMapScreen() {
  const isFocused = useIsFocused();
  const { focusSignalId, showEvacRoutes } = useLocalSearchParams<{ focusSignalId?: string; showEvacRoutes?: string }>();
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
  const [approachRoutes, setApproachRoutes] = useState<Record<string, RoadApproachRoute | null>>({});
  const [routingId, setRoutingId] = useState('');
  const [routeStart, setRouteStart] = useState<Point | null>(null);
  const [saving, setSaving] = useState(false);
  const [deletingFeatureId, setDeletingFeatureId] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState('');
  const [displayLimit, setDisplayLimit] = useState<5 | 10>(5);
  const [mapCategory, setMapCategory] = useState<MapCategory>('all');
  const [mapSearch, setMapSearch] = useState('');
  const [mapPage, setMapPage] = useState(1);
  const [vulnerableSearch, setVulnerableSearch] = useState('');
  const [residentCategory, setResidentCategory] = useState<MapCategory>('all');
  const [vulnerablePage, setVulnerablePage] = useState(1);
  const [updatingSignalId, setUpdatingSignalId] = useState('');
  const [mapMessage, setMapMessage] = useState('Select a tool, then tap the map to place it.');
  const [mapError, setMapError] = useState('');
  const [showOperations, setShowOperations] = useState(false);
  const [showEvacuationPlan, setShowEvacuationPlan] = useState(false);
  const vulnerableCitizenIds = useMemo(() => new Set(citizens.filter(citizen => citizen.supportNeeds?.some(need => need.toLowerCase() !== 'no additional assistance needs')).map(citizen => citizen.uid)), [citizens]);
  const evacuationPeople = useMemo(() => buildEvacuationPeople(citizens, statuses, locations, signals, features), [citizens, statuses, locations, signals, features]);
  const citizenNeedsById = useMemo(() => new Map(citizens.map(citizen => [citizen.uid, Array.isArray(citizen.supportNeeds) ? citizen.supportNeeds.filter(need => need.toLowerCase() !== 'no additional assistance needs') : []])), [citizens]);
  const displayFeatures = useMemo(() => features.map(feature => feature.type === 'danger' ? { ...feature, warningLevel: activeWarning ? (activeWarning.warningLevel === 'none' ? 'green' : activeWarning.warningLevel) : feature.warningLevel ?? 'green' } : feature), [features, activeWarning]);
  const evacuationAssignments = useMemo(() => buildEvacuationAssignments(evacuationPeople, displayFeatures), [evacuationPeople, displayFeatures]);
  const visibleAssignments = evacuationAssignments.slice(0, displayLimit);
  const activeSignals = signals.filter(signal => signal.status !== 'resolved');
  const visibleSignals = activeSignals.slice(0, displayLimit);
  const filteredMapFeatures = features.filter(feature => matchesMapFeature(feature, mapCategory, mapSearch));
  const mapPageCount = Math.max(1, Math.ceil(filteredMapFeatures.length / 5));
  const currentMapPage = Math.min(mapPage, mapPageCount);
  const visibleFeatures = filteredMapFeatures.slice((currentMapPage - 1) * 5, currentMapPage * 5);
  const vulnerableResidents = citizens.filter(citizen => {
    const needs = Array.isArray(citizen.supportNeeds) ? citizen.supportNeeds.filter(need => need.trim() && need.toLowerCase() !== 'no additional assistance needs') : [];
    const term = vulnerableSearch.trim().toLowerCase();
    return needs.length > 0 && categoryMatches(residentCategory, needs.join(' '))
      && (!term || `${citizen.fullName} ${citizen.email} ${citizen.barangay} ${citizen.municipality} ${needs.join(' ')}`.toLowerCase().includes(term));
  });
  const vulnerablePageCount = Math.max(1, Math.ceil(vulnerableResidents.length / 5));
  const currentVulnerablePage = Math.min(vulnerablePage, vulnerablePageCount);
  const visibleVulnerableResidents = vulnerableResidents.slice((currentVulnerablePage - 1) * 5, currentVulnerablePage * 5);

  useEffect(() => {
    try { return subscribeActiveWarning(setActiveWarning, error => setMapError(error.message)); }
    catch (error) { console.warn('Could not subscribe to active map warnings.', error); return undefined; }
  }, []);

  useEffect(() => {
    if (showEvacRoutes !== '1' || !evacuationAssignments.length) return;
    let cancelled = false;
    const targets = evacuationAssignments.slice(0, 5);
    void Promise.allSettled(targets.map(async assignment => {
      const [shelterRoute, responderApproach] = await Promise.all([
        assignment.shelter ? findRoadEvacuationRoute(assignment, displayFeatures).catch(() => null) : Promise.resolve(null),
        location
          ? findRoadApproachRoute(
              { latitude: location.coords.latitude, longitude: location.coords.longitude },
              { latitude: assignment.latitude, longitude: assignment.longitude },
              displayFeatures,
            ).catch(() => null)
          : Promise.resolve(null),
      ]);
      return { id: assignment.id, shelterRoute, responderApproach };
    })).then(results => {
      if (cancelled) return;
      const nextRoad: Record<string, RoadEvacuationRoute | null> = {};
      const nextApproach: Record<string, RoadApproachRoute | null> = {};
      results.forEach(res => {
        if (res.status !== 'fulfilled') return;
        if (res.value.shelterRoute) nextRoad[res.value.id] = res.value.shelterRoute;
        if (res.value.responderApproach) nextApproach[res.value.id] = res.value.responderApproach;
      });
      setShowEvacuationPlan(true);
      setShowOperations(true);
      setRoadRoutes(prev => ({ ...prev, ...nextRoad }));
      setApproachRoutes(prev => ({ ...prev, ...nextApproach }));
      setMapMessage(`Loaded responder & evacuation routes for ${targets.length} prioritized evacuees.`);
    });
    return () => { cancelled = true; };
  }, [showEvacRoutes, evacuationAssignments, displayFeatures, location]);

  const overlays = useMemo<MapOverlay[]>(() => [
    ...displayFeatures.filter(feature => matchesMapFeature(feature, mapCategory, mapSearch)).map(feature => ({ ...feature, type: feature.type })),
    ...(showEvacuationPlan ? evacuationAssignments.flatMap(assignment => {
      const routed = roadRoutes[assignment.id];
      const approach = approachRoutes[assignment.id];
      return [
        ...(approach ? [{ id: `responder-approach-${assignment.id}`, type: 'route', name: `Responder route to ${assignment.name}`, latitude: approach.coordinates[0]?.latitude ?? assignment.latitude, longitude: approach.coordinates[0]?.longitude ?? assignment.longitude, coordinates: approach.coordinates, destinationName: assignment.name, destinationLatitude: assignment.latitude, destinationLongitude: assignment.longitude, description: `Responder approach · ${formatDistance(approach.distanceMeters)} · ${formatDuration(approach.durationSeconds)}` }] : []),
        ...(routed ? [{ id: `evac-route-${assignment.id}`, type: 'route', name: `Evacuation route - ${assignment.name}`, latitude: assignment.latitude, longitude: assignment.longitude, coordinates: routed.coordinates, destinationName: routed.shelter.name, destinationLatitude: routed.shelter.latitude, destinationLongitude: routed.shelter.longitude, description: `${formatDistance(routed.distanceMeters)} - ${formatDuration(routed.durationSeconds)}. Check current local conditions.` }] : []),
      ];
    }) : []),
    ...signals.filter(signal => signal.status !== 'resolved' && mapCategory === 'all' && (!mapSearch.trim() || `${signal.name} ${signal.status}`.toLowerCase().includes(mapSearch.trim().toLowerCase()))).map(signal => {
      const citizen = citizens.find(c => c.uid === signal.userId);
      const displayName = citizen?.fullName || signal.name || signal.email || `Citizen ${signal.userId.slice(0, 6)}`;
      return {
        id: signal.signalId,
        type: 'distress',
        name: displayName,
        latitude: signal.latitude,
        longitude: signal.longitude,
        radiusMeters: signal.radiusMeters,
        description: `Distress (${signal.needType || 'General emergency'}) · Status: ${signal.status.replace('_', ' ')}${signal.details ? ` · ${signal.details}` : ''}`,
      };
    }),
    ...Object.entries(locations).flatMap(([uid, point]) => {
      const vulnerable = vulnerableCitizenIds.has(uid);
      if (vulnerable && !showVulnerable) return [];
      const citizen = citizens.find(c => c.uid === uid);
      const needs = citizenNeedsById.get(uid) ?? [];
      if (mapCategory !== 'all' && !(vulnerable && categoryMatches(mapCategory, needs.join(' ')))) return [];
      const displayName = citizen?.fullName || citizen?.email || `Citizen ${uid.slice(0, 6)}`;
      if (mapSearch.trim() && !`${displayName} ${needs.join(' ')}`.toLowerCase().includes(mapSearch.trim().toLowerCase())) return [];
      const citizenStatus = statuses[uid]?.status?.replace('_', ' ') ?? 'unknown';
      const accuracy = point.accuracy == null ? 'Accuracy unavailable' : `±${Math.round(point.accuracy)} m GPS`;
      return [{
        id: `citizen-${uid}`,
        type: vulnerable ? 'vulnerable' : 'citizen',
        name: displayName,
        latitude: point.latitude,
        longitude: point.longitude,
        description: vulnerable
          ? `Assistance: ${needs.join(', ') || 'profile support'} · Status: ${citizenStatus} · ${accuracy}`
          : `Live location · Status: ${citizenStatus} · ${accuracy}`,
      }];
    }),
    ...(routeStart ? [{ id: 'route-start-preview', type: 'route', name: 'Route in progress', latitude: routeStart.latitude, longitude: routeStart.longitude, coordinates: [routeStart, ...drawnPoints] }] : []),
    ...(mode === 'danger' && drawnPoints.length ? [{ id: 'danger-draft', type: 'danger', name: 'Danger area draft', latitude: drawnPoints[0].latitude, longitude: drawnPoints[0].longitude, warningLevel, coordinates: drawnPoints }] : []),
    ...((mode === 'danger' || mode === 'route') ? drawnPoints.map((point, index) => ({ id: `drawing-point-${index}`, type: 'draw-point', name: `Drawing point ${index + 1}`, latitude: point.latitude, longitude: point.longitude, pointNumber: index + 1 })) : []),
  ], [displayFeatures, signals, locations, statuses, vulnerableCitizenIds, citizenNeedsById, showVulnerable, routeStart, drawnPoints, mode, showEvacuationPlan, evacuationAssignments, roadRoutes, approachRoutes, warningLevel, mapCategory, mapSearch, citizens]);
  const vulnerableSharingCount = Object.keys(locations).filter(uid => vulnerableCitizenIds.has(uid)).length;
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
      const [route, approach] = await Promise.all([
        findRoadEvacuationRoute(assignment, displayFeatures),
        location
          ? findRoadApproachRoute(
              { latitude: location.coords.latitude, longitude: location.coords.longitude },
              { latitude: assignment.latitude, longitude: assignment.longitude },
              displayFeatures,
            )
          : Promise.resolve(null),
      ]);
      setRoadRoutes(current => ({ ...current, [assignment.id]: route }));
      if (approach) setApproachRoutes(current => ({ ...current, [assignment.id]: approach }));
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
    if (!user || deletingFeatureId) return;
    setDeletingFeatureId(feature.id);
    setMapMessage(`Removing ${feature.name}...`);
    try {
      await removeMapFeature(user, feature.id, feature.type);
      setConfirmDeleteId('');
      setMapMessage(`${feature.name} was deleted from the shared map.`);
    }
    catch (error) {
      const message = error instanceof Error ? error.message : 'Check database access and internet.';
      setMapMessage(`Could not delete ${feature.name}: ${message}`);
      if (Platform.OS !== 'web') Alert.alert('Could not delete map item', message);
    } finally { setDeletingFeatureId(''); }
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

  const focusedSignal = focusSignalId ? signals.find(signal => signal.signalId === focusSignalId) : undefined;
  return <SafeAreaView style={{ flex: 1, backgroundColor: colors.background, overflow: 'hidden' }}>
    <View style={StyleSheet.absoluteFill}><MapCanvas location={location} isFocused={isFocused} overlays={overlays} onMapPress={placeOnMap} drawingMode={mode === 'danger' || mode === 'route'} baseLayer="street" weatherLayers={[]} /></View>
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
    {focusedSignal && focusedSignal.status !== 'resolved' && (
      <View style={[styles.operationsPanel, { backgroundColor: colors.navy, borderColor: colors.secondary, borderWidth: 2, left: 12, top: 12, maxWidth: Math.min(420, width - 24), padding: 12, zIndex: 20 }]}>
        <Text style={{ color: colors.secondary, fontSize: 10, fontWeight: '900', letterSpacing: 0.9 }}>FOCUSED DISTRESS SIGNAL</Text>
        <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '800', marginTop: 3 }}>{focusedSignal.name || focusedSignal.email || focusedSignal.userId}</Text>
        <Text style={{ color: '#D5DFE8', fontSize: 11, marginTop: 2 }}>{(focusedSignal.needType || 'General emergency')} · {focusedSignal.latitude.toFixed(5)}, {focusedSignal.longitude.toFixed(5)} · {focusedSignal.status.replace('_', ' ')}</Text>
      </View>
    )}
    {showOperations && <ScrollView style={[styles.operationsPanel, { backgroundColor: `${colors.surface}F2`, borderColor: colors.border, width: Math.min(410, width - 16), maxHeight: Math.min(height * .72, 760), left: 8 }]} contentContainerStyle={{ padding: spacing.base, paddingBottom: 24 }}>
      <ResponderHeader title="Operations map" subtitle="Place response markers and monitor live activity" />
      {mapError ? <Text accessibilityRole="alert" style={{ color: colors.danger, fontSize: 11, paddingVertical: 5 }}>{mapError}</Text> : null}
      <View style={[styles.displayLimitBar, { backgroundColor: colors.surface, borderColor: colors.border }]}><View style={{ flex: 1 }}><Text style={[styles.displayLimitTitle, { color: colors.text }]}>List display</Text><Text style={[styles.helper, { color: colors.muted }]}>Show 5 or 10 records per section</Text></View>{([5, 10] as const).map(value => <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: displayLimit === value }} onPress={() => setDisplayLimit(value)} style={[styles.limitButton, { backgroundColor: displayLimit === value ? colors.primary : colors.background, borderColor: displayLimit === value ? colors.primary : colors.border }]}><Text style={{ color: displayLimit === value ? '#fff' : colors.text, fontSize: 12, fontWeight: '800' }}>{value}</Text></Pressable>)}</View>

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
          <Pressable accessibilityRole="button" accessibilityState={{ selected: showEvacuationPlan }} onPress={() => { setShowEvacuationPlan(value => !value); setMode(null); }} style={[styles.tool, { backgroundColor: showEvacuationPlan ? colors.dangerSurface : colors.surface, borderColor: showEvacuationPlan ? colors.danger : colors.border }]}><MaterialCommunityIcons name="routes" size={18} color={colors.danger} /><Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>{showEvacuationPlan ? 'Hide routes & people' : 'Routes & people'}</Text></Pressable>
        </View>
        {mode === 'danger' && <View style={{ marginBottom: 8 }}><Text style={[styles.caption, { color: colors.text, marginBottom: 5 }]}>Manual zone status (a broadcast changes all zones automatically)</Text><View style={styles.toolList}>{([{ level: 'green', title: 'Green - No active warning', color: '#2E9B63' }, { level: 'yellow', title: 'Yellow - Prepare', color: '#E6B422' }, { level: 'orange', title: 'Orange - Prepare to evacuate', color: '#EF7D22' }, { level: 'red', title: 'Red - Evacuate', color: '#D32F2F' }] as const).map(item => <Pressable key={item.level} accessibilityRole="button" accessibilityState={{ selected: warningLevel === item.level }} onPress={() => setWarningLevel(item.level)} style={[styles.tool, { backgroundColor: warningLevel === item.level ? `${item.color}25` : colors.surface, borderColor: warningLevel === item.level ? item.color : colors.border }]}><MaterialCommunityIcons name="alert-outline" size={16} color={item.color} /><Text style={{ color: colors.text, fontSize: 11, fontWeight: '700' }}>{item.title}</Text></Pressable>)}</View></View>}
        {mode === 'marker' && <View style={styles.toolList}>{markerTools.map(tool => <Pressable key={tool.type} accessibilityRole="button" accessibilityState={{ selected: type === tool.type }} onPress={() => { setType(tool.type); setShowVulnerableCategories(false); if (width < 960 && tool.type !== 'vulnerable') setShowOperations(false); setMapMessage(tool.type === 'vulnerable' ? 'Choose an assistance category below, then tap the map to place.' : `Tap anywhere on the map to place ${tool.label}.`); }} style={[styles.tool, { backgroundColor: type === tool.type ? colors.blueSurface : colors.surface, borderColor: type === tool.type ? colors.primary : colors.border }]}><Text style={styles.mapSymbol}>{tool.type === 'vulnerable' ? getVulnerableMarkerSymbol(vulnerableCategory) : MAP_MARKER_SYMBOLS[tool.type]}</Text><Text style={{ color: colors.text, fontSize: 12, fontWeight: '600' }}>{tool.label}</Text></Pressable>)}</View>}
        {mode === 'marker' && type === 'vulnerable' && <View style={{ marginBottom: 8 }}><Text style={[styles.caption, { color: colors.text, marginBottom: 5 }]}>Assistance category is saved with the map marker</Text><Pressable accessibilityRole="button" accessibilityLabel={`Assistance category: ${vulnerableCategory}`} accessibilityState={{ expanded: showVulnerableCategories }} onPress={() => setShowVulnerableCategories(value => !value)} style={[styles.categorySelect, { borderColor: colors.border, backgroundColor: colors.surface }]}><MaterialCommunityIcons name="account-alert-outline" size={18} color="#7B4EA3" /><Text style={{ color: colors.text, flex: 1, fontSize: 12, fontWeight: '700' }}>{vulnerableCategory}</Text><MaterialCommunityIcons name={showVulnerableCategories ? 'chevron-up' : 'chevron-down'} size={19} color={colors.muted} /></Pressable>{showVulnerableCategories && <View style={[styles.categoryMenu, { backgroundColor: colors.surface, borderColor: colors.border }]}>{vulnerableCategories.map(category => <Pressable key={category} accessibilityRole="button" accessibilityState={{ selected: category === vulnerableCategory }} onPress={() => { setVulnerableCategory(category); setShowVulnerableCategories(false); }} style={[styles.categoryOption, category === vulnerableCategory && { backgroundColor: colors.blueSurface }]}><Text style={{ color: colors.text, fontSize: 12, fontWeight: category === vulnerableCategory ? '700' : '500' }}>{category}</Text>{category === vulnerableCategory && <MaterialCommunityIcons name="check" size={17} color={colors.primary} />}</Pressable>)}</View>}</View>}
        <View style={styles.toolbarBottom}>
          <TextInput value={label} onChangeText={setLabel} placeholder="Label for next placement (optional)" placeholderTextColor={colors.muted} returnKeyType="done" style={[styles.labelInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]} />
          {mode === 'marker' && location ? (
            <Pressable
              accessibilityRole="button"
              disabled={saving}
              onPress={() => { void saveAtPoint({ latitude: location.coords.latitude, longitude: location.coords.longitude }); }}
              style={[styles.tool, { backgroundColor: colors.secondary, borderColor: colors.secondary, opacity: saving ? 0.6 : 1 }]}
            >
              <MaterialCommunityIcons name="crosshairs-gps" size={16} color={colors.navy} />
              <Text style={{ color: colors.navy, fontSize: 12, fontWeight: '800' }}>Place at my GPS</Text>
            </Pressable>
          ) : null}
          {(mode === 'danger' || mode === 'route') && <View style={{ flexDirection: 'row', gap: 7 }}><Pressable accessibilityRole="button" onPress={finishDrawing} disabled={saving} style={[styles.tool, { backgroundColor: colors.primary, borderColor: colors.primary }]}><Text style={{ color: '#fff', fontSize: 12, fontWeight: '700' }}>Finish ({drawnPoints.length})</Text></Pressable><Pressable accessibilityRole="button" onPress={() => { setDrawnPoints([]); setRouteStart(null); setMode(null); setMapMessage('Drawing cancelled. Choose what to do next.'); }} style={[styles.tool, { borderColor: colors.border }]}><Text style={{ color: colors.text, fontSize: 12, fontWeight: '600' }}>Cancel</Text></Pressable></View>}
        </View>
        {mode ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => setShowOperations(false)}
            style={[styles.tool, { marginTop: 8, backgroundColor: colors.navy, borderColor: colors.navy, justifyContent: 'center' }]}
          >
            <MaterialCommunityIcons name="gesture-tap" size={16} color="#FFFFFF" />
            <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '800' }}>Hide panel & tap map to place</Text>
          </Pressable>
        ) : null}
      </Card>

      {showEvacuationPlan && <Card style={{ marginTop: 10, gap: 8 }}>
        <Text style={[styles.itemName, { color: colors.text }]}>Evacuation planning aid</Text>
        <Text style={[styles.caption, { color: colors.muted }]}>Prioritizes open distress signals, people marked as needing help, and vulnerable profiles with shared live locations. Road routes are calculated on request and checked against marked danger polygons.</Text>
        <Text style={[styles.caption, { color: colors.muted }]}>Showing {visibleAssignments.length} of {evacuationAssignments.length} priority people and route options.</Text>
        {visibleAssignments.map((assignment, index) => <View key={assignment.id} style={[styles.evacuationRow, { borderColor: colors.border, backgroundColor: assignment.inDangerZone ? colors.dangerSurface : colors.surfaceAlt }]}>
          <View style={[styles.priorityBadge, { backgroundColor: assignment.inDangerZone ? colors.danger : assignment.priority === 'vulnerable' ? '#7B4EA3' : colors.primary }]}><Text style={styles.priorityText}>{index + 1}</Text></View>
          <View style={{ flex: 1 }}><Text style={[styles.itemName, { color: colors.text }]}>{assignment.name}</Text><Text style={[styles.caption, { color: colors.muted }]}>{assignment.inDangerZone ? 'Inside a marked danger zone - ' : ''}{assignment.reason}</Text><Text style={[styles.caption, { color: roadRoutes[assignment.id] ? colors.primary : colors.muted }]}>{roadRoutes[assignment.id] ? `${roadRoutes[assignment.id]!.shelter.name} - ${formatDistance(roadRoutes[assignment.id]!.distanceMeters)} - ${formatDuration(roadRoutes[assignment.id]!.durationSeconds)}` : assignment.shelter ? `Nearest marked center: ${assignment.shelter.name} - ${formatDistance(assignment.distanceMeters)}` : 'No marked evacuation center available'}</Text><Pressable accessibilityRole="button" disabled={!assignment.shelter || Boolean(routingId)} onPress={() => void findRoadRoute(assignment)} style={[styles.routeButton, { backgroundColor: colors.blueSurface, opacity: !assignment.shelter || routingId ? .55 : 1 }]}><MaterialCommunityIcons name="directions" size={15} color={colors.primary} /><Text style={{ color: colors.primary, fontSize: 10, fontWeight: '700' }}>{routingId === assignment.id ? 'Finding road route...' : roadRoutes[assignment.id] ? 'Refresh road route' : 'Find road route'}</Text></Pressable></View>
        </View>)}
        {!evacuationAssignments.length && <Text style={[styles.caption, { color: colors.muted }]}>No active distress locations or citizens currently sharing live location.</Text>}
        <Text style={[styles.caption, { color: colors.danger }]}>Road routes use a public OpenStreetMap routing demo and may be incomplete or outdated. The service does not know flooding, road closures, transport, shelter capacity, or official orders. Verify every route with responders and follow local authorities.</Text>
      </Card>}

      <Text style={[styles.caption, { color: colors.muted }]}>Live locations expire after 2 minutes without an update. Citizens can add assistance needs in Profile.</Text>
      <Text style={[styles.caption, { color: colors.muted }]}>{signals.length} distress signals Ãƒâ€šÃ‚Â· {Object.keys(locations).length} shared locations Ãƒâ€šÃ‚Â· {features.length} map items</Text>

      <SectionTitle title="Map items" subtitle="Items placed on the map and visible to citizens" />
      <View style={[styles.mapSearchField, { backgroundColor: colors.surface, borderColor: colors.border }]}><MaterialCommunityIcons name="magnify" size={18} color={colors.muted} /><TextInput value={mapSearch} onChangeText={value => { setMapSearch(value); setMapPage(1); }} placeholder="Search people, sites, or areas" placeholderTextColor={colors.muted} accessibilityLabel="Search map items" style={{ flex: 1, minHeight: 42, color: colors.text, fontSize: 12 }} />{mapSearch ? <Pressable accessibilityRole="button" accessibilityLabel="Clear map search" onPress={() => { setMapSearch(''); setMapPage(1); }}><MaterialCommunityIcons name="close-circle" size={18} color={colors.muted} /></Pressable> : null}</View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.mapCategoryRow}>{mapCategories.map(item => <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: mapCategory === item.id }} onPress={() => { setMapCategory(item.id); setMapPage(1); }} style={[styles.mapCategoryButton, { backgroundColor: mapCategory === item.id ? colors.navy : colors.surface, borderColor: mapCategory === item.id ? colors.navy : colors.border }]}><Text style={{ color: mapCategory === item.id ? '#fff' : colors.text, fontSize: 10, fontWeight: '700' }}>{item.label}</Text></Pressable>)}</ScrollView>
      <Text style={[styles.caption, { color: colors.muted, marginTop: 0 }]}>Showing {visibleFeatures.length} of {filteredMapFeatures.length} results | 5 per page</Text>
      <View style={{ gap: 8 }}>
        {visibleFeatures.length ? visibleFeatures.map(feature => {
          const tool = [...markerTools, { type: 'danger' as const, label: 'Danger area', icon: 'alert-outline' as const }, { type: 'route' as const, label: 'Route', icon: 'routes' as const }].find(item => item.type === feature.type);
          const symbol = (feature.type === 'vulnerable' ? getVulnerableMarkerSymbol(feature.description || feature.name) : MAP_MARKER_SYMBOLS[feature.type]) ?? MAP_MARKER_SYMBOLS.location;
          return (
            <Card key={feature.id} style={[styles.featureCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <View style={styles.featureCardTop}>
                <View style={styles.featureTypeBadge}>
                  <Text style={styles.mapSymbol}>{symbol}</Text>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text numberOfLines={2} style={[styles.itemName, { color: colors.text }]}>{feature.name}</Text>
                  <Text style={[styles.caption, { color: colors.muted, marginTop: 2 }]}>
                    {`${tool?.label ?? feature.type} · ${feature.latitude.toFixed(5)}, ${feature.longitude.toFixed(5)}`}
                  </Text>
                  <Text style={[styles.caption, { color: colors.muted, marginTop: 1 }]}>
                    {feature.coordinates?.length ? `${feature.coordinates.length} points` : distanceLabel(feature)}
                  </Text>
                </View>
                {confirmDeleteId === feature.id ? (
                  <View style={styles.deleteConfirm}>
                    <Pressable
                      accessibilityRole="button"
                      disabled={deletingFeatureId === feature.id}
                      onPress={() => { void removeFeature(feature); }}
                      style={[styles.deleteConfirmButton, { backgroundColor: colors.danger, opacity: deletingFeatureId === feature.id ? 0.6 : 1 }]}
                    >
                      <Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>
                        {deletingFeatureId === feature.id ? 'Removing…' : 'Confirm'}
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      disabled={Boolean(deletingFeatureId)}
                      onPress={() => setConfirmDeleteId('')}
                      style={styles.deleteCancelButton}
                    >
                      <Text style={{ color: colors.muted, fontSize: 11, fontWeight: '700' }}>Cancel</Text>
                    </Pressable>
                  </View>
                ) : (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${feature.name}`}
                    onPress={() => setConfirmDeleteId(feature.id)}
                    style={[styles.deleteButton, { borderColor: colors.danger, backgroundColor: colors.dangerSurface }]}
                  >
                    <MaterialCommunityIcons name="delete-outline" size={17} color={colors.danger} />
                    <Text style={{ color: colors.danger, fontSize: 11, fontWeight: '800' }}>Remove</Text>
                  </Pressable>
                )}
              </View>
            </Card>
          );
        }) : (
          <Card style={styles.emptyTable}>
            <MaterialCommunityIcons name="map-marker-plus-outline" size={20} color={colors.muted} />
            <Text style={[styles.helper, { color: colors.muted }]}>
              {mapSearch || mapCategory !== 'all' ? 'No map items match these filters.' : 'No map items yet. Choose a tool and tap the map to place one.'}
            </Text>
          </Card>
        )}
      </View>

      <View style={styles.pagination}><Pressable accessibilityRole="button" disabled={currentMapPage <= 1} onPress={() => setMapPage(currentMapPage - 1)} style={[styles.pageButton, { backgroundColor: colors.surface, borderColor: colors.border, opacity: currentMapPage <= 1 ? 0.45 : 1 }]}><MaterialCommunityIcons name="chevron-left" size={17} color={colors.text} /><Text style={{ color: colors.text, fontSize: 11, fontWeight: '700' }}>Previous</Text></Pressable><Text style={[styles.caption, { color: colors.muted, marginTop: 0 }]}>Page {currentMapPage} of {mapPageCount}</Text><Pressable accessibilityRole="button" disabled={currentMapPage >= mapPageCount} onPress={() => setMapPage(currentMapPage + 1)} style={[styles.pageButton, { backgroundColor: colors.surface, borderColor: colors.border, opacity: currentMapPage >= mapPageCount ? 0.45 : 1 }]}><Text style={{ color: colors.text, fontSize: 11, fontWeight: '700' }}>Next</Text><MaterialCommunityIcons name="chevron-right" size={17} color={colors.text} /></Pressable></View>

      <SectionTitle title="Vulnerable residents" subtitle="Citizen profiles with declared assistance needs; location appears only while fresh sharing is active" />
      <View style={[styles.mapSearchField, { backgroundColor: colors.surface, borderColor: colors.border }]}><MaterialCommunityIcons name="magnify" size={18} color={colors.muted} /><TextInput value={vulnerableSearch} onChangeText={value => { setVulnerableSearch(value); setVulnerablePage(1); }} placeholder="Search name, barangay, or need" placeholderTextColor={colors.muted} accessibilityLabel="Search vulnerable residents" style={{ flex: 1, minHeight: 42, color: colors.text, fontSize: 12 }} />{vulnerableSearch ? <Pressable accessibilityRole="button" accessibilityLabel="Clear vulnerable resident search" onPress={() => { setVulnerableSearch(''); setVulnerablePage(1); }}><MaterialCommunityIcons name="close-circle" size={18} color={colors.muted} /></Pressable> : null}</View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.mapCategoryRow}>{mapCategories.filter(item => ['all', 'pwd', 'senior', 'pregnant', 'children', 'medical'].includes(item.id)).map(item => <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: residentCategory === item.id }} onPress={() => { setResidentCategory(item.id); setVulnerablePage(1); }} style={[styles.mapCategoryButton, { backgroundColor: residentCategory === item.id ? colors.navy : colors.surface, borderColor: residentCategory === item.id ? colors.navy : colors.border }]}><Text style={{ color: residentCategory === item.id ? '#fff' : colors.text, fontSize: 10, fontWeight: '700' }}>{item.label}</Text></Pressable>)}</ScrollView>
      <Text style={[styles.caption, { color: colors.muted, marginTop: 0 }]}>{vulnerableResidents.length} matching residents | 5 per page</Text>
      <View style={{ gap: 7 }}>{visibleVulnerableResidents.map(citizen => {
        const needs = Array.isArray(citizen.supportNeeds) ? citizen.supportNeeds.filter(need => need.trim() && need.toLowerCase() !== 'no additional assistance needs') : [];
        const point = locations[citizen.uid];
        const citizenStatus = statuses[citizen.uid]?.status ?? 'unknown';
        return <Card key={citizen.uid} style={[styles.vulnerableResidentRow, { backgroundColor: colors.surface, borderColor: colors.border }]}><View style={[styles.signalIcon, { backgroundColor: '#74439A18' }]}><MaterialCommunityIcons name="account-alert-outline" size={19} color="#74439A" /></View><View style={{ flex: 1 }}><Text style={[styles.itemName, { color: colors.text }]}>{citizen.fullName || 'Citizen'}</Text><Text style={[styles.caption, { color: colors.muted, marginTop: 2 }]}>{needs.join(', ')}</Text><Text style={[styles.caption, { color: point ? colors.success : colors.muted, marginTop: 2 }]}>{point ? `LIVE - ${point.latitude.toFixed(5)}, ${point.longitude.toFixed(5)}` : 'Location not currently shared'} | Status: {citizenStatus.replace('_', ' ')}</Text></View></Card>;
      })}{visibleVulnerableResidents.length === 0 && <Card><Text style={[styles.helper, { color: colors.muted }]}>{vulnerableSearch || residentCategory !== 'all' ? 'No vulnerable residents match these filters.' : 'No citizen profiles have declared assistance needs.'}</Text></Card>}</View>
      <View style={styles.pagination}><Pressable accessibilityRole="button" disabled={currentVulnerablePage <= 1} onPress={() => setVulnerablePage(currentVulnerablePage - 1)} style={[styles.pageButton, { backgroundColor: colors.surface, borderColor: colors.border, opacity: currentVulnerablePage <= 1 ? 0.45 : 1 }]}><MaterialCommunityIcons name="chevron-left" size={17} color={colors.text} /><Text style={{ color: colors.text, fontSize: 11, fontWeight: '700' }}>Previous</Text></Pressable><Text style={[styles.caption, { color: colors.muted, marginTop: 0 }]}>Page {currentVulnerablePage} of {vulnerablePageCount}</Text><Pressable accessibilityRole="button" disabled={currentVulnerablePage >= vulnerablePageCount} onPress={() => setVulnerablePage(currentVulnerablePage + 1)} style={[styles.pageButton, { backgroundColor: colors.surface, borderColor: colors.border, opacity: currentVulnerablePage >= vulnerablePageCount ? 0.45 : 1 }]}><Text style={{ color: colors.text, fontSize: 11, fontWeight: '700' }}>Next</Text><MaterialCommunityIcons name="chevron-right" size={17} color={colors.text} /></Pressable></View>

      <SectionTitle title="Distress signals" subtitle="Acknowledge a signal or mark it resolved after follow-up" />
      <Text style={[styles.caption, { color: colors.muted, marginTop: 0 }]}>Showing {visibleSignals.length} of {activeSignals.length} open cases.</Text>
      {visibleSignals.map(signal => <Card key={signal.signalId} style={styles.signalCard}>
        <View style={[styles.signalIcon, { backgroundColor: colors.dangerSurface }]}><MaterialCommunityIcons name="alarm-light-outline" size={20} color={colors.danger} /></View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.itemName, { color: colors.text }]}>{signal.name || 'Citizen distress signal'}</Text>
          <Text style={[styles.caption, { color: colors.muted }]}>{signal.status.replace('_', ' ')} Ã‚Â· {signal.latitude.toFixed(5)}, {signal.longitude.toFixed(5)} Ã‚Â· GPS Ã‚Â±{Math.round(signal.accuracyMeters)} m</Text>
          {signal.assignedResponder && <Text style={[styles.caption, { color: colors.primary }]}>Assigned to {signal.assignedResponder}</Text>}
          <View style={styles.signalActions}>{([{ status: 'assigned', title: 'Assign to me' }, { status: 'on_the_way', title: 'On the way' }, { status: 'acknowledged', title: 'Acknowledge' }, { status: 'resolved', title: 'Resolve' }] as const).map(action => <Pressable key={action.status} disabled={Boolean(updatingSignalId)} onPress={() => void changeDistressStatus(signal, action.status)} style={[styles.statusAction, { backgroundColor: action.status === 'resolved' ? colors.dangerSurface : colors.blueSurface, opacity: updatingSignalId === signal.signalId ? .55 : 1 }]}><Text style={{ color: action.status === 'resolved' ? colors.danger : colors.primary, fontSize: 10, fontWeight: '700' }}>{updatingSignalId === signal.signalId ? 'UpdatingÃ¢â‚¬Â¦' : action.title}</Text></Pressable>)}</View>
        </View>
      </Card>)}
      {!activeSignals.length && <Card><Text style={[styles.helper, { color: colors.muted }]}>No active distress signals.</Text></Card>}

    </ScrollView>}
    <View style={styles.mapControlBar}>
      <Pressable accessibilityRole="button" accessibilityLabel={showOperations ? 'Hide operations tools' : 'Show operations tools'} accessibilityState={{ selected: showOperations }} onPress={() => { const open = !showOperations; setShowOperations(open); }} style={[styles.mapControlButton, { backgroundColor: showOperations ? colors.primary : colors.surface, borderColor: showOperations ? colors.primary : colors.border }]}><MaterialCommunityIcons name={showOperations ? 'close' : 'tune-variant'} size={18} color={showOperations ? '#FFFFFF' : colors.primary} /><Text style={[styles.mapControlText, { color: showOperations ? '#FFFFFF' : colors.text }]}>Operations</Text>{showOperations && <View style={styles.controlIndicator} />}</Pressable>
      {!showOperations && mode ? (
        <View style={[styles.placementBar, { backgroundColor: colors.navy, borderColor: colors.secondary }]}>
          <Text numberOfLines={1} style={styles.placementText}>
            {mode === 'marker' ? `Tap map to place ${type}` : mode === 'danger' ? `Tap points (${drawnPoints.length})` : `Route points (${drawnPoints.length})`}
          </Text>
          {(mode === 'danger' || mode === 'route') ? (
            <Pressable onPress={finishDrawing} disabled={saving} style={[styles.placementBtn, { backgroundColor: colors.secondary }]}>
              <Text style={{ color: colors.navy, fontSize: 11, fontWeight: '800' }}>Finish</Text>
            </Pressable>
          ) : null}
          <Pressable onPress={() => { setMode(null); setDrawnPoints([]); setRouteStart(null); }} style={styles.placementCancel}>
            <MaterialCommunityIcons name="close" size={16} color="#FFFFFF" />
          </Pressable>
        </View>
      ) : null}
    </View>
    {!showOperations && <View pointerEvents="none" style={[styles.mapBadge, { backgroundColor: colors.surface, top: 52 }]}><MaterialCommunityIcons name="crosshairs-gps" size={15} color={colors.primary} /><Text numberOfLines={1} style={[styles.mapBadgeText, { color: colors.text }]}>{placeName || 'Operations area'}</Text></View>}
    </View>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  vulnerableResidentRow: { borderWidth: 1, borderRadius: 10, padding: 10, flexDirection: 'row', alignItems: 'center', gap: 9 },
  mapSearchField: { minHeight: 44, borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 7 },
  mapCategoryRow: { gap: 6, paddingVertical: 7 },
  mapCategoryButton: { minHeight: 34, borderWidth: 1, borderRadius: 17, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center' },
  pagination: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  pageButton: { minHeight: 36, borderWidth: 1, borderRadius: 7, paddingHorizontal: 9, flexDirection: 'row', alignItems: 'center', gap: 3 },
   operationsPanel: { position: 'absolute', top: 58, left: 8, borderWidth: 1, borderRadius: 14, overflow: 'hidden', elevation: 12 }, displayLimitBar: { minHeight: 51, borderWidth: 1, borderRadius: 9, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 10 }, displayLimitTitle: { fontSize: 12, fontWeight: '800' }, limitButton: { minWidth: 40, minHeight: 36, borderWidth: 1, borderRadius: 7, alignItems: 'center', justifyContent: 'center' }, mapControlBar: { position: 'absolute', top: 8, left: 8, flexDirection: 'row', gap: 7 }, mapControlButton: { minHeight: 42, minWidth: 112, borderWidth: 1, borderRadius: 11, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, elevation: 8 }, mapControlText: { fontSize: 11, fontWeight: '800' }, controlIndicator: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#FFFFFF', marginLeft: 1 }, categorySelect: { minHeight: 44, borderWidth: 1, borderRadius: 9, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 9 }, categoryMenu: { borderWidth: 1, borderRadius: 9, marginTop: 4, overflow: 'hidden' }, categoryOption: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 11 }, routeButton: { alignSelf: 'flex-start', marginTop: 7, minHeight: 36, borderRadius: 8, paddingHorizontal: 9, flexDirection: 'row', alignItems: 'center', gap: 5 }, toolbar: { padding: 12, marginBottom: 12 }, toolbarTop: { flexDirection: 'row', alignItems: 'center', gap: 10 }, toolbarTitle: { fontSize: 15, fontWeight: '700' }, helper: { fontSize: 12, lineHeight: 17, marginTop: 3 }, toolList: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, paddingVertical: 8 }, tool: { minHeight: 44, paddingHorizontal: 11, borderRadius: 8, borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 6 }, toolbarBottom: { flexDirection: 'row', alignItems: 'center', gap: 9 }, labelInput: { flex: 1, minWidth: 140, height: 44, borderWidth: 1, borderRadius: 8, paddingHorizontal: 11, fontSize: 13 },
  mapBadge: { position: 'absolute', alignSelf: 'center', maxWidth: '70%', minHeight: 34, borderRadius: 8, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 6, opacity: 0.96 }, mapBadgeText: { fontSize: 11, fontWeight: '600' }, mapSymbol: { width: 20, textAlign: 'center', fontSize: 16 }, caption: { fontSize: 11, lineHeight: 17, marginTop: 7 }, featureCard: { padding: 11, borderRadius: 12 }, featureCardTop: { flexDirection: 'row', alignItems: 'center', gap: 10 }, featureTypeBadge: { width: 34, height: 34, borderRadius: 10, backgroundColor: '#F3F6F8', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }, deleteCancelButton: { paddingHorizontal: 8, paddingVertical: 4 }, placementBar: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1.5, borderRadius: 11, paddingHorizontal: 10, minHeight: 42, maxWidth: 260, elevation: 8 }, placementText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800', flexShrink: 1 }, placementBtn: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 7 }, placementCancel: { padding: 4 }, emptyTable: { minHeight: 76, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 14 }, deleteButton: { minWidth: 82, minHeight: 36, borderRadius: 9, borderWidth: 1, paddingHorizontal: 10, flexDirection: 'row', gap: 4, alignItems: 'center', justifyContent: 'center', flexShrink: 0 }, deleteConfirm: { alignItems: 'center', justifyContent: 'center', gap: 4, flexShrink: 0 }, deleteConfirmButton: { minHeight: 30, minWidth: 74, borderRadius: 7, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 }, signalCard: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 8 }, signalActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }, statusAction: { minHeight: 40, borderRadius: 7, paddingHorizontal: 9, justifyContent: 'center' }, signalIcon: { width: 38, height: 38, borderRadius: 9, alignItems: 'center', justifyContent: 'center' }, itemName: { fontSize: 13, fontWeight: '700' }, evacuationRow: { borderWidth: 1, borderRadius: 9, padding: 9, flexDirection: 'row', alignItems: 'center', gap: 8 }, priorityBadge: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' }, priorityText: { color: '#FFFFFF', fontSize: 11, fontWeight: '900' },
});
