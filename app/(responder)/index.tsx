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
  const iconColor = color === colors.primary ? colors.secondary : color;
  return <Pressable onPress={onPress} style={{ width: wide ? '24%' : '48%' }}><Card style={[styles.stat, { borderColor: colors.navy, backgroundColor: colors.navy }]}><View style={styles.statTop}><View style={[styles.statIcon, { backgroundColor: `${iconColor}24` }]}><MaterialCommunityIcons name={icon} size={19} color={iconColor} /></View><MaterialCommunityIcons name="arrow-top-right" size={16} color={colors.secondary} /></View><Text style={[styles.statValue, { color: '#FFFFFF' }]}>{value}</Text><Text style={[styles.statLabel, { color: '#D5DFE8' }]}>{label}</Text></Card></Pressable>;
}

export default function ResponderDashboard() {
  const { colors, spacing } = useTheme();
  const { width } = useWindowDimensions();
  const { citizens, signals, reports, error } = useResponderData();
  const scrollHint = useScrollHint();
  const wide = width >= 1050;
  const vulnerableCount = citizens.filter(person => person.supportNeeds?.some(item => item !== NO_SUPPORT_NEEDS)).length;
  const openSignals = signals.filter(signal => signal.status !== 'resolved');

  return <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
    <ScrollView contentContainerStyle={{ padding: spacing.base, paddingBottom: 48 }} onLayout={scrollHint.onLayout} onContentSizeChange={scrollHint.onContentSizeChange} onScroll={scrollHint.onScroll} scrollEventThrottle={scrollHint.scrollEventThrottle}>
      <ResponderHeader title="Response operations" subtitle="A live overview of reports, distress requests, and community support" />
      {error && <Card style={[styles.error, { borderColor: colors.danger }]}><MaterialCommunityIcons name="alert-circle-outline" size={19} color={colors.danger} /><Text style={{ color: colors.danger, flex: 1, fontSize: 12 }}>{error}</Text></Card>}
      <View style={styles.stats}>
        <Stat wide={wide} label="Registered citizens" value={citizens.length} icon="account-group-outline" color={colors.primary} onPress={() => router.push('/(responder)/users')} />
        <Stat wide={wide} label="Assistance profiles" value={vulnerableCount} icon="account-alert-outline" color={colors.secondary} onPress={() => router.push('/(responder)/users')} />
        <Stat wide={wide} label="Open distress signals" value={openSignals.length} icon="signal-variant" color={colors.danger} onPress={() => router.push('/(responder)/map')} />
        <Stat wide={wide} label="Open response reports" value={reports.filter(report => report.status !== 'resolved').length} icon="file-alert-outline" color={colors.success} onPress={() => router.push('/(responder)/reports')} />
      </View>

      <View style={[styles.contentGrid, wide && styles.contentGridWide]}>
        <View style={styles.signalsColumn}>
          <SectionTitle title="Live distress signals" action={<Pressable onPress={() => router.push('/(responder)/map')}><Text style={{ color: colors.secondary, fontSize: 12, fontWeight: '800' }}>Open map</Text></Pressable>} />
          <Card style={styles.signalCard}>
            {openSignals.length ? openSignals.slice(0, 3).map((signal, index) => {
              const citizen = citizens.find(person => person.uid === signal.userId);
              return <Pressable key={signal.signalId} onPress={() => router.push('/(responder)/map')} style={[styles.signalRow, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]}>
                <View style={[styles.signalIcon, { backgroundColor: colors.dangerSurface }]}><MaterialCommunityIcons name="map-marker-alert-outline" size={20} color={colors.secondary} /></View>
                <View style={{ flex: 1 }}><Text style={[styles.rowTitle, { color: colors.text }]}>{citizen?.fullName || signal.name || 'Citizen distress signal'}</Text><Text style={{ color: colors.muted, fontSize: 11, marginTop: 4 }}>{signal.status} · {signal.accuracyKnown ? `±${Math.round(signal.accuracyMeters)} m GPS` : 'GPS accuracy unknown'}</Text></View>
                <MaterialCommunityIcons name="chevron-right" size={20} color={colors.muted} />
              </Pressable>;
            }) : <Text style={[styles.empty, { color: colors.muted }]}>No open distress signals.</Text>}
          </Card>
        </View>

        <View style={[styles.operationsColumn, wide && styles.operationsColumnWide]}>
          <SectionTitle title="Response tools" />
          <Pressable onPress={() => router.push('/(responder)/map')} style={[styles.operation, { backgroundColor: colors.secondary }]}><View style={styles.operationIcon}><MaterialCommunityIcons name="map-search-outline" size={21} color="#16324F" /></View><View style={{ flex: 1 }}><Text style={styles.operationTitle}>Operations map</Text><Text style={styles.operationSub}>Signals, locations and hazard layers</Text></View><MaterialCommunityIcons name="arrow-right" size={19} color="#16324F" /></Pressable>
          <Pressable onPress={() => router.push('/(responder)/weather')} style={[styles.weatherOperation, { backgroundColor: colors.surface, borderColor: colors.border }]}><View style={[styles.weatherIcon, { backgroundColor: colors.navy }]}><MaterialCommunityIcons name="weather-partly-rainy" size={21} color="#FFFFFF" /></View><View style={{ flex: 1 }}><Text style={[styles.weatherTitle, { color: colors.text }]}>Weather & hazards</Text><Text style={[styles.weatherSub, { color: colors.muted }]}>Forecast, wind and active hazard reports</Text></View><MaterialCommunityIcons name="arrow-right" size={19} color={colors.secondary} /></Pressable>
        </View>
      </View>
    </ScrollView>
    <ScrollHint visible={scrollHint.visible} />
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 }, stat: { minHeight: 118, justifyContent: 'center', borderRadius: 18, borderBottomWidth: 4, borderBottomColor: '#FF6B35', padding: 14, shadowOpacity: 0.02, elevation: 0 }, statTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, statIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' }, statValue: { fontSize: 28, fontWeight: '800', marginTop: 8 }, statLabel: { fontSize: 11, lineHeight: 15, marginTop: 3, fontWeight: '700' },
  contentGrid: { flexDirection: 'column' }, contentGridWide: { flexDirection: 'row', alignItems: 'flex-start', gap: 24 },
  signalsColumn: { flex: 1, minWidth: 0 }, operationsColumn: { flex: 1, minWidth: 0 }, operationsColumnWide: { flex: 0.65 },
  signalCard: { paddingHorizontal: 15, paddingVertical: 3 },
  error: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 12 }, signalRow: { minHeight: 76, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11 }, signalIcon: { width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center' }, rowTitle: { fontSize: 13, fontWeight: '800' }, empty: { paddingVertical: 20, fontSize: 13 },
  operation: { minHeight: 84, borderRadius: 17, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', gap: 10 }, operationIcon: { width: 40, height: 40, borderRadius: 14, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }, operationTitle: { color: '#16324F', fontSize: 14, fontWeight: '800' }, operationSub: { color: '#16324FCC', fontSize: 10, lineHeight: 15, marginTop: 4 }, weatherOperation: { minHeight: 76, borderWidth: 1, borderRadius: 17, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 }, weatherIcon: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' }, weatherTitle: { fontSize: 13, fontWeight: '800' }, weatherSub: { fontSize: 10, lineHeight: 15, marginTop: 3 },
});
