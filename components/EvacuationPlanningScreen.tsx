import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ResponderHeader } from './ResponderHeader';
import { useResponderData } from '../hooks/useResponderData';
import { buildEvacuationAssignments, buildEvacuationPeople } from '../lib/evacuationPlanner';
import { subscribeActiveWarning, type ActiveWarning } from '../lib/responderService';
import { useTheme } from '../theme';

const warningColors: Record<ActiveWarning['warningLevel'], string> = { none: '#25734D', yellow: '#946200', orange: '#B64A12', red: '#B42318' };

export default function EvacuationPlanningScreen() {
  const { colors, spacing } = useTheme();
  const { citizens, statuses, locations, signals, features } = useResponderData();
  const [activeWarning, setActiveWarning] = useState<ActiveWarning | null>(null);
  const [message, setMessage] = useState('');

  useEffect(() => subscribeActiveWarning(setActiveWarning, error => setMessage(error.message)), []);

  const people = useMemo(() => buildEvacuationPeople(citizens, statuses, locations, signals, features), [citizens, statuses, locations, signals, features]);
  const planningFeatures = useMemo(() => features.map(feature => feature.type === 'danger'
    ? { ...feature, warningLevel: activeWarning ? activeWarning.warningLevel === 'none' ? 'green' as const : activeWarning.warningLevel : feature.warningLevel ?? 'green' }
    : feature), [features, activeWarning]);
  const assignments = useMemo(() => buildEvacuationAssignments(people, planningFeatures), [people, planningFeatures]);
  const locatedCitizenIds = new Set(people.map(person => person.id));
  const priorityCount = assignments.filter(person => person.priority !== 'other' || person.source === 'map_marker').length
    + citizens.filter(citizen => !locatedCitizenIds.has(citizen.uid)
      && (statuses[citizen.uid]?.status === 'needs_help' || (Array.isArray(citizen.supportNeeds) && citizen.supportNeeds.some(need => need.toLowerCase() !== 'no additional assistance needs')))).length;
  const safeCenters = planningFeatures.filter(feature => feature.type === 'evacuation').length;
  const warningLevel = activeWarning?.warningLevel ?? 'none';

  return <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]} edges={['top']}>
    <ScrollView contentContainerStyle={[styles.page, { padding: spacing.base, paddingBottom: 36 }]}>
      <ResponderHeader title="Evacuation overview" subtitle="Current warning status and response readiness" />
      <View style={[styles.statusCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={styles.statusHeading}>
          <View style={[styles.statusIcon, { backgroundColor: `${warningColors[warningLevel]}16` }]}><MaterialCommunityIcons name={warningLevel === 'none' ? 'shield-check-outline' : 'alarm-light-outline'} size={22} color={warningColors[warningLevel]} /></View>
          <View style={{ flex: 1 }}><Text style={[styles.kicker, { color: colors.muted }]}>CURRENT OPERATIONS STATUS</Text><Text style={[styles.statusTitle, { color: colors.text }]}>{warningLevel === 'none' ? 'No active warning' : `${warningLevel.toUpperCase()} warning`}</Text></View>
          <View style={[styles.statusPill, { backgroundColor: `${warningColors[warningLevel]}16` }]}><View style={[styles.dot, { backgroundColor: warningColors[warningLevel] }]} /><Text style={[styles.statusPillText, { color: warningColors[warningLevel] }]}>{warningLevel === 'none' ? 'STABLE' : 'ACTIVE'}</Text></View>
        </View>
        <Text style={[styles.statusDescription, { color: colors.muted }]}>{activeWarning?.message || 'No active public warning. Marked danger zones are shown using the responder map status.'}</Text>
        <View style={[styles.rule, { backgroundColor: colors.border }]} />
        <View style={styles.metrics}>
          <Metric label="Located people" value={assignments.length} icon="crosshairs-gps" color={colors.primary} colors={colors} />
          <Metric label="Priority cases" value={priorityCount} icon="account-alert-outline" color="#74439A" colors={colors} />
          <Metric label="Safe centers" value={safeCenters} icon="home-group" color={colors.success} colors={colors} />
        </View>
      </View>

      {message ? <View accessibilityRole="alert" style={[styles.feedback, { backgroundColor: colors.surfaceAlt }]}><MaterialCommunityIcons name="information-outline" size={17} color={colors.primary} /><Text style={[styles.feedbackText, { color: colors.text }]}>{message}</Text></View> : null}

      <View style={[styles.note, { backgroundColor: colors.secondarySurface }]}><MaterialCommunityIcons name="information-outline" size={18} color="#785000" /><Text style={styles.noteText}>Route suggestions and marked safe centers are planning aids. Confirm closures, flooding, and shelter capacity with local authorities before dispatch.</Text></View>
    </ScrollView>
  </SafeAreaView>;
}

function Metric({ label, value, icon, color, colors }: { label: string; value: number; icon: keyof typeof MaterialCommunityIcons.glyphMap; color: string; colors: ReturnType<typeof useTheme>['colors'] }) {
  return <View style={[styles.metric, { borderColor: colors.border }]}><MaterialCommunityIcons name={icon} size={18} color={color} /><Text style={[styles.metricValue, { color: colors.text }]}>{value}</Text><Text style={[styles.metricLabel, { color: colors.muted }]}>{label}</Text></View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 }, page: { width: '100%', maxWidth: 1120, alignSelf: 'center', gap: 14 },
  statusCard: { borderWidth: 1, borderRadius: 12, padding: 19, gap: 13 }, statusHeading: { flexDirection: 'row', alignItems: 'center', gap: 11 }, statusIcon: { width: 46, height: 46, borderRadius: 11, alignItems: 'center', justifyContent: 'center' }, kicker: { fontSize: 10, fontWeight: '800', letterSpacing: 1 }, statusTitle: { fontSize: 21, fontWeight: '800', marginTop: 3 }, statusPill: { minHeight: 29, borderRadius: 20, paddingHorizontal: 9, flexDirection: 'row', alignItems: 'center', gap: 6 }, statusPillText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.4 }, dot: { width: 7, height: 7, borderRadius: 4 }, statusDescription: { fontSize: 13, lineHeight: 19 }, rule: { height: StyleSheet.hairlineWidth }, metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 }, metric: { flex: 1, minWidth: 145, minHeight: 77, borderWidth: 1, borderRadius: 9, padding: 10, flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }, metricValue: { fontSize: 19, fontWeight: '800' }, metricLabel: { flexBasis: '100%', fontSize: 11 },
  feedback: { minHeight: 42, borderRadius: 8, padding: 11, flexDirection: 'row', alignItems: 'center', gap: 8 }, feedbackText: { flex: 1, fontSize: 12, lineHeight: 17 }, note: { minHeight: 48, borderRadius: 9, padding: 11, flexDirection: 'row', alignItems: 'flex-start', gap: 8 }, noteText: { flex: 1, color: '#614400', fontSize: 12, lineHeight: 18 },
});
