import { Fragment, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Card } from '../../components/Card';
import { ResponderHeader } from '../../components/ResponderHeader';
import { SectionTitle } from '../../components/SectionTitle';
import { useResponderData } from '../../hooks/useResponderData';
import { useAuth } from '../../providers/AuthProvider';
import { updateCitizenSafetyByResponder, type SafetyStatus } from '../../lib/citizenSafetyService';
import { useTheme } from '../../theme';
import { NO_SUPPORT_NEEDS } from '../../data/supportNeeds';

const statusLabels: Record<string, string> = { safe: 'Safe', needs_help: 'Needs help', evacuated: 'Evacuated', staying_home: 'Staying home', unknown: 'No status shared' };
const statusOptions: { value: SafetyStatus; label: string }[] = [
  { value: 'safe', label: 'Safe' },
  { value: 'needs_help', label: 'Needs help' },
  { value: 'evacuated', label: 'Evacuated' },
  { value: 'staying_home', label: 'Staying home' },
];
export default function ResponderUsersScreen() {
  const { colors, spacing } = useTheme(); const { width } = useWindowDimensions(); const { citizens, statuses, locations } = useResponderData(); const { user } = useAuth();
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState<'all' | 'vulnerable' | 'other'>('all');
  const [page, setPage] = useState(1);
  const [updatingUid, setUpdatingUid] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const isVulnerable = (item: typeof citizens[number]) => Boolean(item.supportNeeds?.some(need => need.trim().toLowerCase() !== NO_SUPPORT_NEEDS.toLowerCase()));
  const filtered = useMemo(() => citizens.filter(item => `${item.fullName} ${item.email} ${item.municipality} ${item.barangay}`.toLowerCase().includes(query.trim().toLowerCase())), [citizens, query]);
  const vulnerableCount = filtered.filter(isVulnerable).length;
  const list = filtered.filter(item => group === 'all' || (group === 'vulnerable' ? isVulnerable(item) : !isVulnerable(item))).sort((a, b) => Number(isVulnerable(b)) - Number(isVulnerable(a)));
  const pageCount = Math.max(1, Math.ceil(list.length / 5));
  const currentPage = Math.min(page, pageCount);
  const visibleCitizens = list.slice((currentPage - 1) * 5, currentPage * 5);
  const needsHelpCount = citizens.filter(citizen => statuses[citizen.uid]?.status === 'needs_help').length;
  const changeStatus = async (uid: string, status: SafetyStatus) => {
    if (!user || updatingUid) return;
    setUpdatingUid(uid);
    setStatusMessage('');
    try {
      await updateCitizenSafetyByResponder(uid, status, user.uid);
      setStatusMessage(`Status updated to ${statusLabels[status]}. The citizen can see the update in SENTINEL.`);
    } catch (error) {
      setStatusMessage(error instanceof Error ? `Status not updated: ${error.message}` : 'Status could not be updated. Check responder access and connection.');
    } finally { setUpdatingUid(''); }
  };
  return <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}><ScrollView contentContainerStyle={[styles.page, { padding: spacing.base, paddingBottom: 32, maxWidth: width >= 1200 ? 1280 : undefined, alignSelf: 'center', width: '100%' }]}>
    <ResponderHeader title="People and assistance" subtitle="Review citizen records, declared support needs, and voluntarily shared status" />
    <View style={styles.summaryRow}>{[
      { label: 'Registered citizens', value: citizens.length, icon: 'account-group-outline' as const, color: colors.primary },
      { label: 'Assistance profiles', value: citizens.filter(isVulnerable).length, icon: 'account-alert-outline' as const, color: '#7650A0' },
      { label: 'Sharing location', value: Object.keys(locations).length, icon: 'crosshairs-gps' as const, color: colors.success },
      { label: 'Need help', value: needsHelpCount, icon: 'alarm-light-outline' as const, color: colors.danger },
    ].map(metric => <Card key={metric.label} style={[styles.summaryCard, { backgroundColor: colors.surface, borderColor: colors.border }]}><View style={[styles.summaryIcon, { backgroundColor: `${metric.color}18` }]}><MaterialCommunityIcons name={metric.icon} size={19} color={metric.color} /></View><Text style={[styles.summaryValue, { color: colors.text }]}>{metric.value}</Text><Text style={[styles.summaryLabel, { color: colors.muted }]}>{metric.label}</Text></Card>)}</View>
    <View style={[styles.toolbar, { backgroundColor: colors.surface, borderColor: colors.border }]}>
    <View style={[styles.search, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}><MaterialCommunityIcons name="magnify" size={20} color={colors.muted} /><TextInput value={query} onChangeText={value => { setQuery(value); setPage(1); }} placeholder="Search name, email, or barangay" placeholderTextColor={colors.muted} style={{ flex: 1, color: colors.text, paddingVertical: 10 }} /><Text style={{ color: colors.muted, fontSize: 11 }}>{filtered.length}</Text></View>
    <View style={styles.filters}>{([{ key: 'all', title: `All ${filtered.length}` }, { key: 'vulnerable', title: `Assistance needs ${vulnerableCount}` }, { key: 'other', title: `No listed needs ${filtered.length - vulnerableCount}` }] as const).map(item => <Pressable key={item.key} accessibilityRole="button" accessibilityState={{ selected: group === item.key }} onPress={() => { setGroup(item.key); setPage(1); }} style={[styles.filter, { backgroundColor: group === item.key ? colors.primary : colors.surface, borderColor: group === item.key ? colors.primary : colors.border }]}><Text style={{ color: group === item.key ? '#fff' : colors.text, fontSize: 11, fontWeight: '700' }}>{item.title}</Text></Pressable>)}</View>
    </View>
    <SectionTitle title={group === 'all' ? `${list.length} citizen records` : group === 'vulnerable' ? 'Citizens who may need assistance' : 'Other citizens'} subtitle="Location is shown only while the citizen has location sharing enabled." />
    {statusMessage ? <Text accessibilityRole="alert" style={{ color: statusMessage.startsWith('Status not') ? colors.danger : colors.success, fontSize: 12, lineHeight: 17 }}>{statusMessage}</Text> : null}
    {group === 'all' && vulnerableCount > 0 && <Text style={[styles.groupHeading, { color: colors.primary }]}>MAY NEED ASSISTANCE</Text>}
    <Text style={[styles.sub, { color: colors.muted }]}>Page {currentPage} of {pageCount} | 5 citizens per page</Text>
    <View style={styles.peopleGrid}>{visibleCitizens.map((citizen, index) => { const safety = statuses[citizen.uid] ?? { status: 'unknown' as const }; const point = locations[citizen.uid]; const vulnerable = isVulnerable(citizen); return <Fragment key={citizen.uid}>{group === 'all' && vulnerableCount > 0 && index === vulnerableCount && <Text style={[styles.groupHeading, { color: colors.muted, marginTop: 10 }]}>OTHER CITIZENS</Text>}<Card style={[styles.person, { width: width >= 1100 ? '48.8%' : '100%', backgroundColor: colors.surface, borderColor: vulnerable ? '#D6C6E8' : colors.border }]}>
      <View style={[styles.avatar, { backgroundColor: colors.blueSurface }]}><MaterialCommunityIcons name="account-outline" size={22} color={colors.primary} /></View>
      <View style={{ flex: 1 }}><Text style={[styles.name, { color: colors.text }]}>{citizen.fullName || 'Name not provided'}</Text><Text style={[styles.sub, { color: colors.muted }]}>{citizen.email}</Text><Text style={[styles.sub, { color: colors.muted }]}>{[citizen.barangay, citizen.municipality].filter(Boolean).join(', ') || citizen.address || 'Address not provided'}</Text>
        <View style={styles.badges}><View style={[styles.status, { backgroundColor: safety.status === 'needs_help' ? colors.dangerSurface : colors.surfaceAlt }]}><Text style={{ color: safety.status === 'needs_help' ? colors.danger : colors.text, fontSize: 11, fontWeight: '700' }}>{statusLabels[safety.status] ?? 'No status shared'}</Text></View>{vulnerable && <View style={[styles.status, { backgroundColor: '#F1EAF7' }]}><Text style={{ color: '#68428A', fontSize: 11, fontWeight: '700' }}>Assistance needs listed</Text></View>}</View>
        {safety.reason ? <Text style={[styles.sub, { color: colors.muted }]}>Reason: {safety.reason}</Text> : null}
        <Text style={[styles.statusPrompt, { color: colors.text }]}>Update response status</Text>
        <View style={styles.statusControls}>{statusOptions.map(option => <Pressable key={option.value} accessibilityRole="button" accessibilityState={{ selected: safety.status === option.value, disabled: Boolean(updatingUid) }} disabled={Boolean(updatingUid)} onPress={() => void changeStatus(citizen.uid, option.value)} style={[styles.statusControl, { backgroundColor: safety.status === option.value ? colors.primary : colors.background, borderColor: safety.status === option.value ? colors.primary : colors.border, opacity: updatingUid === citizen.uid ? 0.6 : 1 }]}><Text style={{ color: safety.status === option.value ? '#fff' : colors.text, fontSize: 10, fontWeight: '700' }}>{updatingUid === citizen.uid ? 'Updating…' : option.label}</Text></Pressable>)}</View>
        {citizen.phone ? <Text style={[styles.sub, { color: colors.muted }]}>Phone: {citizen.phone}</Text> : null}
        <Text style={[styles.sub, { color: colors.muted }]}>Assistance needs: {citizen.supportNeeds?.length ? citizen.supportNeeds.join(', ') : 'None listed'}</Text>
        <Text style={[styles.sub, { color: colors.muted }]}>{point ? `Sharing location · ${point.latitude.toFixed(5)}, ${point.longitude.toFixed(5)}${point.accuracy ? ` · ±${Math.round(point.accuracy)} m` : ''}` : 'Live location not shared'}</Text>
      </View>
    </Card></Fragment>; })}</View>
    <View style={{ minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}><Pressable accessibilityRole="button" disabled={currentPage <= 1} onPress={() => setPage(currentPage - 1)} style={[styles.filter, { minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: colors.surface, borderColor: colors.border, opacity: currentPage <= 1 ? .45 : 1 }]}><MaterialCommunityIcons name="chevron-left" size={17} color={colors.text} /><Text style={{ color: colors.text, fontSize: 11, fontWeight: '700' }}>Previous</Text></Pressable><Text style={{ color: colors.muted, fontSize: 11 }}>{currentPage} / {pageCount}</Text><Pressable accessibilityRole="button" disabled={currentPage >= pageCount} onPress={() => setPage(currentPage + 1)} style={[styles.filter, { minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: colors.surface, borderColor: colors.border, opacity: currentPage >= pageCount ? .45 : 1 }]}><Text style={{ color: colors.text, fontSize: 11, fontWeight: '700' }}>Next</Text><MaterialCommunityIcons name="chevron-right" size={17} color={colors.text} /></Pressable></View>
    {!list.length && <Card><Text style={{ color: colors.muted, fontSize: 13 }}>No citizen accounts match this search.</Text></Card>}
  </ScrollView></SafeAreaView>;
}
const styles = StyleSheet.create({ page: { gap: 10 }, summaryRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 }, summaryCard: { flexGrow: 1, flexBasis: '22%', minWidth: 145, minHeight: 94, borderWidth: 1, paddingVertical: 10, paddingHorizontal: 12 }, summaryIcon: { width: 31, height: 31, borderRadius: 8, alignItems: 'center', justifyContent: 'center' }, summaryValue: { fontSize: 21, fontWeight: '800', marginTop: 6 }, summaryLabel: { fontSize: 11, marginTop: 1 }, toolbar: { padding: 11, borderWidth: 1, borderRadius: 12 }, search: { minHeight: 48, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8 }, filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 10 }, filter: { minHeight: 40, borderWidth: 1, borderRadius: 9, paddingHorizontal: 11, justifyContent: 'center' }, peopleGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start' }, groupHeading: { fontSize: 10, fontWeight: '800', letterSpacing: 0.8, marginTop: 6, marginBottom: 8 }, person: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 9, borderWidth: 1 }, avatar: { width: 42, height: 42, borderRadius: 10, alignItems: 'center', justifyContent: 'center' }, name: { fontSize: 15, fontWeight: '700' }, sub: { fontSize: 11, lineHeight: 16, marginTop: 4 }, badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 }, status: { alignSelf: 'flex-start', borderRadius: 5, paddingHorizontal: 8, paddingVertical: 5, marginTop: 7 }, statusPrompt: { fontSize: 11, fontWeight: '800', marginTop: 8 }, statusControls: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 6 }, statusControl: { minHeight: 35, borderWidth: 1, borderRadius: 7, paddingHorizontal: 8, justifyContent: 'center' } });
