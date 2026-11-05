import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Card } from '../../components/Card';
import { ResponderHeader } from '../../components/ResponderHeader';
import { SectionTitle } from '../../components/SectionTitle';
import { ScrollHint, useScrollHint } from '../../components/ScrollHint';
import { useResponderData } from '../../hooks/useResponderData';
import { NO_SUPPORT_NEEDS } from '../../data/supportNeeds';
import { useTheme } from '../../theme';

function Stat({ label, value, icon, color, onPress, wide }: { label: string; value: number; icon: keyof typeof MaterialCommunityIcons.glyphMap; color: string; onPress: () => void; wide: boolean }) {
  const { colors } = useTheme();
  return <Pressable onPress={onPress} style={{ width: wide ? '24%' : '48%' }}><Card style={[styles.stat, { borderColor: colors.border }]}><View style={styles.statTop}><View style={[styles.statIcon, { backgroundColor: `${color}18` }]}><MaterialCommunityIcons name={icon} size={19} color={color} /></View><MaterialCommunityIcons name="arrow-top-right" size={16} color={colors.muted} /></View><Text style={[styles.statValue, { color: colors.text }]}>{value}</Text><Text style={[styles.statLabel, { color: colors.muted }]}>{label}</Text></Card></Pressable>;
}

export default function ResponderDashboard() {
  const { colors, spacing } = useTheme();
  const { width } = useWindowDimensions();
  const { citizens, signals, reports, error } = useResponderData();
  const scrollHint = useScrollHint();
  const vulnerableCount = citizens.filter(person => person.supportNeeds?.some(item => item !== NO_SUPPORT_NEEDS)).length;
  const openSignals = signals.filter(signal => signal.status !== 'resolved');

  return <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
    <ScrollView contentContainerStyle={{ padding: spacing.base, paddingBottom: 48 }} onLayout={scrollHint.onLayout} onContentSizeChange={scrollHint.onContentSizeChange} onScroll={scrollHint.onScroll} scrollEventThrottle={scrollHint.scrollEventThrottle}>
      <ResponderHeader title="Response operations" subtitle="A live overview of reports, distress requests, and community support" />
      {error && <Card style={[styles.error, { borderColor: colors.danger }]}><MaterialCommunityIcons name="alert-circle-outline" size={19} color={colors.danger} /><Text style={{ color: colors.danger, flex: 1, fontSize: 12 }}>{error}</Text></Card>}
      <View style={styles.stats}>
        <Stat wide={width >= 1050} label="Registered citizens" value={citizens.length} icon="account-group-outline" color={colors.primary} onPress={() => router.push('/(responder)/users')} />
        <Stat wide={width >= 1050} label="Assistance profiles" value={vulnerableCount} icon="account-alert-outline" color={colors.secondary} onPress={() => router.push('/(responder)/users')} />
        <Stat wide={width >= 1050} label="Open distress signals" value={openSignals.length} icon="signal-variant" color={colors.danger} onPress={() => router.push('/(responder)/map')} />
        <Stat wide={width >= 1050} label="Open response reports" value={reports.filter(report => report.status !== 'resolved').length} icon="file-alert-outline" color={colors.success} onPress={() => router.push('/(responder)/reports')} />
      </View>

      <SectionTitle title="Recent distress signals" action={<Pressable onPress={() => router.push('/(responder)/map')}><Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700' }}>View all</Text></Pressable>} />
      <Card style={{ paddingVertical: 2 }}>
        {openSignals.length ? openSignals.slice(0, 3).map((signal, index) => {
          const citizen = citizens.find(person => person.uid === signal.userId);
          return <Pressable key={signal.signalId} onPress={() => router.push('/(responder)/map')} style={[styles.signalRow, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]}>
            <MaterialCommunityIcons name="map-marker-alert-outline" size={22} color={colors.danger} />
            <View style={{ flex: 1 }}><Text style={[styles.rowTitle, { color: colors.text }]}>{citizen?.fullName || signal.name || 'Citizen distress signal'}</Text><Text style={{ color: colors.muted, fontSize: 11, marginTop: 3 }}>{signal.status} · {signal.accuracyKnown ? `±${Math.round(signal.accuracyMeters)} m GPS` : 'GPS accuracy unknown'}</Text></View>
            <MaterialCommunityIcons name="chevron-right" size={20} color={colors.muted} />
          </Pressable>;
        }) : <Text style={[styles.empty, { color: colors.muted }]}>No open distress signals.</Text>}
      </Card>

      <SectionTitle title="Operations" />
      <Pressable onPress={() => router.push('/(responder)/map')} style={[styles.operation, { backgroundColor: colors.navy }]}><MaterialCommunityIcons name="map-search-outline" size={22} color="#FFFFFF" /><View style={{ flex: 1 }}><Text style={styles.operationTitle}>Open operations map</Text><Text style={styles.operationSub}>View live signals, shared locations, weather and hazards</Text></View><MaterialCommunityIcons name="arrow-right" size={19} color="#FFFFFF" /></Pressable>
      <Pressable onPress={() => router.push('/(responder)/weather')} style={[styles.weatherOperation, { backgroundColor: colors.surface, borderColor: colors.border }]}><View style={[styles.weatherIcon, { backgroundColor: colors.blueSurface }]}><MaterialCommunityIcons name="weather-partly-rainy" size={21} color={colors.primary} /></View><View style={{ flex: 1 }}><Text style={[styles.weatherTitle, { color: colors.text }]}>Weather & hazards</Text><Text style={[styles.weatherSub, { color: colors.muted }]}>Local forecast, rain, wind and recent hazard reports</Text></View><MaterialCommunityIcons name="arrow-right" size={19} color={colors.primary} /></Pressable>
    </ScrollView>
    <ScrollHint visible={scrollHint.visible} />
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 }, stat: { minHeight: 118, justifyContent: 'center' }, statTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, statIcon: { width: 36, height: 36, borderRadius: 9, alignItems: 'center', justifyContent: 'center' }, statValue: { fontSize: 24, fontWeight: '800', marginTop: 10 }, statLabel: { fontSize: 12, marginTop: 3 },
  error: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 12 }, signalRow: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 10 }, rowTitle: { fontSize: 13, fontWeight: '700' }, empty: { paddingVertical: 18, fontSize: 13 },
  operation: { minHeight: 74, borderRadius: 12, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }, operationTitle: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' }, operationSub: { color: '#DCE6F3', fontSize: 11, lineHeight: 16, marginTop: 3 }, weatherOperation: { minHeight: 68, borderWidth: 1, borderRadius: 12, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', gap: 11, marginTop: 8 }, weatherIcon: { width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' }, weatherTitle: { fontSize: 13, fontWeight: '700' }, weatherSub: { fontSize: 10, lineHeight: 15, marginTop: 3 },
});
