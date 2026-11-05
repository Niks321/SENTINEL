import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Card } from './Card';
import { ResponderHeader } from './ResponderHeader';
import { SectionTitle } from './SectionTitle';
import { useResponderData } from '../hooks/useResponderData';
import { useAuth } from '../providers/AuthProvider';
import { buildEvacuationAssignments, buildEvacuationPeople, calculateSupportNeedPoints, findRoadEvacuationRoute, formatDistance, formatDuration, type RoadEvacuationRoute } from '../lib/evacuationPlanner';
import { clearActiveWarning, subscribeActiveWarning, type ActiveWarning } from '../lib/responderService';
import { useTheme } from '../theme';

function safeSupportNeeds(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((need): need is string => typeof need === 'string' && need.trim().length > 0) : [];
}

const warningColors: Record<ActiveWarning['warningLevel'], string> = { none: '#2E9B63', yellow: '#D6A500', orange: '#E87818', red: '#D32F2F' };

export default function EvacuationPlanningScreen({ section }: { section: 'overview' | 'people' }) {
  const { colors, spacing } = useTheme();
  const { width } = useWindowDimensions();
  const { user } = useAuth();
  const { citizens, statuses, locations, signals, features } = useResponderData();
  const [activeWarning, setActiveWarning] = useState<ActiveWarning | null>(null);
  const [routing, setRouting] = useState(false);
  const [routes, setRoutes] = useState<Record<string, RoadEvacuationRoute | null>>({});
  const [routeMessage, setRouteMessage] = useState('');
  const [clearing, setClearing] = useState(false);

  useEffect(() => {
    try { return subscribeActiveWarning(setActiveWarning, error => setRouteMessage(error.message)); }
    catch (error) { console.warn('Could not subscribe to active evacuation warnings.', error); return undefined; }
  }, []);

  const people = useMemo(() => buildEvacuationPeople(citizens, statuses, locations, signals, features), [citizens, statuses, locations, signals, features]);
  const displayFeatures = useMemo(() => features.map(feature => feature.type === 'danger' ? { ...feature, warningLevel: activeWarning ? (activeWarning.warningLevel === 'none' ? 'green' : activeWarning.warningLevel) : feature.warningLevel ?? 'green' } : feature), [features, activeWarning]);
  const assignments = useMemo(() => buildEvacuationAssignments(people, displayFeatures), [people, displayFeatures]);
  const vulnerableAssignments = assignments.filter(item => item.source === 'map_marker' || item.supportNeeds.length > 0);
  const otherAssignments = assignments.filter(item => item.source !== 'map_marker' && item.supportNeeds.length === 0);
  const located = new Set(people.map(person => person.id));
  const noLocation = citizens.filter(citizen => !located.has(citizen.uid) && (statuses[citizen.uid]?.status === 'needs_help' || safeSupportNeeds(citizen.supportNeeds).some(need => need.toLowerCase() !== 'no additional assistance needs')))
    .map(citizen => ({ citizen, needs: safeSupportNeeds(citizen.supportNeeds), points: calculateSupportNeedPoints(safeSupportNeeds(citizen.supportNeeds)) + (statuses[citizen.uid]?.status === 'needs_help' ? 50 : 0) }))
    .sort((a, b) => Number(b.needs.length > 0) - Number(a.needs.length > 0) || b.points - a.points);
  const activeLevel = activeWarning?.warningLevel === 'none' ? 'No active warning' : activeWarning?.warningLevel?.toUpperCase() ?? 'No active warning';

  const renderAssignment = (item: (typeof assignments)[number], index: number) => <View key={item.id} style={[styles.personCard, { borderColor: colors.border, backgroundColor: item.inDangerZone ? colors.dangerSurface : colors.surfaceAlt }]}><View style={[styles.rank, { backgroundColor: item.inDangerZone ? colors.danger : item.priority === 'vulnerable' || item.priority === 'distress' ? '#7B4EA3' : colors.primary }]}><Text style={styles.rankText}>{index + 1}</Text></View><View style={{ flex: 1, gap: 3 }}><View style={styles.headingRow}><Text style={[styles.personName, { color: colors.text }]}>{item.name}</Text><Text style={[styles.points, { color: colors.danger }]}>{item.totalPriorityPoints} pts</Text></View>{item.source === 'map_marker' && <Text style={[styles.caption, { color: '#7B4EA3', fontWeight: '900' }]}>MAP MARKER - NO CITIZEN ACCOUNT LINKED</Text>}<Text style={[styles.caption, { color: colors.muted }]}>Why prioritized: {item.reason}{item.inDangerZone ? ' · Inside red danger area (+50)' : ''}</Text><Text style={[styles.caption, { color: routes[item.id] ? colors.success : colors.primary }]}>{routes[item.id] ? `${routes[item.id]!.shelter.name} · ${formatDistance(routes[item.id]!.distanceMeters)} · ${formatDuration(routes[item.id]!.durationSeconds)}` : Object.prototype.hasOwnProperty.call(routes, item.id) ? item.shelter ? `No safe road route found. ${item.shelter.name} is ${formatDistance(item.distanceMeters)} straight-line only.` : 'No safe road route or unblocked center found.' : item.shelter ? `Closest center estimate: ${item.shelter.name} · ${formatDistance(item.distanceMeters)} straight-line, not road distance` : 'No marked evacuation center available'}</Text></View></View>;

  const calculateRoutes = async () => {
    if (routing) return;
    setRouting(true); setRoutes({}); setRouteMessage('Checking drivable routes to up to eight nearby safe centers, with highest-priority people first…');
    const next: Record<string, RoadEvacuationRoute | null> = {};
    try {
      for (const person of assignments.slice(0, 12)) next[person.id] = await findRoadEvacuationRoute(person, displayFeatures);
      setRoutes(next);
      const routed = Object.values(next).filter(Boolean).length;
      const attempted = Object.keys(next).length;
      setRouteMessage(routed
        ? `Found ${routed} road route${routed === 1 ? '' : 's'} for ${attempted} highest-priority located people or marked locations. People without a safe road route remain unrouted.`
        : `No safe road routes were returned for ${attempted} located people. No road route has been assigned; check the map, center locations, and connection.`);
    } catch (error) {
      setRouteMessage(error instanceof Error ? error.message : 'Road routing service unavailable.');
    } finally { setRouting(false); }
  };

  const clearWarningAndMarkSafe = async () => {
    if (!user || clearing) return;
    setClearing(true); setRouteMessage('');
    try {
      await clearActiveWarning(user);
      setRoutes({});
      setRouteMessage('Active warning cleared. All danger areas are now green.');
    } catch (error) {
      setRouteMessage(error instanceof Error ? error.message : 'Could not clear the active warning.');
    } finally { setClearing(false); }
  };

  return <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]} edges={['top']}>
    <ScrollView contentContainerStyle={{ padding: spacing.base, paddingBottom: 36, maxWidth: 1280, width: '100%', alignSelf: 'center' }}>
      <ResponderHeader title={section === 'overview' ? 'Evacuation overview' : 'People and road routes'} subtitle={section === 'overview' ? 'Review current warning conditions and response readiness' : 'Prioritize assistance needs and review road-based assignments'} />
      {section === 'overview' && <View style={[styles.topGrid, width >= 1280 && styles.topGridWide]}>
      <Card style={[styles.overviewCard, { marginTop: spacing.md, gap: 9 }, width >= 1280 && styles.gridColumn]}>
        <View style={styles.overviewTop}><View style={[styles.statusPill, { backgroundColor: `${warningColors[activeWarning?.warningLevel ?? 'none']}20` }]}><View style={[styles.levelDot, { backgroundColor: warningColors[activeWarning?.warningLevel ?? 'none'] }]} /><Text style={[styles.statusText, { color: colors.text }]}>{activeLevel}</Text></View><Text style={[styles.caption, { color: colors.muted, flex: 1 }]} numberOfLines={1}>{activeWarning?.disasterType ?? 'Operations status'}</Text></View>
        <View style={styles.metrics}><Metric label="Located" value={String(assignments.length)} color={colors.primary} /><Metric label="Priority support" value={String(noLocation.length + assignments.filter(item => item.priority !== 'other').length)} color="#7B4EA3" /><Metric label="Safe centers" value={String(features.filter(item => item.type === 'evacuation').length)} color={colors.success} /></View>
        <Text style={[styles.caption, { color: colors.muted }]}>Red zones are excluded from routes. Citizens already inside a red zone can still receive an exit route.</Text>
        <Pressable accessibilityRole="button" disabled={clearing || activeWarning?.warningLevel === 'none'} onPress={() => void clearWarningAndMarkSafe()} style={[styles.clearButton, { borderColor: '#2E9B63', backgroundColor: '#2E9B6315', opacity: clearing || activeWarning?.warningLevel === 'none' ? .55 : 1 }]}>{clearing ? <ActivityIndicator color="#2E9B63" /> : <MaterialCommunityIcons name="check-decagram-outline" size={19} color="#2E9B63" />}<View style={{ flex: 1 }}><Text style={styles.clearTitle}>All clear · mark stable</Text><Text style={[styles.caption, { color: colors.muted }]}>Clear the active warning and return danger zones to green.</Text></View></Pressable>
      </Card>

      </View>}

      {section === 'people' && <>
      <SectionTitle title="Priority and road routes" subtitle="Vulnerable people first, then urgency and support score" />
      <Card style={{ gap: 9 }}>
        <Text style={[styles.caption, { color: colors.muted }]}>Planning order puts people with recorded assistance needs first, then sorts by distress, needs-help status, and category points. Each assignment shows the evidence behind its priority. Map markers are unlinked locations; responders must verify identities, routes, and assignments before dispatch.</Text>
        {people.some(person => person.source === 'map_marker') && <View style={[styles.notice, { backgroundColor: colors.blueSurface }]}><MaterialCommunityIcons name="map-marker-alert-outline" size={18} color={colors.primary} /><Text style={[styles.caption, { color: colors.text, flex: 1 }]}>Map vulnerability markers appear below and can receive a route estimate. Since these markers are not linked to a citizen account, SENTINEL cannot deliver a personal route to that person from the marker alone.</Text></View>}
        <Pressable accessibilityRole="button" disabled={!assignments.length || routing} onPress={() => void calculateRoutes()} style={[styles.primaryButton, { backgroundColor: colors.primary, opacity: !assignments.length || routing ? .55 : 1 }]}>{routing ? <ActivityIndicator color="#fff" /> : <MaterialCommunityIcons name="map-marker-path" size={18} color="#fff" />}<Text style={styles.primaryButtonText}>{routing ? 'Calculating road routes…' : 'Calculate top-priority road routes'}</Text></Pressable>
        {routeMessage ? <Text accessibilityRole="alert" style={[styles.caption, { color: colors.muted }]}>{routeMessage}</Text> : null}
        {vulnerableAssignments.length > 0 && <View style={{ gap: 7 }}><Text style={[styles.cardTitle, { color: colors.text, marginTop: 7 }]}>Vulnerable people � prioritized assistance</Text><Text style={[styles.caption, { color: colors.muted }]}>People with saved assistance needs and vulnerable map markers are grouped here for focused evacuation planning.</Text>{vulnerableAssignments.map(item => renderAssignment(item, assignments.indexOf(item)))}</View>}
                {otherAssignments.length > 0 && <View style={{ gap: 7 }}><Text style={[styles.cardTitle, { color: colors.text, marginTop: 4 }]}>Other located people</Text>{otherAssignments.map(item => renderAssignment(item, assignments.indexOf(item)))}</View>}
        {!assignments.length && <Text style={[styles.caption, { color: colors.muted }]}>No active distress signals, shared locations, or vulnerable-person map markers are available for route calculation. Profiles without a location are listed below for follow-up.</Text>}
      </Card>

      <SectionTitle title="Priority profiles without a current location" subtitle="Includes support needs saved in citizen profiles, even when they have not shared GPS. Contact these residents; route calculation needs a location or distress signal." />
      <Card style={{ gap: 8 }}>{noLocation.length ? noLocation.map(({ citizen, needs, points }) => <View key={citizen.uid} style={[styles.personCard, { borderColor: colors.border, backgroundColor: colors.surfaceAlt }]}><View style={[styles.rank, { backgroundColor: '#7B4EA3' }]}><MaterialCommunityIcons name="account-alert-outline" size={18} color="#fff" /></View><View style={{ flex: 1 }}><Text style={[styles.personName, { color: colors.text }]}>{citizen.fullName || 'Citizen'}</Text><Text style={[styles.caption, { color: colors.muted }]}>Priority reason: {safeSupportNeeds(needs).filter(item => item.toLowerCase() !== 'no additional assistance needs').join(', ') || 'Marked as needing help'}</Text></View><Text style={[styles.points, { color: '#7B4EA3' }]}>{points} pts</Text></View>) : <Text style={[styles.caption, { color: colors.muted }]}>No additional assistance profiles are waiting for a location.</Text>}</Card>
      </>}
      <Text style={[styles.caption, { color: colors.danger, marginTop: 12 }]}>Road routes use the public OSRM road network and marked shelters/zones only. It cannot see live closures, flood depth, vehicle capacity, shelter capacity, or road safety. Verify routes with responders and official authorities before dispatch.</Text>
    </ScrollView>
  </SafeAreaView>;
}

function Metric({ label, value, color }: { label: string; value: string; color: string }) { return <View style={[styles.metric, { borderColor: `${color}50` }]}><Text style={[styles.metricValue, { color }]}>{value}</Text><Text style={styles.metricLabel}>{label}</Text></View>; }
const styles = StyleSheet.create({ screen: { flex: 1 }, sectionNav: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, padding: 5, borderWidth: 1, borderRadius: 12, marginTop: 12 }, sectionTab: { minHeight: 40, borderRadius: 9, paddingHorizontal: 12, flexGrow: 1, flexBasis: 130, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 7 }, topGrid: { gap: 12, marginTop: 12 }, topGridWide: { flexDirection: 'row', alignItems: 'stretch' }, gridColumn: { flex: 1, minWidth: 0 }, overviewCard: {}, broadcastCard: { marginTop: 0 }, overviewTop: { flexDirection: 'row', alignItems: 'center', gap: 8 }, statusPill: { minHeight: 30, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 9, borderRadius: 20 }, statusText: { fontSize: 11, fontWeight: '900' }, clearButton: { minHeight: 54, borderWidth: 1, borderRadius: 10, padding: 9, flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 3 }, clearTitle: { color: '#21824F', fontSize: 12, fontWeight: '900' }, headingRow: { flexDirection: 'row', alignItems: 'center', gap: 8 }, cardTitle: { fontSize: 15, fontWeight: '800' }, caption: { fontSize: 11, lineHeight: 16 }, metrics: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 6 }, metric: { flexGrow: 1, minWidth: 75, borderWidth: 1, borderRadius: 10, padding: 10 }, metricValue: { fontSize: 20, fontWeight: '900' }, metricLabel: { color: '#65758B', fontSize: 10, marginTop: 2 }, levelList: { gap: 7 }, levelCard: { minHeight: 68, borderWidth: 1, borderRadius: 10, padding: 10, flexDirection: 'row', alignItems: 'center', gap: 10 }, levelDot: { width: 12, height: 12, borderRadius: 6 }, levelTitle: { fontSize: 13, fontWeight: '800' }, chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, chip: { minHeight: 36, borderWidth: 1, borderRadius: 20, paddingHorizontal: 10, justifyContent: 'center' }, notice: { flexDirection: 'row', alignItems: 'center', gap: 9, borderRadius: 9, padding: 10 }, primaryButton: { minHeight: 46, borderRadius: 10, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }, primaryButtonText: { color: '#fff', fontSize: 12, fontWeight: '800', textAlign: 'center' }, personCard: { borderWidth: 1, borderRadius: 9, padding: 10, flexDirection: 'row', alignItems: 'center', gap: 9 }, rank: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' }, rankText: { color: '#fff', fontSize: 12, fontWeight: '900' }, personName: { fontSize: 12, fontWeight: '800', flex: 1 }, points: { fontSize: 12, fontWeight: '900' } });
