import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { ReactNode } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Card } from '../../components/Card';
import { BackButton } from '../../components/BackButton';
import { ResponderHeader } from '../../components/ResponderHeader';
import { useAuth } from '../../providers/AuthProvider';
import { getIncidentAssessment, recordAssessmentReview, type AssessmentRequest, type AssessmentSource, type ReviewAction } from '../../lib/assessmentService';
import { useTheme } from '../../theme';

type Assessment = Record<string, any>;
const validSources: AssessmentSource[] = ['distress', 'report', 'conversation'];
function lines(value: unknown): string[] { return Array.isArray(value) ? value.map(item => typeof item === 'string' ? item : JSON.stringify(item)) : []; }
function pretty(value: unknown): string { return typeof value === 'string' ? value : value == null ? 'Not available' : JSON.stringify(value, null, 2); }

export default function IncidentAssessmentScreen() {
  const { colors, spacing } = useTheme();
  const { user } = useAuth();
  const params = useLocalSearchParams<{ source?: string; incident_id?: string; citizen_uid?: string }>();
  const source = validSources.includes(params.source as AssessmentSource) ? params.source as AssessmentSource : null;
  const request = useMemo<AssessmentRequest | null>(() => source && params.incident_id ? { source, incident_id: params.incident_id, ...(params.citizen_uid ? { citizen_uid: params.citizen_uid } : {}) } : null, [source, params.incident_id, params.citizen_uid]);
  const [assessment, setAssessment] = useState<Assessment | null>(null);
  const [assessmentFor, setAssessmentFor] = useState('');
  const [error, setError] = useState('');
  const [errorFor, setErrorFor] = useState('');
  const [reviewNote, setReviewNote] = useState('');
  const [reviewMessage, setReviewMessage] = useState('');
  const [reviewing, setReviewing] = useState(false);
  const requestKey = request ? `${request.source}:${request.incident_id}:${request.citizen_uid ?? ''}` : '';

  useEffect(() => {
    let active = true;
    if (!user || !request) return;
    void getIncidentAssessment(user, request).then(value => { if (active) { setAssessment(value); setAssessmentFor(`${request.source}:${request.incident_id}:${request.citizen_uid ?? ''}`); } }).catch(reason => { if (active) { setError(reason instanceof Error ? reason.message : 'Assessment could not be loaded.'); setErrorFor(`${request.source}:${request.incident_id}:${request.citizen_uid ?? ''}`); } });
    return () => { active = false; };
  }, [user, request]);

  const review = async (action: ReviewAction) => {
    if (!user || !request || reviewing) return;
    if (action === 'approved') {
      Alert.alert('Approve assessment for responder review?', 'This records your review decision only. It does not dispatch a team, issue a warning, or certify a route.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Record approval', onPress: () => void submitReview(action) },
      ]);
      return;
    }
    await submitReview(action);
  };
  const submitReview = async (action: ReviewAction) => {
    if (!user || !request) return;
    setReviewing(true); setReviewMessage('');
    try { await recordAssessmentReview(user, { ...request, action, note: reviewNote.trim() }); setReviewMessage(`Review recorded: ${action}. No dispatch or public warning was issued.`); }
    catch (reason) { setReviewMessage(reason instanceof Error ? reason.message : 'Could not record review.'); }
    finally { setReviewing(false); }
  };

  const priority = assessment?.priority;
  const priorityColor = priority === 'Critical' ? colors.danger : priority === 'High' ? '#C56A17' : priority === 'Moderate' ? '#B08900' : colors.success;
  const analysis = assessment?.incident?.message_analysis;
  const situation = assessment?.situation ?? {};
  const bulletList = (items: unknown, empty: string) => lines(items).length ? lines(items).map((item, index) => <Text key={`${index}-${item}`} style={[styles.body, { color: colors.text }]}>• {item}</Text>) : <Text style={[styles.body, { color: colors.muted }]}>{empty}</Text>;

  return <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]} edges={['top']}><ScrollView contentContainerStyle={{ padding: spacing.base, paddingBottom: 32, maxWidth: 1100, width: '100%', alignSelf: 'center' }}>
    <BackButton label="Previous page" />
    <ResponderHeader title="Incident assessment" subtitle="Evidence-led responder decision support · human review required" />
    {!request && <Card style={{ marginTop: 12 }}><Text style={[styles.sectionTitle, { color: colors.text }]}>Choose an incident to assess</Text><Text style={[styles.body, { color: colors.muted, marginTop: 6 }]}>Open this page from a response report or a citizen conversation to assess its available incident data.</Text></Card>}
    {request && assessmentFor !== requestKey && errorFor !== requestKey && <Card style={[styles.loading, { marginTop: 12 }]}><ActivityIndicator color={colors.primary} /><Text style={[styles.body, { color: colors.muted }]}>Loading stored incident, map, and available weather context…</Text></Card>}
    {error && errorFor === requestKey ? <Card style={{ marginTop: 12, borderColor: colors.danger }}><Text accessibilityRole="alert" style={[styles.body, { color: colors.danger }]}>{error}</Text><Pressable onPress={() => request && user && void getIncidentAssessment(user, request).then(value => { setAssessment(value); setAssessmentFor(requestKey); setErrorFor(''); }).catch(reason => { setError(String(reason)); setErrorFor(requestKey); })} style={[styles.button, { backgroundColor: colors.primary, marginTop: 10 }]}><Text style={styles.buttonText}>Retry assessment</Text></Pressable></Card> : null}
    {assessment && request && assessmentFor === requestKey && <>
      <Card style={[styles.priorityCard, { marginTop: 12, borderColor: `${priorityColor}70`, backgroundColor: `${priorityColor}12` }]}>
        <View style={styles.priorityHeading}><View><Text style={[styles.kicker, { color: colors.muted }]}>RECOMMENDED REVIEW PRIORITY</Text><Text style={[styles.priority, { color: priorityColor }]}>{priority ?? 'Unassigned'}</Text></View><MaterialCommunityIcons name="clipboard-pulse-outline" size={28} color={priorityColor} /></View>
        <Text style={[styles.body, { color: colors.text }]}>{assessment.incident?.summary}</Text>
        <Text style={[styles.kicker, { color: colors.muted, marginTop: 8 }]}>WHY THIS PRIORITY</Text>{bulletList(assessment.priority_criteria, 'No priority criteria were returned.')}
      </Card>
      <Box title="Incident report and message analysis" icon="text-box-search-outline">
        <Text style={[styles.kicker, { color: colors.muted }]}>REPORTED DESCRIPTION</Text><Text selectable style={[styles.body, { color: colors.text }]}>{analysis?.description || 'No message text supplied.'}</Text>
        <KeyValue label="Hazard types (keyword inference)" value={(analysis?.hazard_types ?? []).join(', ') || 'Not identified'} />
        <KeyValue label="Location and confidence" value={`${pretty(analysis?.reported_location?.value)} · ${analysis?.reported_location?.confidence ?? 'none'}`} />
        <KeyValue label="People / injuries / trapped" value={`${analysis?.affected_people ?? 'Unknown'} affected · injuries ${analysis?.injuries_reported ? 'reported' : 'not reported'} · trapped ${analysis?.trapped_people_reported ? 'reported' : 'not reported'}`} />
        <KeyValue label="Requested assistance" value={(analysis?.requested_assistance ?? []).join(', ') || 'Not specified'} />
        <KeyValue label="Report time" value={`${analysis?.reported_at ?? 'Unknown'}${analysis?.possibly_outdated ? ' · possibly outdated (>6 hours)' : ''}`} />
        <KeyValue label="Confidence" value={analysis?.confidence ?? 'unknown'} />
        <Text style={[styles.kicker, { color: colors.muted }]}>EVIDENCE</Text>{bulletList(analysis?.supporting_evidence, 'No supporting text evidence extracted.')}
        <Text style={[styles.kicker, { color: colors.muted }]}>INFERENCES</Text>{bulletList(analysis?.inferences, 'No keyword inference returned.')}
      </Box>
      <Box title="Recommended actions" icon="clipboard-check-outline">{(assessment.recommended_actions ?? []).map((item: any, index: number) => <View key={`${index}-${item.action}`} style={styles.action}><Text style={[styles.body, { color: colors.text, fontWeight: '700' }]}>{index + 1}. {item.action}</Text><Text style={[styles.body, { color: colors.muted }]}>Why: {item.why}</Text></View>)}</Box>
      <Box title="Resources and responder roles" icon="account-hard-hat-outline">{(assessment.recommended_resources ?? []).length ? assessment.recommended_resources.map((item: any, index: number) => <View key={`${index}-${item.resource}`} style={styles.action}><Text style={[styles.body, { color: colors.text, fontWeight: '700' }]}>{item.resource} · suggested {item.recommended_team_type}</Text><Text style={[styles.body, { color: colors.muted }]}>{item.availability}. {item.reason}</Text></View>) : <Text style={[styles.body, { color: colors.muted }]}>No specific resource request was identified in the report.</Text>}</Box>
      <Box title="Situation context" icon="map-search-outline">
        <KeyValue label="Stored citizen status" value={pretty(situation.citizen_safety)} /><KeyValue label="Profile assistance needs" value={pretty(situation.citizen_support_needs)} /><KeyValue label="Shared location" value={pretty(situation.shared_location)} />
        <KeyValue label="Weather/model data" value={pretty(situation.weather)} /><KeyValue label="Nearby marked hazard features" value={pretty(situation.nearby_marked_danger_features)} /><KeyValue label="Marked evacuation centers" value={pretty(situation.nearby_marked_centers)} />
        <KeyValue label="Possible duplicate reports" value={pretty(situation.possible_duplicate_reports)} /><KeyValue label="Conflicting reports" value={pretty(situation.conflicting_reports)} /><KeyValue label="Road access" value={String(situation.road_access ?? 'Not available')} />
      </Box>
      <Box title="Follow-up, source quality, and limits" icon="alert-decagram-outline">
        <Text style={[styles.kicker, { color: colors.muted }]}>VERIFY</Text>{bulletList(assessment.information_to_verify, 'No follow-up items returned.')}
        <Text style={[styles.kicker, { color: colors.muted }]}>DATA SOURCES</Text>{(assessment.sources ?? []).map((item: any, index: number) => <Text key={`${index}-${item.name}`} style={[styles.body, { color: colors.text }]}>{item.name} · {item.status}: {item.note}</Text>)}
        <Text style={[styles.kicker, { color: colors.muted }]}>LIMITATIONS</Text>{bulletList(assessment.limitations, 'No limitations were returned.')}
        <Text style={[styles.kicker, { color: colors.muted }]}>REASSESS WHEN</Text>{bulletList(assessment.reassess_when, 'Reassess when verified incident conditions change.')}
        <Text style={[styles.body, { color: colors.muted }]}>Assessed {assessment.assessed_at ?? 'time unavailable'}. This is deterministic decision support; recommendations do not issue official orders, dispatch responders, or certify route safety.</Text>
      </Box>
      <Card style={{ gap: 9, marginTop: 10 }}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Responder review</Text>
        <TextInput value={reviewNote} onChangeText={setReviewNote} placeholder="Optional review note (avoid unnecessary personal details)" placeholderTextColor={colors.muted} multiline style={[styles.note, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border }]} />
        <View style={styles.reviewButtons}><ReviewButton title="Mark reviewed" disabled={reviewing} onPress={() => void review('reviewed')} color={colors.primary} /><ReviewButton title="Approve assessment" disabled={reviewing} onPress={() => void review('approved')} color={colors.success} /><ReviewButton title="Reject / needs correction" disabled={reviewing} onPress={() => void review('rejected')} color={colors.danger} /></View>
        {reviewing && <ActivityIndicator color={colors.primary} />}{reviewMessage ? <Text accessibilityRole="alert" style={[styles.body, { color: reviewMessage.includes('recorded') ? colors.success : colors.danger }]}>{reviewMessage}</Text> : null}
      </Card>
    </>}
  </ScrollView></SafeAreaView>;
}

function Box({ title, icon, children }: { title: string; icon: keyof typeof MaterialCommunityIcons.glyphMap; children: ReactNode }) { const { colors } = useTheme(); return <Card style={{ gap: 8, marginTop: 10 }}><View style={styles.sectionHeader}><MaterialCommunityIcons name={icon} size={19} color={colors.primary} /><Text style={[styles.sectionTitle, { color: colors.text }]}>{title}</Text></View>{children}</Card>; }
function KeyValue({ label, value }: { label: string; value: string }) { const { colors } = useTheme(); return <View style={styles.keyValue}><Text style={[styles.key, { color: colors.muted }]}>{label}</Text><Text selectable style={[styles.body, { color: colors.text, flex: 1 }]}>{value}</Text></View>; }
function ReviewButton({ title, disabled, color, onPress }: { title: string; disabled: boolean; color: string; onPress: () => void }) { return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[styles.button, { backgroundColor: color, opacity: disabled ? .55 : 1 }]}><Text style={styles.buttonText}>{title}</Text></Pressable>; }
const styles = StyleSheet.create({ screen: { flex: 1 }, loading: { flexDirection: 'row', gap: 10, alignItems: 'center' }, priorityCard: { gap: 8, borderWidth: 1 }, priorityHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, kicker: { fontSize: 9, letterSpacing: .7, fontWeight: '800', marginTop: 3 }, priority: { fontSize: 26, fontWeight: '900', marginTop: 2 }, sectionHeader: { flexDirection: 'row', gap: 8, alignItems: 'center' }, sectionTitle: { fontSize: 15, fontWeight: '800' }, body: { fontSize: 12, lineHeight: 18 }, keyValue: { gap: 3, paddingVertical: 4, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#8795A522' }, key: { fontSize: 10, fontWeight: '700' }, action: { padding: 9, borderRadius: 8, backgroundColor: '#8795A510', gap: 4 }, note: { minHeight: 72, borderWidth: 1, borderRadius: 8, padding: 10, textAlignVertical: 'top' }, reviewButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, button: { minHeight: 40, borderRadius: 8, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' }, buttonText: { color: 'white', fontSize: 11, fontWeight: '800' } });
