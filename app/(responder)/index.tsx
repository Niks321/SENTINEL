import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Card } from '../../components/Card';
import { ResponderHeader } from '../../components/ResponderHeader';
import { SectionTitle } from '../../components/SectionTitle';
import { ScrollHint, useScrollHint } from '../../components/ScrollHint';
import { StatusChip } from '../../components/StatusChip';
import { useResponderData } from '../../hooks/useResponderData';
import { useAuth } from '../../providers/AuthProvider';
import { updateDistressSignalStatus, type DistressReport, type DistressStatus } from '../../lib/responderService';
import { NO_SUPPORT_NEEDS } from '../../data/supportNeeds';
import { useTheme } from '../../theme';

function KpiCard({
  label,
  value,
  icon,
  accent,
  urgent,
  onPress,
  columns,
}: {
  label: string;
  value: number;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  accent: string;
  urgent?: boolean;
  onPress: () => void;
  columns: 2 | 4;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.kpiWrapper,
        {
          width: columns === 4 ? '23.5%' : '48%',
          opacity: pressed ? 0.85 : 1,
        },
      ]}
    >
      <Card
        style={[
          styles.kpiCard,
          {
            backgroundColor: urgent ? colors.navy : colors.surface,
            borderColor: urgent ? colors.secondary : colors.border,
            borderWidth: urgent ? 1.5 : 1,
          },
        ]}
      >
        <View style={styles.kpiTop}>
          <View
            style={[
              styles.kpiIcon,
              { backgroundColor: urgent ? colors.secondary : `${accent}18` },
            ]}
          >
            <MaterialCommunityIcons
              name={icon}
              size={19}
              color={urgent ? colors.navy : accent}
            />
          </View>
          <MaterialCommunityIcons
            name="arrow-top-right"
            size={16}
            color={urgent ? colors.secondary : colors.muted}
          />
        </View>
        <Text style={[styles.kpiValue, { color: urgent ? '#FFFFFF' : colors.text }]}>{value}</Text>
        <Text numberOfLines={2} style={[styles.kpiLabel, { color: urgent ? '#D5DFE8' : colors.muted }]}>
          {label}
        </Text>
      </Card>
    </Pressable>
  );
}

const statusLabelMap: Record<DistressStatus, string> = {
  unassigned: 'New · Unassigned',
  acknowledged: 'Acknowledged',
  assigned: 'Assigned',
  on_the_way: 'On the way',
  resolved: 'Resolved',
};

function formatSignalTime(timestamp: number) {
  if (!timestamp) return 'Time unavailable';
  const date = new Date(timestamp);
  return date.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export default function ResponderDashboard() {
  const { colors, spacing } = useTheme();
  const { width } = useWindowDimensions();
  const { user } = useAuth();
  const { citizens, signals, reports, error } = useResponderData();
  const scrollHint = useScrollHint();
  const [updatingId, setUpdatingId] = useState('');
  const [actionError, setActionError] = useState('');
  const wide = width >= 1020;
  const kpiColumns: 2 | 4 = width >= 820 ? 4 : 2;
  const vulnerableCount = citizens.filter(person => person.supportNeeds?.some(item => item !== NO_SUPPORT_NEEDS)).length;
  const openSignals = signals
    .filter(signal => signal.status !== 'resolved')
    .sort((a, b) => {
      if (a.status === 'unassigned' && b.status !== 'unassigned') return -1;
      if (a.status !== 'unassigned' && b.status === 'unassigned') return 1;
      return b.createdAt - a.createdAt;
    });
  const unassignedCount = openSignals.filter(signal => signal.status === 'unassigned').length;
  const openReportsCount = reports.filter(report => report.status !== 'resolved').length;
  const displayError = error || actionError;

  const changeSignalStatus = async (signal: DistressReport, status: DistressStatus) => {
    if (!user || updatingId) return;
    setUpdatingId(signal.signalId);
    setActionError('');
    try {
      await updateDistressSignalStatus(signal, status, user);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not update distress signal status.');
    } finally {
      setUpdatingId('');
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['bottom']}>
      <ScrollView
        contentContainerStyle={[styles.scrollContent, { padding: spacing.base }]}
        onLayout={scrollHint.onLayout}
        onContentSizeChange={scrollHint.onContentSizeChange}
        onScroll={scrollHint.onScroll}
        scrollEventThrottle={scrollHint.scrollEventThrottle}
      >
        <View style={styles.pageContainer}>
          <ResponderHeader
            title="Response operations"
            subtitle="Live overview of distress signals, incident reports, and community support"
          />

          {displayError ? (
            <Card style={[styles.errorCard, { borderColor: colors.danger, backgroundColor: colors.dangerSurface }]}>
              <MaterialCommunityIcons name="alert-circle-outline" size={19} color={colors.danger} />
              <Text style={[styles.errorText, { color: colors.text }]}>{displayError}</Text>
            </Card>
          ) : null}

          <View style={styles.kpiGrid}>
            <KpiCard
              columns={kpiColumns}
              label="Open distress signals"
              value={openSignals.length}
              icon="signal-variant"
              accent={colors.danger}
              urgent={openSignals.length > 0}
              onPress={() => router.push('/(responder)/map')}
            />
            <KpiCard
              columns={kpiColumns}
              label="Registered citizens"
              value={citizens.length}
              icon="account-group-outline"
              accent={colors.primary}
              onPress={() => router.push('/(responder)/users')}
            />
            <KpiCard
              columns={kpiColumns}
              label="Assistance profiles"
              value={vulnerableCount}
              icon="account-alert-outline"
              accent={colors.secondary}
              onPress={() => router.push('/(responder)/users')}
            />
            <KpiCard
              columns={kpiColumns}
              label="Open response reports"
              value={openReportsCount}
              icon="file-alert-outline"
              accent={colors.success}
              onPress={() => router.push('/(responder)/reports')}
            />
          </View>

          <View style={[styles.contentGrid, wide && styles.contentGridWide]}>
            <View style={styles.signalsColumn}>
              <SectionTitle
                title={unassignedCount > 0 ? `Live distress signals (${unassignedCount} new)` : 'Live distress signals'}
                subtitle="Prioritized by unassigned and most recently received alerts"
                action={
                  <Pressable onPress={() => router.push('/(responder)/map')}>
                    <Text style={{ color: colors.secondary, fontSize: 12, fontWeight: '800' }}>Open map</Text>
                  </Pressable>
                }
              />

              {openSignals.length ? (
                <View style={styles.signalList}>
                  {openSignals.slice(0, 8).map(signal => {
                    const citizen = citizens.find(person => person.uid === signal.userId);
                    const isNew = signal.status === 'unassigned';
                    const busy = updatingId === signal.signalId;
                    const displayName = citizen?.fullName || signal.name || signal.email || signal.userId;
                    const contactText = [citizen?.phone, signal.email].filter(Boolean).join(' · ');

                    return (
                      <Card
                        key={signal.signalId}
                        style={[
                          styles.distressCard,
                          {
                            borderColor: isNew ? colors.secondary : colors.border,
                            backgroundColor: isNew ? colors.dangerSurface : colors.surface,
                            borderWidth: isNew ? 1.5 : 1,
                          },
                        ]}
                      >
                        <View style={styles.distressHeader}>
                          <View
                            style={[
                              styles.signalIcon,
                              { backgroundColor: isNew ? colors.secondary : colors.blueSurface },
                            ]}
                          >
                            <MaterialCommunityIcons
                              name={isNew ? 'alarm-light' : 'map-marker-alert-outline'}
                              size={20}
                              color={isNew ? colors.navy : colors.primary}
                            />
                          </View>
                          <View style={styles.distressHeaderCopy}>
                            <View style={styles.titleRow}>
                              <Text style={[styles.rowTitle, { color: colors.text }]}>{displayName}</Text>
                              <StatusChip
                                label={statusLabelMap[signal.status] ?? signal.status}
                                tone={isNew ? 'danger' : signal.status === 'on_the_way' ? 'success' : 'primary'}
                              />
                            </View>
                            <Text style={[styles.needText, { color: isNew ? colors.secondary : colors.primary }]}>
                              {signal.needType || 'General emergency'}
                            </Text>
                          </View>
                        </View>

                        <View style={styles.metaGrid}>
                          <View style={styles.metaItem}>
                            <MaterialCommunityIcons name="crosshairs-gps" size={14} color={colors.muted} />
                            <Text style={[styles.metaText, { color: colors.text }]}>
                              {`${signal.latitude.toFixed(5)}, ${signal.longitude.toFixed(5)}`}
                              {signal.accuracyKnown ? ` (±${Math.round(signal.accuracyMeters)} m)` : ' (accuracy unknown)'}
                            </Text>
                          </View>
                          <View style={styles.metaItem}>
                            <MaterialCommunityIcons name="clock-outline" size={14} color={colors.muted} />
                            <Text style={[styles.metaText, { color: colors.muted }]}>
                              {formatSignalTime(signal.createdAt)}
                            </Text>
                          </View>
                          {contactText ? (
                            <View style={styles.metaItem}>
                              <MaterialCommunityIcons name="card-account-details-outline" size={14} color={colors.muted} />
                              <Text style={[styles.metaText, { color: colors.muted }]}>{contactText}</Text>
                            </View>
                          ) : null}
                        </View>

                        {signal.details ? (
                          <Text style={[styles.detailsText, { color: colors.text, backgroundColor: colors.surface }]}>
                            {`“${signal.details}”`}
                          </Text>
                        ) : null}

                        <View style={styles.actionRow}>
                          <Pressable
                            accessibilityRole="button"
                            onPress={() => router.push({ pathname: '/(responder)/map', params: { focusSignalId: signal.signalId } })}
                            style={[styles.actionBtn, { backgroundColor: colors.navy }]}
                          >
                            <MaterialCommunityIcons name="map-marker-radius" size={14} color="#FFFFFF" />
                            <Text style={styles.actionBtnLight}>View location</Text>
                          </Pressable>

                          {signal.status === 'unassigned' ? (
                            <Pressable
                              accessibilityRole="button"
                              disabled={busy}
                              onPress={() => { void changeSignalStatus(signal, 'acknowledged'); }}
                              style={[styles.actionBtn, { backgroundColor: colors.secondary, opacity: busy ? 0.6 : 1 }]}
                            >
                              <MaterialCommunityIcons name="check" size={14} color={colors.navy} />
                              <Text style={[styles.actionBtnDark, { color: colors.navy }]}>
                                {busy ? 'Saving…' : 'Acknowledge'}
                              </Text>
                            </Pressable>
                          ) : null}

                          {signal.status !== 'on_the_way' ? (
                            <Pressable
                              accessibilityRole="button"
                              disabled={busy}
                              onPress={() => { void changeSignalStatus(signal, 'on_the_way'); }}
                              style={[styles.actionBtn, styles.actionBtnOutline, { borderColor: colors.primary, opacity: busy ? 0.6 : 1 }]}
                            >
                              <MaterialCommunityIcons name="truck-fast-outline" size={14} color={colors.primary} />
                              <Text style={[styles.actionBtnDark, { color: colors.primary }]}>On the way</Text>
                            </Pressable>
                          ) : null}

                          <Pressable
                            accessibilityRole="button"
                            disabled={busy}
                            onPress={() => { void changeSignalStatus(signal, 'resolved'); }}
                            style={[styles.actionBtn, styles.actionBtnOutline, { borderColor: colors.success, opacity: busy ? 0.6 : 1 }]}
                          >
                            <MaterialCommunityIcons name="check-circle-outline" size={14} color={colors.success} />
                            <Text style={[styles.actionBtnDark, { color: colors.success }]}>Resolve</Text>
                          </Pressable>
                        </View>
                      </Card>
                    );
                  })}
                </View>
              ) : (
                <Card style={styles.emptyCard}>
                  <MaterialCommunityIcons name="check-circle-outline" size={22} color={colors.success} />
                  <Text style={[styles.empty, { color: colors.muted }]}>No open distress signals at this time.</Text>
                </Card>
              )}
            </View>

            <View style={[styles.operationsColumn, wide && styles.operationsColumnWide]}>
              <SectionTitle title="Response tools" subtitle="Quick access to operational modules" />
              <View style={styles.toolStack}>
                <Pressable
                  onPress={() => router.push('/(responder)/map')}
                  style={({ pressed }) => [
                    styles.primaryTool,
                    { backgroundColor: colors.secondary, opacity: pressed ? 0.9 : 1 },
                  ]}
                >
                  <View style={styles.primaryToolIcon}>
                    <MaterialCommunityIcons name="map-search-outline" size={21} color={colors.navy} />
                  </View>
                  <View style={styles.toolCopy}>
                    <Text style={[styles.primaryToolTitle, { color: colors.navy }]}>Operations map</Text>
                    <Text style={[styles.primaryToolSub, { color: colors.navy }]}>
                      Distress pins, vulnerable profiles & hazard zones
                    </Text>
                  </View>
                  <MaterialCommunityIcons name="arrow-right" size={19} color={colors.navy} />
                </Pressable>

                <ToolCard
                  icon="weather-partly-rainy"
                  title="Weather & hazards"
                  subtitle="Forecast, wind, and active hazard reports"
                  onPress={() => router.push('/(responder)/weather')}
                  colors={colors}
                />
                <ToolCard
                  icon="bullhorn-outline"
                  title="Safety broadcasts"
                  subtitle="Send emergency alerts to all citizens"
                  onPress={() => router.push('/(responder)/communication/broadcasts')}
                  colors={colors}
                />
                <ToolCard
                  icon="account-arrow-right-outline"
                  title="Evacuation planning"
                  subtitle="Prioritize routes and vulnerable groups"
                  onPress={() => router.push('/(responder)/evacuation')}
                  colors={colors}
                />
                <ToolCard
                  icon="clipboard-pulse-outline"
                  title="Incident assessment"
                  subtitle="Decision-support review & prioritization"
                  onPress={() => router.push('/(responder)/assessment')}
                  colors={colors}
                />
              </View>
            </View>
          </View>
        </View>
      </ScrollView>
      <ScrollHint visible={scrollHint.visible} />
    </SafeAreaView>
  );
}

function ToolCard({
  icon,
  title,
  subtitle,
  onPress,
  colors,
}: {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  title: string;
  subtitle: string;
  onPress: () => void;
  colors: ReturnType<typeof useTheme>['colors'];
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.toolCard,
        { backgroundColor: colors.surface, borderColor: colors.border, opacity: pressed ? 0.85 : 1 },
      ]}
    >
      <View style={[styles.toolIcon, { backgroundColor: colors.navy }]}>
        <MaterialCommunityIcons name={icon} size={20} color="#FFFFFF" />
      </View>
      <View style={styles.toolCopy}>
        <Text style={[styles.toolTitle, { color: colors.text }]}>{title}</Text>
        <Text style={[styles.toolSub, { color: colors.muted }]}>{subtitle}</Text>
      </View>
      <MaterialCommunityIcons name="chevron-right" size={20} color={colors.secondary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  scrollContent: { paddingBottom: 48 },
  pageContainer: { width: '100%', maxWidth: 1360, alignSelf: 'center' },
  errorCard: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
  errorText: { flex: 1, fontSize: 12, lineHeight: 17 },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
    marginBottom: 4,
  },
  kpiWrapper: { minWidth: 145 },
  kpiCard: { minHeight: 112, justifyContent: 'space-between', padding: 14 },
  kpiTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  kpiIcon: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  kpiValue: { fontSize: 28, fontWeight: '800', marginTop: 10 },
  kpiLabel: { fontSize: 12, lineHeight: 16, fontWeight: '700', marginTop: 2 },
  contentGrid: { flexDirection: 'column', gap: 10 },
  contentGridWide: { flexDirection: 'row', alignItems: 'flex-start', gap: 24 },
  signalsColumn: { flex: 1, minWidth: 0 },
  operationsColumn: { flex: 1, minWidth: 0 },
  operationsColumnWide: { flex: 0.65, maxWidth: 440 },
  signalList: { gap: 12 },
  distressCard: { padding: 15, gap: 10 },
  distressHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  distressHeaderCopy: { flex: 1, minWidth: 0 },
  signalIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 },
  rowTitle: { fontSize: 15, fontWeight: '800', flexShrink: 1 },
  needText: { fontSize: 12, fontWeight: '800', marginTop: 3 },
  metaGrid: { gap: 5 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metaText: { fontSize: 12, flex: 1 },
  detailsText: { fontSize: 12, lineHeight: 17, padding: 10, borderRadius: 10, fontStyle: 'italic' },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 2 },
  actionBtn: { minHeight: 36, borderRadius: 10, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', gap: 5 },
  actionBtnOutline: { borderWidth: 1, backgroundColor: 'transparent' },
  actionBtnLight: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  actionBtnDark: { fontSize: 12, fontWeight: '800' },
  emptyCard: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 18 },
  empty: { fontSize: 13, flex: 1 },
  toolStack: { gap: 10 },
  primaryTool: {
    minHeight: 78,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  primaryToolIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  primaryToolTitle: { fontSize: 14, fontWeight: '800' },
  primaryToolSub: { fontSize: 11, lineHeight: 15, opacity: 0.85, marginTop: 2 },
  toolCard: {
    minHeight: 72,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  toolIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  toolCopy: { flex: 1, minWidth: 0 },
  toolTitle: { fontSize: 14, fontWeight: '800' },
  toolSub: { fontSize: 11, lineHeight: 15, marginTop: 2 },
});
