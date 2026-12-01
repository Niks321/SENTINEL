import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ResponderHeader } from './ResponderHeader';
import { useResponderData } from '../hooks/useResponderData';
import { useAuth } from '../providers/AuthProvider';
import { isAssessmentApiConfigured, requestAiEvacuationPlan, type AiEvacuationPlanResponse } from '../lib/assessmentService';
import { buildEvacuationAssignments, buildEvacuationPeople, calculateSupportNeedPoints, findRoadEvacuationRoute, formatDistance, formatDuration, type EvacuationAssignment, type RoadEvacuationRoute } from '../lib/evacuationPlanner';
import { subscribeActiveWarning, type ActiveWarning } from '../lib/responderService';
import { useTheme } from '../theme';

type ViewFilter = 'priority' | 'located' | 'follow_up';
type NeedFilter = 'all' | 'pwd' | 'senior' | 'pregnant' | 'children' | 'medical';
type FollowUpPerson = { citizen: (ReturnType<typeof useResponderData>['citizens'])[number]; needs: string[]; points: number };
const needFilters: { id: NeedFilter; label: string }[] = [{ id: 'all', label: 'All needs' }, { id: 'pwd', label: 'PWD / mobility' }, { id: 'senior', label: 'Seniors' }, { id: 'pregnant', label: 'Pregnant' }, { id: 'children', label: 'Children' }, { id: 'medical', label: 'Medical' }];
function matchesNeedFilter(needs: string[], filter: NeedFilter) {
  const text = needs.join(' ').toLowerCase();
  if (filter === 'all') return true;
  if (filter === 'pwd') return /\bpwd\b|disab|wheelchair|mobility/.test(text);
  if (filter === 'senior') return /senior|elder|older adult/.test(text);
  if (filter === 'pregnant') return /pregnan|maternity/.test(text);
  if (filter === 'children') return /child|infant|minor/.test(text);
  return /medical|condition|medication/.test(text);
}

function getNeeds(value: unknown) {
  return Array.isArray(value) ? value.filter((need): need is string => typeof need === 'string' && need.trim().length > 0 && need.toLowerCase() !== 'no additional assistance needs') : [];
}

const alertColors: Record<ActiveWarning['warningLevel'], string> = { none: '#25734D', yellow: '#946200', orange: '#B64A12', red: '#B42318' };

export default function EvacuationPeopleScreen() {
  const { colors, spacing } = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= 1000;
  const { user } = useAuth();
  const { citizens, statuses, locations, signals, features } = useResponderData();
  const [activeWarning, setActiveWarning] = useState<ActiveWarning | null>(null);
  const [filter, setFilter] = useState<ViewFilter>('priority');
  const [needFilter, setNeedFilter] = useState<NeedFilter>('all');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [routing, setRouting] = useState(false);
  const [routes, setRoutes] = useState<Record<string, RoadEvacuationRoute | null>>({});
  const [aiPlan, setAiPlan] = useState<AiEvacuationPlanResponse | null>(null);
  const [routeMessage, setRouteMessage] = useState('');

  useEffect(() => subscribeActiveWarning(setActiveWarning, error => setRouteMessage(error.message)), []);

  const people = useMemo(() => buildEvacuationPeople(citizens, statuses, locations, signals, features), [citizens, statuses, locations, signals, features]);
  const planningFeatures = useMemo(() => features.map(feature => feature.type === 'danger'
    ? { ...feature, warningLevel: activeWarning ? activeWarning.warningLevel === 'none' ? 'green' as const : activeWarning.warningLevel : feature.warningLevel ?? 'green' }
    : feature), [features, activeWarning]);
  const assignments = useMemo(() => buildEvacuationAssignments(people, planningFeatures), [people, planningFeatures]);
  const priorityAssignments = assignments.filter(person => person.source === 'map_marker' || person.priority !== 'other');
  const followUp: FollowUpPerson[] = useMemo(() => {
    const locatedIds = new Set(people.map(person => person.id));
    return citizens
      .filter(citizen => !locatedIds.has(citizen.uid))
      .map(citizen => ({
        citizen,
        needs: getNeeds(citizen.supportNeeds),
        points: calculateSupportNeedPoints(getNeeds(citizen.supportNeeds)) + (statuses[citizen.uid]?.status === 'needs_help' ? 50 : 0),
      }))
      .sort((a, b) => b.points - a.points);
  }, [citizens, people, statuses]);

  const term = search.trim().toLowerCase();
  const matchesAssignment = (person: EvacuationAssignment) => matchesNeedFilter(person.supportNeeds, needFilter) && (!term || `${person.name} ${person.reason} ${person.supportNeeds.join(' ')}`.toLowerCase().includes(term));
  const matchesFollowUp = ({ citizen, needs }: FollowUpPerson) => matchesNeedFilter(needs, needFilter) && (!term || `${citizen.fullName} ${citizen.barangay} ${citizen.municipality} ${needs.join(' ')}`.toLowerCase().includes(term));
  const filteredAssignments = (filter === 'priority' ? priorityAssignments : assignments).filter(matchesAssignment);
  const filteredFollowUp = followUp.filter(matchesFollowUp);
  const pageCount = Math.max(1, Math.ceil((filter === 'follow_up' ? filteredFollowUp.length : filteredAssignments.length) / 5));
  const currentPage = Math.min(page, pageCount);
  const visibleAssignments = filteredAssignments.slice((currentPage - 1) * 5, currentPage * 5);
  const visibleFollowUp = filteredFollowUp.slice((currentPage - 1) * 5, currentPage * 5);
  const activeLevel = activeWarning?.warningLevel ?? 'none';
  const summary = [
    { label: 'Priority response', value: priorityAssignments.length, icon: 'account-alert-outline' as const, color: '#74439A' },
    { label: 'Located', value: assignments.length, icon: 'crosshairs-gps' as const, color: colors.primary },
    { label: 'Need contact', value: followUp.length, icon: 'phone-alert-outline' as const, color: '#946200' },
  ];

  const calculateRoutes = async () => {
    if (routing) return;
    const shelters = planningFeatures.filter(f => f.type === 'evacuation');
    const dangerZones = planningFeatures.filter(f => f.type === 'danger');
    const routeCandidates = assignments.filter(person => person.shelter).slice(0, 5);
    if (!shelters.length) {
      setRouteMessage('No safe evacuation site is marked. Add an Evacuation marker on the Operations Map, then try again.');
      return;
    }
    setRouting(true);
    setRoutes({});
    setAiPlan(null);
    setRouteMessage(`Generating AI evacuation plan and road routes for ${assignments.length} located people…`);
    try {
      const roadPromise = Promise.allSettled(
        routeCandidates.map(async person => [person.id, await findRoadEvacuationRoute(person, planningFeatures)] as const),
      );
      let plan: AiEvacuationPlanResponse | null = null;
      let usedPythonBackend = false;

      if (user && isAssessmentApiConfigured()) {
        try {
          plan = await requestAiEvacuationPlan(user, {
            warning_level: activeLevel,
            disaster_type: activeWarning?.disasterType || 'General',
            people: people.map(p => ({
              id: p.id,
              name: p.name,
              latitude: p.latitude,
              longitude: p.longitude,
              priority_points: p.priorityPoints,
              is_distress: p.priority === 'distress' || p.reason.includes('distress'),
              needs_help: p.reason.includes('needing help'),
              support_needs: p.supportNeeds,
            })),
            shelters: shelters.map(s => ({ id: s.id, name: s.name, latitude: s.latitude, longitude: s.longitude })),
            danger_zones: dangerZones.map(z => ({
              id: z.id,
              name: z.name,
              warningLevel: z.warningLevel,
              coordinates: z.coordinates,
            })),
          });
          usedPythonBackend = true;
        } catch {
          plan = null;
        }
      }

      if (!plan) {
        plan = {
          engine: 'local-planner-fallback',
          warning_level: activeLevel,
          disaster_type: activeWarning?.disasterType || 'General',
          summary: `Evacuation plan generated for ${assignments.length} located people (${assignments.filter(a => a.inDangerZone).length} in danger zones).`,
          assignments: assignments.map((item, idx) => {
            const joined = item.supportNeeds.join(' ').toLowerCase();
            const transport = /medical|pregnan/.test(joined)
              ? 'EMS Ambulance / Medical Escort'
              : /pwd|disab|mobility/.test(joined)
                ? 'Wheelchair-Accessible Rescue Van'
                : 'Priority Evacuation Shuttle';
            const team = /medical|pregnan/.test(joined) ? 'Health / EMS Team' : 'MDRRMO Evacuation Team';
            const distM = item.distanceMeters ?? 0;
            const estMin = item.shelter ? Math.max(2, Math.round((distM / 1000) / 25 * 60)) : null;
            return {
              id: item.id,
              name: item.name,
              priority_rank: idx + 1,
              priority_score: item.totalPriorityPoints,
              priority_reason: item.inDangerZone
                ? `${item.reason || 'Located'} · Inside active danger zone`
                : item.reason || 'Shared live location',
              in_danger_zone: item.inDangerZone,
              avoids_danger_zones: !item.inDangerZone,
              shelter_id: item.shelter?.id ?? null,
              shelter_name: item.shelter?.name ?? null,
              distance_meters: item.distanceMeters ?? null,
              estimated_minutes: estMin,
              transport_mode: transport,
              assigned_team: team,
              action_steps: [
                ...(item.inDangerZone ? ['Immediate extraction required: person is inside an active danger zone.'] : []),
                ...(item.supportNeeds.length ? [`Prepare support for: ${item.supportNeeds.join(', ')}.`] : []),
                item.shelter
                  ? `Route to ${item.shelter.name} (${Math.round(distM)} m, ~${estMin} min) via ${transport}.`
                  : 'No evacuation center assigned.',
              ],
            };
          }),
        };
      }

      const results = await roadPromise;
      const next = Object.fromEntries(results.flatMap(result => result.status === 'fulfilled' ? [result.value] : [])) as Record<string, RoadEvacuationRoute | null>;
      setRoutes(next);
      setAiPlan(plan);
      const count = Object.values(next).filter(Boolean).length;
      setRouteMessage(
        `${usedPythonBackend ? 'Python AI Planner' : 'Local Planner'}: ${plan.assignments.length} prioritized · ${count} road route${count === 1 ? '' : 's'} calculated. Confirm road conditions before dispatch.`,
      );
    } catch (error) {
      setRouteMessage(error instanceof Error ? error.message : 'Road routing is unavailable.');
    } finally {
      setRouting(false);
    }
  };

  return <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]} edges={['top']}>
    <ScrollView contentContainerStyle={[styles.page, { padding: spacing.base, paddingBottom: 36, maxWidth: 1320 }]}>
      <ResponderHeader title="Evacuation people" subtitle="Review priority cases, location status and route options" />

      <View style={[styles.alertStrip, { backgroundColor: activeLevel === 'none' ? colors.successSurface : `${alertColors[activeLevel]}12`, borderColor: activeLevel === 'none' ? colors.success : alertColors[activeLevel] }]}>
        <View style={[styles.alertDot, { backgroundColor: activeLevel === 'none' ? colors.success : alertColors[activeLevel] }]} />
        <Text style={[styles.alertText, { color: colors.text }]}>{activeLevel === 'none' ? 'No active warning' : `${activeLevel.toUpperCase()} WARNING`}</Text>
        <Text numberOfLines={1} style={[styles.alertDetail, { color: colors.muted }]}>{activeWarning?.disasterType || 'Operations status'}</Text>
        <MaterialCommunityIcons name="shield-check-outline" size={19} color={activeLevel === 'none' ? colors.success : alertColors[activeLevel]} />
      </View>

      <View style={[styles.summaryRow, wide && styles.summaryRowWide]}>{summary.map(item => <View key={item.label} style={[styles.summaryCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={[styles.summaryIcon, { backgroundColor: `${item.color}15` }]}><MaterialCommunityIcons name={item.icon} size={20} color={item.color} /></View>
        <View><Text style={[styles.summaryValue, { color: colors.text }]}>{item.value}</Text><Text style={[styles.summaryLabel, { color: colors.muted }]}>{item.label}</Text></View>
      </View>)}</View>

      <View style={[styles.mainGrid, wide && styles.mainGridWide]}>
        <View style={[styles.rosterPane, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.rosterHeader}>
            <View style={{ flex: 1 }}><Text style={[styles.panelTitle, { color: colors.text }]}>Response roster</Text><Text style={[styles.panelSubtitle, { color: colors.muted }]}>Sorted by support priority and danger-zone exposure</Text></View>
            <Text style={[styles.resultCount, { color: colors.primary }]}>{filter === 'follow_up' ? visibleFollowUp.length : visibleAssignments.length}</Text>
          </View>
          <View style={[styles.searchField, { backgroundColor: colors.background, borderColor: colors.border }]}>
            <MaterialCommunityIcons name="magnify" size={20} color={colors.muted} />
            <TextInput value={search} onChangeText={value => { setSearch(value); setPage(1); }} placeholder="Search a name, area or support need" placeholderTextColor={colors.muted} accessibilityLabel="Search evacuation roster" style={[styles.searchInput, { color: colors.text }]} />
            {search.length > 0 && <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => { setSearch(''); setPage(1); }}><MaterialCommunityIcons name="close-circle" size={18} color={colors.muted} /></Pressable>}
          </View>
          <View style={styles.filterRow}>{([
            { id: 'priority', label: 'Priority', count: priorityAssignments.length },
            { id: 'located', label: 'All located', count: assignments.length },
            { id: 'follow_up', label: 'Need contact', count: followUp.length },
          ] as const).map(item => <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: filter === item.id }} onPress={() => { setFilter(item.id); setPage(1); }} style={[styles.filterButton, { backgroundColor: filter === item.id ? colors.navy : colors.background, borderColor: filter === item.id ? colors.navy : colors.border }]}>
            <Text style={[styles.filterText, { color: filter === item.id ? '#fff' : colors.text }]}>{item.label}</Text><Text style={[styles.filterCount, { color: filter === item.id ? '#fff' : colors.muted }]}>{item.count}</Text>
          </Pressable>)}</View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.needFilterRow}>{needFilters.map(item => <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: needFilter === item.id }} onPress={() => { setNeedFilter(item.id); setPage(1); }} style={[styles.needFilterButton, { backgroundColor: needFilter === item.id ? colors.blueSurface : colors.background, borderColor: needFilter === item.id ? colors.primary : colors.border }]}><Text style={{ color: needFilter === item.id ? colors.primary : colors.text, fontSize: 10, fontWeight: '700' }}>{item.label}</Text></Pressable>)}</ScrollView>

          {filter !== 'follow_up' ? <View style={styles.peopleList}>
            {visibleAssignments.map((person, index) => <AssignmentRow key={person.id} person={person} index={index + 1} route={routes[person.id]} colors={colors} />)}
            {visibleAssignments.length === 0 && <EmptyRoster message={search ? 'No located people match this search.' : filter === 'priority' ? 'No located priority cases at this time.' : 'No active locations or map markers.'} colors={colors} />}
          </View> : <View style={styles.peopleList}>
            {visibleFollowUp.map(({ citizen, needs, points }) => <View key={citizen.uid} style={[styles.followUpRow, { borderColor: colors.border }]}>
              <View style={[styles.priorityIcon, { backgroundColor: '#94620018' }]}><MaterialCommunityIcons name="account-question-outline" size={20} color="#946200" /></View>
              <View style={{ flex: 1, minWidth: 0 }}><Text style={[styles.personName, { color: colors.text }]}>{citizen.fullName || 'Citizen'}</Text><Text style={[styles.personDetails, { color: colors.muted }]}>{[citizen.barangay, citizen.municipality].filter(Boolean).join(', ') || 'Area not provided'} | {needs.join(', ') || (statuses[citizen.uid]?.status === 'needs_help' ? 'Marked as needing help' : 'No current location shared')}</Text></View>
              <Text style={[styles.points, { color: '#74439A' }]}>{points} pts</Text>
            </View>)}
            {visibleFollowUp.length === 0 && <EmptyRoster message={search ? 'No residents match this search.' : 'No residents are waiting for location follow-up.'} colors={colors} />}
          </View>}
          <View style={styles.pagination}><Pressable accessibilityRole="button" disabled={currentPage <= 1} onPress={() => setPage(current => Math.max(1, currentPage - 1))} style={[styles.pageButton, { backgroundColor: colors.background, borderColor: colors.border, opacity: currentPage <= 1 ? 0.45 : 1 }]}><MaterialCommunityIcons name="chevron-left" size={17} color={colors.text} /><Text style={{ color: colors.text, fontSize: 11, fontWeight: '700' }}>Previous</Text></Pressable><Text style={{ color: colors.muted, fontSize: 11 }}>Page {currentPage} of {pageCount} | 5 per page</Text><Pressable accessibilityRole="button" disabled={currentPage >= pageCount} onPress={() => setPage(current => Math.min(pageCount, currentPage + 1))} style={[styles.pageButton, { backgroundColor: colors.background, borderColor: colors.border, opacity: currentPage >= pageCount ? 0.45 : 1 }]}><Text style={{ color: colors.text, fontSize: 11, fontWeight: '700' }}>Next</Text><MaterialCommunityIcons name="chevron-right" size={17} color={colors.text} /></Pressable></View>
        </View>

        <View style={[styles.routePane, wide && styles.routePaneWide, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={[styles.routeIcon, { backgroundColor: colors.blueSurface }]}><MaterialCommunityIcons name="robot-outline" size={23} color={colors.primary} /></View>
          <Text style={[styles.routeTitle, { color: colors.text }]}>AI route & evacuation plan</Text>
          <Text style={[styles.routeCopy, { color: colors.muted }]}>Calculate danger-avoiding road routes and generate a Python AI evacuation dispatch plan for located people.</Text>
          <Pressable accessibilityRole="button" disabled={!assignments.length || routing} onPress={() => void calculateRoutes()} style={[styles.routeButton, { backgroundColor: colors.primary, opacity: !assignments.length || routing ? 0.5 : 1 }]}>
            {routing ? <ActivityIndicator color="#fff" /> : <MaterialCommunityIcons name="routes" size={19} color="#fff" />}
            <Text style={styles.routeButtonText}>{routing ? 'Calculating AI plan…' : 'Calculate AI routes & plan'}</Text>
          </Pressable>
          {routeMessage ? <Text accessibilityRole="alert" style={[styles.routeMessage, { color: colors.muted }]}>{routeMessage}</Text> : <Text style={[styles.routeFootnote, { color: colors.muted }]}>Road estimates do not include live closures, flood depth or shelter capacity. Confirm with local responders before dispatch.</Text>}
          {aiPlan ? (
            <View style={{ gap: 8, marginTop: 4 }}>
              <View style={[styles.routeResult, { backgroundColor: colors.successSurface }]}>
                <MaterialCommunityIcons name="check-circle-outline" size={17} color={colors.success} />
                <Text style={[styles.routeResultText, { color: colors.success }]}>{aiPlan.summary}</Text>
              </View>
              {aiPlan.assignments.slice(0, 5).map(planItem => (
                <View key={planItem.id} style={[styles.aiPlanCard, { borderColor: planItem.in_danger_zone ? colors.danger : colors.border, backgroundColor: colors.background }]}>
                  <View style={styles.personTitleRow}>
                    <Text style={[styles.personName, { color: colors.text }]}>{`#${planItem.priority_rank} ${planItem.name}`}</Text>
                    <Text style={[styles.points, { color: planItem.in_danger_zone ? colors.danger : colors.primary }]}>{`${planItem.priority_score} pts`}</Text>
                  </View>
                  <Text style={[styles.personDetails, { color: colors.muted }]}>{`Why priority: ${planItem.priority_reason}`}</Text>
                  <Text style={[styles.personDetails, { color: colors.primary, fontWeight: '700' }]}>
                    {`${planItem.transport_mode} · ${planItem.assigned_team}`}
                  </Text>
                  {planItem.action_steps.map((step, stepIdx) => (
                    <Text key={stepIdx} style={[styles.personDetails, { color: colors.muted }]}>{`• ${step}`}</Text>
                  ))}
                </View>
              ))}
            </View>
          ) : null}
        </View>
      </View>
    </ScrollView>
  </SafeAreaView>;
}

function AssignmentRow({ person, index, route, colors }: { person: EvacuationAssignment; index: number; route?: RoadEvacuationRoute | null; colors: ReturnType<typeof useTheme>['colors'] }) {
  const accent = person.inDangerZone ? colors.danger : person.priority === 'other' ? colors.primary : '#74439A';
  const routeText = route
    ? `${route.shelter.name} · ${formatDistance(route.distanceMeters)} · ${formatDuration(route.durationSeconds)}`
    : route === null ? 'No safe road route found' : person.shelter ? `${person.shelter.name} · ${formatDistance(person.distanceMeters)} straight-line estimate` : 'No marked evacuation center';
  return <View style={[styles.personRow, { borderColor: person.inDangerZone ? `${colors.danger}55` : colors.border, backgroundColor: person.inDangerZone ? colors.dangerSurface : colors.surface }]}>
    <View style={[styles.personIndex, { backgroundColor: `${accent}16` }]}><Text style={[styles.indexText, { color: accent }]}>{String(index).padStart(2, '0')}</Text></View>
    <View style={{ flex: 1, minWidth: 0, gap: 5 }}>
      <View style={styles.personTitleRow}><Text numberOfLines={1} style={[styles.personName, { color: colors.text }]}>{person.name}</Text><Text style={[styles.points, { color: accent }]}>{person.totalPriorityPoints} pts</Text></View>
      <View style={styles.tagRow}>
        <View style={[styles.tag, { backgroundColor: person.inDangerZone ? colors.danger : person.nearDangerZone ? colors.warningSurface : colors.blueSurface }]}>
          <Text style={[styles.tagText, { color: person.inDangerZone ? '#fff' : person.nearDangerZone ? colors.warning : colors.primary }]}>
            {person.inDangerZone ? 'DANGER ZONE' : person.nearDangerZone ? 'NEAR DANGER' : person.priority === 'other' ? 'LOCATED' : 'PRIORITY'}
          </Text>
        </View>
        {person.source === 'map_marker' && <View style={[styles.tag, { backgroundColor: colors.secondarySurface }]}><Text style={[styles.tagText, { color: '#785000' }]}>MAP MARKER</Text></View>}
      </View>
      <Text style={[styles.personDetails, { color: colors.muted }]}>{person.reason || 'Shared location'}</Text>
      <View style={styles.destinationRow}><MaterialCommunityIcons name={route ? 'routes' : 'map-marker-outline'} size={15} color={route ? colors.success : colors.primary} /><Text style={[styles.destination, { color: route ? colors.success : colors.primary }]}>{routeText}</Text></View>
    </View>
  </View>;
}

function EmptyRoster({ message, colors }: { message: string; colors: ReturnType<typeof useTheme>['colors'] }) {
  return <View style={styles.emptyRoster}><MaterialCommunityIcons name="account-search-outline" size={27} color={colors.muted} /><Text style={[styles.emptyText, { color: colors.muted }]}>{message}</Text></View>;
}

const styles = StyleSheet.create({
  needFilterRow: { paddingHorizontal: 14, paddingBottom: 10, gap: 6 }, needFilterButton: { minHeight: 34, borderWidth: 1, borderRadius: 17, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center' }, pagination: { minHeight: 48, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 5 }, pageButton: { minHeight: 36, borderWidth: 1, borderRadius: 7, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', gap: 2 },
  screen: { flex: 1 }, page: { width: '100%', alignSelf: 'center', gap: 14 },
  alertStrip: { minHeight: 48, borderWidth: 1, borderRadius: 10, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 }, alertDot: { width: 9, height: 9, borderRadius: 5 }, alertText: { fontSize: 13, fontWeight: '800', letterSpacing: 0.2 }, alertDetail: { flex: 1, fontSize: 12 },
  summaryRow: { flexDirection: 'row', gap: 7 }, summaryRowWide: { gap: 9 }, summaryCard: { flex: 1, minWidth: 0, minHeight: 78, borderWidth: 1, borderRadius: 11, padding: 9, flexDirection: 'row', alignItems: 'center', gap: 7 }, summaryIcon: { width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' }, summaryValue: { fontSize: 22, fontWeight: '800' }, summaryLabel: { fontSize: 12, marginTop: 2 },
  mainGrid: { flexDirection: 'column', gap: 12 }, mainGridWide: { flexDirection: 'row', alignItems: 'flex-start' }, rosterPane: { flex: 1, minWidth: 0, borderWidth: 1, borderRadius: 12, overflow: 'hidden' }, rosterHeader: { minHeight: 76, paddingHorizontal: 18, paddingVertical: 13, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#D5DEE9' }, panelTitle: { fontSize: 17, fontWeight: '800', letterSpacing: 0.15 }, panelSubtitle: { fontSize: 12, lineHeight: 17, marginTop: 3 }, resultCount: { fontSize: 19, fontWeight: '800' },
  searchField: { minHeight: 48, borderWidth: 1, borderRadius: 9, marginHorizontal: 14, marginTop: 14, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 9 }, searchInput: { flex: 1, minWidth: 0, fontSize: 14, paddingVertical: 10 }, filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, padding: 14, paddingBottom: 12 }, filterButton: { minHeight: 42, flexGrow: 1, flexBasis: 100, borderWidth: 1, borderRadius: 8, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }, filterText: { fontSize: 12, fontWeight: '700' }, filterCount: { fontSize: 11, fontWeight: '700' }, peopleList: { paddingHorizontal: 14, paddingBottom: 14, gap: 8 },
  personRow: { minHeight: 112, borderWidth: 1, borderRadius: 10, padding: 12, flexDirection: 'row', alignItems: 'flex-start', gap: 11 }, personIndex: { width: 38, height: 38, borderRadius: 9, alignItems: 'center', justifyContent: 'center' }, indexText: { fontSize: 13, fontWeight: '800' }, personTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 }, personName: { flex: 1, minWidth: 0, fontSize: 14, fontWeight: '700' }, points: { fontSize: 12, fontWeight: '800' }, tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 }, tag: { borderRadius: 4, paddingHorizontal: 6, paddingVertical: 3 }, tagText: { fontSize: 9, fontWeight: '800', letterSpacing: 0.45 }, personDetails: { fontSize: 12, lineHeight: 17 }, destinationRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 5 }, destination: { flex: 1, fontSize: 12, fontWeight: '600', lineHeight: 17 },
  followUpRow: { minHeight: 78, borderWidth: 1, borderRadius: 10, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }, priorityIcon: { width: 38, height: 38, borderRadius: 9, alignItems: 'center', justifyContent: 'center' }, emptyRoster: { minHeight: 150, alignItems: 'center', justifyContent: 'center', gap: 9, padding: 20 }, emptyText: { fontSize: 13, textAlign: 'center', lineHeight: 19 },
  routePane: { width: '100%', borderWidth: 1, borderRadius: 12, padding: 17, gap: 10 }, routePaneWide: { width: 390, flexShrink: 0 }, aiPlanCard: { borderWidth: 1, borderRadius: 10, padding: 10, gap: 3 }, routeIcon: { width: 43, height: 43, borderRadius: 10, alignItems: 'center', justifyContent: 'center' }, routeTitle: { fontSize: 16, fontWeight: '800' }, routeCopy: { fontSize: 13, lineHeight: 19 }, routeButton: { minHeight: 47, borderRadius: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }, routeButtonText: { color: '#fff', fontSize: 13, fontWeight: '700' }, routeMessage: { fontSize: 12, lineHeight: 18 }, routeFootnote: { fontSize: 11, lineHeight: 16 }, routeResult: { minHeight: 38, borderRadius: 7, paddingHorizontal: 10, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 7 }, routeResultText: { fontSize: 11, fontWeight: '700', flex: 1 },
});
