import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ResponderHeader } from './ResponderHeader';
import { useResponderData } from '../hooks/useResponderData';
import { useAuth } from '../providers/AuthProvider';
import { clearActiveWarning, clearSafetyBroadcastHistory, isAllClearBroadcast, removeSafetyBroadcast, sendSafetyBroadcast, setAutoBroadcastEnabled, subscribeActiveWarning, subscribeAutoBroadcastEnabled, subscribeIotSensors, subscribeSafetyBroadcasts, type ActiveWarning, type IotWaterSensor, type SafetyBroadcast, type WarningLevel } from '../lib/responderService';
import { buildResponderBroadcastSmsBody, openSmsComposer } from '../lib/smsAlertService';
import { useTheme } from '../theme';

const warningLevels: { level: WarningLevel; title: string; guidance: string; color: string }[] = [
  { level: 'yellow', title: 'Prepare', guidance: 'Advise residents to stay informed and prepare supplies.', color: '#946200' },
  { level: 'orange', title: 'Prepare to evacuate', guidance: 'Ask residents in affected areas to prepare to leave.', color: '#B64A12' },
  { level: 'red', title: 'Evacuate now', guidance: 'Direct residents to evacuate using official routes.', color: '#B42318' },
];
const disasterTypes = ['Storm / typhoon', 'Flood', 'Landslide', 'Earthquake', 'Fire', 'Other'];
const templates = [
  { category: 'Weather', warningLevel: 'yellow' as const, title: 'Heavy rain expected', message: 'Heavy rain is expected in your area. Avoid flooded roads, keep children close, and follow local government updates.' },
  { category: 'Flood', warningLevel: 'orange' as const, title: 'Flood safety advisory', message: 'Flooding may affect low-lying areas. Move to higher ground if water rises and do not walk or drive through floodwater.' },
  { category: 'Evacuation', warningLevel: 'orange' as const, title: 'Evacuation advisory', message: 'Prepare to evacuate as directed by local responders. Bring essential medicines, identification, water, and supplies for dependents.' },
  { category: 'Earthquake', warningLevel: 'red' as const, title: 'Earthquake safety update', message: 'An earthquake has been reported. Stay away from damaged buildings and follow official safety instructions.' },
];

function formatDate(value?: number) {
  if (!value) return 'Time unavailable';
  return new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeStyle: 'short' }).format(value);
}

export default function ResponderBroadcastScreen() {
  const { colors, spacing } = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= 1080;
  const { user } = useAuth();
  const { citizens } = useResponderData();
  const [broadcasts, setBroadcasts] = useState<SafetyBroadcast[]>([]);
  const [activeWarning, setActiveWarning] = useState<ActiveWarning | null>(null);
  const [warningLevel, setWarningLevel] = useState<WarningLevel>('yellow');
  const [disasterType, setDisasterType] = useState(disasterTypes[0]);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [includeEvacuationRoute, setIncludeEvacuationRoute] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [removingId, setRemovingId] = useState('');
  const [confirmRemoveId, setConfirmRemoveId] = useState('');
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [feedbackIsError, setFeedbackIsError] = useState(false);
  const [iotSensors, setIotSensors] = useState<IotWaterSensor[]>([]);
  const [autoBroadcastEnabled, setAutoBroadcastState] = useState(true);
  const [togglingAutoBroadcast, setTogglingAutoBroadcast] = useState(false);
  const [iotError, setIotError] = useState('');

  useEffect(() => subscribeSafetyBroadcasts(setBroadcasts, error => { setFeedback(error.message); setFeedbackIsError(true); }), []);
  useEffect(() => subscribeActiveWarning(setActiveWarning, error => { setFeedback(error.message); setFeedbackIsError(true); }), []);
  useEffect(() => subscribeIotSensors(
    sensors => { setIotError(''); setIotSensors(sensors); },
    error => {
      const msg = error.message || '';
      setIotError(msg.toLowerCase().includes('permission_denied')
        ? 'Live sensor sync requires deploying database.rules.json to Firebase (run: npx firebase-tools deploy --only database).'
        : msg);
    },
  ), []);
  useEffect(() => subscribeAutoBroadcastEnabled(
    enabled => { setAutoBroadcastState(enabled); },
    error => {
      const msg = error.message || '';
      if (msg.toLowerCase().includes('permission_denied')) {
        setIotError('Live sensor sync requires deploying database.rules.json to Firebase (run: npx firebase-tools deploy --only database).');
      }
    },
  ), []);

  const currentBroadcast = useMemo(() => broadcasts.find(item => item.id === activeWarning?.broadcastId) ?? broadcasts[0], [broadcasts, activeWarning?.broadcastId]);
  const hasActiveWarning = activeWarning?.warningLevel !== undefined && activeWarning.warningLevel !== 'none';
  const selectedLevel = warningLevels.find(item => item.level === warningLevel)!;

  const showFeedback = (value: string, error = false) => {
    setFeedback(value);
    setFeedbackIsError(error);
  };

  const chooseLevel = (level: WarningLevel) => {
    const option = warningLevels.find(item => item.level === level)!;
    setWarningLevel(level);
    setTitle(`${disasterType} - ${option.title}`);
  };

  const chooseDisaster = (value: string) => {
    setDisasterType(value);
    setTitle(`${value} - ${warningLevels.find(item => item.level === warningLevel)!.title}`);
  };

  const publish = async () => {
    if (!user || publishing || !title.trim() || !message.trim()) return;
    setPublishing(true);
    showFeedback('');
    try {
      const push = await sendSafetyBroadcast(user, {
        title: title.trim(), message: message.trim(), category: disasterType,
        disasterType, warningLevel, routeTrigger: includeEvacuationRoute,
      });
      showFeedback(push.configured
        ? `Alert published. Push sent to ${push.sent} device(s); ${push.failed} failed.${push.error ? ` Delivery details: ${push.error}.` : ''}`
        : 'Alert published. Background push delivery is not configured on this build.');
      setTitle('');
      setMessage('');
      setIncludeEvacuationRoute(false);
    } catch (error) {
      showFeedback(error instanceof Error ? error.message : 'The alert could not be published.', true);
    } finally {
      setPublishing(false);
    }
  };

  const publishAllClear = async () => {
    if (!user || clearing || !hasActiveWarning) return;
    setClearing(true);
    showFeedback('');
    try {
      const push = await clearActiveWarning(user);
      showFeedback(push.configured
        ? `All-clear notice published. Push sent to ${push.sent} device(s); ${push.failed} failed.${push.error ? ` Delivery details: ${push.error}.` : ''}`
        : 'All-clear notice published. Background push delivery is not configured on this build.');
    } catch (error) {
      showFeedback(error instanceof Error ? error.message : 'The all-clear notice could not be published.', true);
    } finally {
      setClearing(false);
    }
  };

  const removeOne = async (item: SafetyBroadcast) => {
    if (!user || removingId) return;
    setRemovingId(item.id);
    try {
      await removeSafetyBroadcast(user, item.id);
      setConfirmRemoveId('');
      showFeedback('Broadcast removed from responder history and public notices if it was the latest.');
    } catch (error) {
      showFeedback(error instanceof Error ? error.message : 'Broadcast could not be removed.', true);
    } finally {
      setRemovingId('');
    }
  };

  const removeAll = async () => {
    if (!user || clearing) return;
    setClearing(true);
    try {
      await clearSafetyBroadcastHistory(user);
      setConfirmClearAll(false);
      showFeedback('Broadcast history and the current public notice have been removed.');
    } catch (error) {
      showFeedback(error instanceof Error ? error.message : 'Broadcast history could not be cleared.', true);
    } finally {
      setClearing(false);
    }
  };

  const historyPanel = <View style={[styles.panel, { backgroundColor: colors.surface, borderColor: colors.border }]}>
    <View style={styles.panelHeader}>
      <View style={{ flex: 1 }}><Text style={[styles.panelTitle, { color: colors.text }]}>Broadcast history</Text><Text style={[styles.panelSubtitle, { color: colors.muted }]}>Private responder record · {broadcasts.length} notices</Text></View>
      {broadcasts.length > 0 && <Pressable accessibilityRole="button" onPress={() => setConfirmClearAll(value => !value)} style={[styles.clearHistoryButton, { borderColor: colors.danger }]}><MaterialCommunityIcons name="delete-sweep-outline" size={17} color={colors.danger} /><Text style={[styles.clearHistoryText, { color: colors.danger }]}>Clear history</Text></Pressable>}
    </View>
    {confirmClearAll && <View style={[styles.confirmBox, { backgroundColor: colors.dangerSurface, borderColor: colors.danger }]}>
      <View style={{ flex: 1 }}><Text style={[styles.confirmTitle, { color: colors.danger }]}>Remove all notices?</Text><Text style={[styles.confirmCopy, { color: colors.text }]}>This deletes in-app responder history and the current public notice. Push alerts already delivered cannot be recalled.</Text></View>
      <Pressable accessibilityRole="button" disabled={clearing} onPress={() => void removeAll()} style={[styles.confirmAction, { backgroundColor: colors.danger }]}><Text style={styles.confirmActionText}>{clearing ? 'Removing…' : 'Remove all'}</Text></Pressable>
      <Pressable accessibilityRole="button" onPress={() => setConfirmClearAll(false)} style={styles.cancelAction}><Text style={[styles.cancelText, { color: colors.text }]}>Cancel</Text></Pressable>
    </View>}
    <View style={styles.historyList}>
      {broadcasts.map(item => {
        const allClear = isAllClearBroadcast(item);
        const color = allClear ? colors.success : warningLevels.find(level => level.level === item.warningLevel)?.color ?? colors.primary;
        const current = item.id === currentBroadcast?.id;
        return <View key={item.id} style={[styles.noticeCard, { borderColor: colors.border }]}>
          <View style={styles.noticeTop}>
            <View style={[styles.noticeBadge, { backgroundColor: `${color}14` }]}><View style={[styles.badgeDot, { backgroundColor: color }]} /><Text style={[styles.badgeText, { color }]}>{allClear ? 'ALL CLEAR' : `${item.warningLevel?.toUpperCase() ?? 'NOTICE'} WARNING`}</Text></View>
            <Text style={[styles.noticeTime, { color: colors.muted }]}>{formatDate(item.createdAt)}</Text>
          </View>
          <Text style={[styles.noticeTitle, { color: colors.text }]}>{item.title}</Text>
          <Text style={[styles.noticeMeta, { color: colors.muted }]}>{item.disasterType || item.category}{item.routeTrigger ? ' · Evacuation map requested' : ''}{current ? ' · Current public notice' : ''}</Text>
          <Text style={[styles.noticeMessage, { color: colors.text }]}>{item.message}</Text>
          {confirmRemoveId === item.id ? <View style={[styles.removeConfirm, { backgroundColor: colors.dangerSurface }]}>
            <Text style={[styles.removeConfirmText, { color: colors.danger }]}>Remove this notice from SENTINEL? Push alerts already delivered cannot be recalled.</Text>
            <Pressable accessibilityRole="button" disabled={removingId === item.id} onPress={() => void removeOne(item)} style={[styles.smallDangerButton, { backgroundColor: colors.danger }]}><Text style={styles.confirmActionText}>{removingId === item.id ? 'Removing…' : 'Confirm remove'}</Text></Pressable>
            <Pressable accessibilityRole="button" onPress={() => setConfirmRemoveId('')} style={styles.cancelAction}><Text style={[styles.cancelText, { color: colors.text }]}>Cancel</Text></Pressable>
          </View> : <Pressable accessibilityRole="button" accessibilityLabel={`Remove broadcast: ${item.title}`} disabled={Boolean(removingId)} onPress={() => setConfirmRemoveId(item.id)} style={styles.removeNotice}>
            <MaterialCommunityIcons name="trash-can-outline" size={16} color={colors.danger} /><Text style={[styles.removeNoticeText, { color: colors.danger }]}>Remove notice</Text>
          </Pressable>}
        </View>;
      })}
      {!broadcasts.length && <View style={styles.emptyHistory}><MaterialCommunityIcons name="bullhorn-outline" size={28} color={colors.muted} /><Text style={[styles.emptyTitle, { color: colors.text }]}>No broadcasts yet</Text><Text style={[styles.emptyCopy, { color: colors.muted }]}>Published alerts will appear here.</Text></View>}
    </View>
  </View>;

  const composePanel = <View style={[styles.panel, { backgroundColor: colors.surface, borderColor: colors.border }]}>
    <View style={styles.panelHeader}><View style={{ flex: 1 }}><Text style={[styles.panelTitle, { color: colors.text }]}>Compose public alert</Text><Text style={[styles.panelSubtitle, { color: colors.muted }]}>One message is published to connected citizens</Text></View><MaterialCommunityIcons name="bullhorn-outline" size={22} color={colors.primary} /></View>
    <View style={[styles.activeAlert, { backgroundColor: hasActiveWarning ? `${warningLevels.find(item => item.level === activeWarning?.warningLevel)?.color ?? colors.danger}12` : colors.successSurface, borderColor: hasActiveWarning ? warningLevels.find(item => item.level === activeWarning?.warningLevel)?.color ?? colors.danger : colors.success }]}>
      <View style={[styles.activeDot, { backgroundColor: hasActiveWarning ? warningLevels.find(item => item.level === activeWarning?.warningLevel)?.color ?? colors.danger : colors.success }]} />
      <View style={{ flex: 1 }}><Text style={[styles.activeTitle, { color: colors.text }]}>{hasActiveWarning ? `${activeWarning?.warningLevel.toUpperCase()} WARNING ACTIVE` : 'NO ACTIVE WARNING'}</Text><Text numberOfLines={2} style={[styles.activeCopy, { color: colors.muted }]}>{currentBroadcast?.title ?? 'No current public alert'}</Text></View>
      <Pressable accessibilityRole="button" disabled={!hasActiveWarning || clearing} onPress={() => void publishAllClear()} style={[styles.allClearButton, { backgroundColor: colors.success, opacity: !hasActiveWarning || clearing ? 0.45 : 1 }]}>{clearing ? <ActivityIndicator color="#fff" /> : <><MaterialCommunityIcons name="check-decagram-outline" size={17} color="#fff" /><Text style={styles.allClearText}>All clear</Text></>}</Pressable>
    </View>

    <Text style={[styles.fieldLabel, { color: colors.text }]}>Warning level</Text>
    <View style={styles.levelGrid}>{warningLevels.map(level => <Pressable key={level.level} accessibilityRole="button" accessibilityState={{ selected: warningLevel === level.level }} onPress={() => chooseLevel(level.level)} style={[styles.levelCard, { backgroundColor: warningLevel === level.level ? `${level.color}12` : colors.background, borderColor: warningLevel === level.level ? level.color : colors.border }]}>
      <View style={[styles.levelIcon, { backgroundColor: `${level.color}18` }]}><MaterialCommunityIcons name={level.level === 'red' ? 'alert-octagon-outline' : level.level === 'orange' ? 'alert-outline' : 'information-outline'} size={18} color={level.color} /></View>
      <Text style={[styles.levelTitle, { color: warningLevel === level.level ? level.color : colors.text }]}>{level.title}</Text><Text style={[styles.levelGuidance, { color: colors.muted }]}>{level.guidance}</Text>
    </Pressable>)}</View>

    <Text style={[styles.fieldLabel, { color: colors.text }]}>Incident type</Text>
    <View style={styles.typeGrid}>{disasterTypes.map(type => <Pressable key={type} accessibilityRole="button" accessibilityState={{ selected: disasterType === type }} onPress={() => chooseDisaster(type)} style={[styles.typeButton, { borderColor: disasterType === type ? colors.primary : colors.border, backgroundColor: disasterType === type ? colors.blueSurface : colors.background }]}><Text style={[styles.typeText, { color: disasterType === type ? colors.primary : colors.text }]}>{type}</Text></Pressable>)}</View>

    <Text style={[styles.fieldLabel, { color: colors.text }]}>Message templates</Text>
    <View style={styles.templateList}>{templates.map(template => <Pressable key={template.category} accessibilityRole="button" onPress={() => { setDisasterType(template.category); setWarningLevel(template.warningLevel); setTitle(template.title); setMessage(template.message); }} style={[styles.templateButton, { borderColor: colors.border, backgroundColor: colors.background }]}><Text style={[styles.templateTitle, { color: colors.primary }]}>{template.category}</Text><Text numberOfLines={2} style={[styles.templateCopy, { color: colors.muted }]}>{template.title}</Text></Pressable>)}</View>

    <Text style={[styles.fieldLabel, { color: colors.text }]}>Alert title</Text>
    <TextInput value={title} onChangeText={setTitle} maxLength={120} placeholder={`${disasterType} - ${selectedLevel.title}`} placeholderTextColor={colors.muted} style={[styles.input, { color: colors.text, backgroundColor: colors.background, borderColor: colors.border }]} />
    <View style={styles.labelRow}><Text style={[styles.fieldLabel, { color: colors.text, marginBottom: 0 }]}>Public instructions</Text><Text style={[styles.charCount, { color: colors.muted }]}>{message.length}/2000</Text></View>
    <TextInput value={message} onChangeText={setMessage} maxLength={2000} multiline textAlignVertical="top" placeholder="Write clear instructions: who is affected, what to do, and where to get help." placeholderTextColor={colors.muted} style={[styles.messageInput, { color: colors.text, backgroundColor: colors.background, borderColor: colors.border }]} />

    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: includeEvacuationRoute }} onPress={() => setIncludeEvacuationRoute(value => !value)} style={[styles.routeToggle, { borderColor: includeEvacuationRoute ? colors.danger : colors.border, backgroundColor: includeEvacuationRoute ? colors.dangerSurface : colors.background }]}>
      <MaterialCommunityIcons name={includeEvacuationRoute ? 'checkbox-marked' : 'checkbox-blank-outline'} size={21} color={includeEvacuationRoute ? colors.danger : colors.muted} />
      <View style={{ flex: 1 }}><Text style={[styles.routeTitle, { color: colors.text }]}>Request evacuation map</Text><Text style={[styles.routeCopy, { color: colors.muted }]}>Open the map for connected citizens with an available location.</Text></View>
    </Pressable>
    <View style={[styles.audience, { backgroundColor: colors.blueSurface }]}><MaterialCommunityIcons name="account-group-outline" size={19} color={colors.primary} /><Text style={[styles.audienceText, { color: colors.text }]}>{citizens.length} registered citizens · connected users and registered devices</Text></View>
    <Pressable accessibilityRole="button" disabled={!user || publishing || !title.trim() || !message.trim()} onPress={() => void publish()} style={[styles.publishButton, { backgroundColor: colors.primary, opacity: !user || publishing || !title.trim() || !message.trim() ? 0.5 : 1 }]}>
      {publishing ? <ActivityIndicator color="#fff" /> : <MaterialCommunityIcons name="send" size={18} color="#fff" />}
      <Text style={styles.publishText}>{publishing ? 'Publishing alert…' : 'Publish public alert'}</Text>
    </Pressable>
    <Pressable
      accessibilityRole="button"
      disabled={!title.trim() || !message.trim()}
      onPress={() => {
        const body = buildResponderBroadcastSmsBody({
          warningLevel,
          disasterType,
          title: title.trim(),
          message: message.trim(),
        });
        const firstPhone = citizens.map(c => c.phone).find(p => p && p.trim()) || '';
        void openSmsComposer(firstPhone, body).catch(err => showFeedback(err instanceof Error ? err.message : 'SMS composer unavailable.', true));
      }}
      style={[styles.publishButton, { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.navy, marginTop: 0, opacity: !title.trim() || !message.trim() ? 0.5 : 1 }]}
    >
      <MaterialCommunityIcons name="message-alert-outline" size={18} color={colors.navy} />
      <Text style={[styles.publishText, { color: colors.navy }]}>Send MDRRMO alert via SMS (Offline)</Text>
    </Pressable>
    {hasActiveWarning ? (
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push({ pathname: '/(responder)/map', params: { showEvacRoutes: '1' } })}
        style={[styles.publishButton, { backgroundColor: colors.secondary, marginTop: 0 }]}
      >
        <MaterialCommunityIcons name="routes" size={18} color={colors.navy} />
        <Text style={[styles.publishText, { color: colors.navy }]}>View responder routes to evacuees</Text>
      </Pressable>
    ) : null}
  </View>;

  const toggleAutoBroadcast = async () => {
    if (togglingAutoBroadcast) return;
    setTogglingAutoBroadcast(true);
    try {
      const next = !autoBroadcastEnabled;
      await setAutoBroadcastEnabled(next);
      showFeedback(next ? 'Automatic ultrasonic water-level broadcasting enabled.' : 'Automatic ultrasonic water-level broadcasting paused.');
    } catch (error) {
      showFeedback(error instanceof Error ? error.message : 'Could not update auto-broadcast setting.', true);
    } finally {
      setTogglingAutoBroadcast(false);
    }
  };

  const iotPanel = <View style={[styles.panel, { backgroundColor: colors.surface, borderColor: colors.border }]}>
    <View style={styles.panelHeader}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.panelTitle, { color: colors.text }]}>Ultrasonic water sensor auto-broadcast</Text>
        <Text style={[styles.panelSubtitle, { color: colors.muted }]}>Automatically publishes alerts when ESP32 confirms rising water for 5 seconds · &gt;100cm Safe · 61–100cm Yellow · 31–60cm Orange · ≤30cm Red</Text>
      </View>
      <Pressable
        accessibilityRole="switch"
        accessibilityState={{ checked: autoBroadcastEnabled }}
        disabled={togglingAutoBroadcast}
        onPress={() => void toggleAutoBroadcast()}
        style={[styles.allClearButton, { backgroundColor: autoBroadcastEnabled ? colors.success : colors.muted, opacity: togglingAutoBroadcast ? 0.6 : 1 }]}
      >
        <MaterialCommunityIcons name={autoBroadcastEnabled ? 'broadcast' : 'broadcast-off'} size={17} color="#fff" />
        <Text style={styles.allClearText}>{autoBroadcastEnabled ? 'Auto ON' : 'Auto OFF'}</Text>
      </Pressable>
    </View>
    <View style={styles.historyList}>
      {iotSensors.map(sensor => {
        const levelColor = sensor.warningLevel === 'none'
          ? colors.success
          : warningLevels.find(item => item.level === sensor.warningLevel)?.color ?? colors.primary;
        return (
          <View key={sensor.sensorId} style={[styles.noticeCard, { borderColor: colors.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.noticeTitle, { color: colors.text, marginTop: 0 }]}>{sensor.location} ({sensor.sensorId})</Text>
              <Text style={[styles.noticeMeta, { color: colors.muted }]}>
                Distance: {sensor.distanceCm.toFixed(1)} cm · {sensor.sustainedConfirmed ? `Confirmed (${(sensor.sustainedMs / 1000).toFixed(1)}s)` : 'Monitoring'} · {formatDate(sensor.updatedAt)}
              </Text>
            </View>
            <View style={[styles.noticeBadge, { backgroundColor: `${levelColor}14` }]}>
              <View style={[styles.badgeDot, { backgroundColor: levelColor }]} />
              <Text style={[styles.badgeText, { color: levelColor }]}>{sensor.warningLevel === 'none' ? 'SAFE' : `${sensor.warningLevel.toUpperCase()} ALERT`}</Text>
            </View>
          </View>
        );
      })}
      {iotError ? <Text style={[styles.emptyCopy, { color: colors.danger }]}>{iotError}</Text> : null}
      {!iotError && !iotSensors.length && <Text style={[styles.emptyCopy, { color: colors.muted }]}>Waiting for ESP32 ultrasonic sensor readings…</Text>}
    </View>
  </View>;

  return <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]} edges={['top']}>
    <ScrollView contentContainerStyle={[styles.page, { padding: spacing.base, paddingBottom: 36, maxWidth: 1500 }]} keyboardShouldPersistTaps="handled">
      <ResponderHeader title="Public safety alerts" subtitle="Publish, clear or remove public notices" />
      {feedback ? <View accessibilityRole="alert" style={[styles.feedback, { backgroundColor: feedbackIsError ? colors.dangerSurface : colors.successSurface }]}><MaterialCommunityIcons name={feedbackIsError ? 'alert-circle-outline' : 'check-circle-outline'} size={18} color={feedbackIsError ? colors.danger : colors.success} /><Text style={[styles.feedbackText, { color: feedbackIsError ? colors.danger : colors.success }]}>{feedback}</Text><Pressable accessibilityRole="button" accessibilityLabel="Dismiss message" onPress={() => showFeedback('')}><MaterialCommunityIcons name="close" size={18} color={colors.muted} /></Pressable></View> : null}
      {iotPanel}
      <View style={[styles.contentGrid, wide && styles.contentGridWide]}>{wide ? <>{historyPanel}{composePanel}</> : <>{composePanel}{historyPanel}</>}</View>
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 }, page: { width: '100%', alignSelf: 'center', gap: 13 }, contentGrid: { flexDirection: 'column', gap: 13 }, contentGridWide: { flexDirection: 'row', alignItems: 'flex-start' },
  panel: { flex: 1, minWidth: 0, borderWidth: 1, borderRadius: 12, overflow: 'hidden' }, panelHeader: { minHeight: 74, paddingHorizontal: 17, paddingVertical: 13, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#D5DEE9' }, panelTitle: { fontSize: 17, fontWeight: '800', letterSpacing: 0.15 }, panelSubtitle: { fontSize: 12, lineHeight: 17, marginTop: 3 },
  activeAlert: { minHeight: 76, borderWidth: 1, borderRadius: 9, margin: 14, padding: 11, flexDirection: 'row', alignItems: 'center', gap: 9 }, activeDot: { width: 9, height: 9, borderRadius: 5 }, activeTitle: { fontSize: 11, fontWeight: '800', letterSpacing: 0.5 }, activeCopy: { fontSize: 11, lineHeight: 15, marginTop: 3 }, allClearButton: { minHeight: 39, borderRadius: 7, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 }, allClearText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  fieldLabel: { fontSize: 13, fontWeight: '700', marginHorizontal: 16, marginTop: 8, marginBottom: 8 }, levelGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, paddingHorizontal: 14 }, levelCard: { minHeight: 119, flex: 1, minWidth: 145, borderWidth: 1, borderRadius: 9, padding: 10, gap: 5 }, levelIcon: { width: 30, height: 30, borderRadius: 7, alignItems: 'center', justifyContent: 'center' }, levelTitle: { fontSize: 12, fontWeight: '800' }, levelGuidance: { fontSize: 11, lineHeight: 15 }, typeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, paddingHorizontal: 14 }, typeButton: { minHeight: 38, borderWidth: 1, borderRadius: 7, paddingHorizontal: 11, justifyContent: 'center' }, typeText: { fontSize: 12, fontWeight: '600' },
  templateList: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, paddingHorizontal: 14 }, templateButton: { flex: 1, minWidth: 130, minHeight: 66, borderWidth: 1, borderRadius: 8, padding: 9, gap: 3 }, templateTitle: { fontSize: 12, fontWeight: '700' }, templateCopy: { fontSize: 11, lineHeight: 15 }, input: { minHeight: 47, borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, marginHorizontal: 14, fontSize: 14 }, labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginHorizontal: 16, marginTop: 12, marginBottom: 8 }, charCount: { fontSize: 11 }, messageInput: { minHeight: 134, maxHeight: 240, borderWidth: 1, borderRadius: 8, padding: 12, marginHorizontal: 14, fontSize: 14, lineHeight: 20 },
  routeToggle: { minHeight: 66, borderWidth: 1, borderRadius: 8, padding: 11, marginHorizontal: 14, marginTop: 12, flexDirection: 'row', alignItems: 'center', gap: 9 }, routeTitle: { fontSize: 12, fontWeight: '700' }, routeCopy: { fontSize: 11, lineHeight: 16, marginTop: 2 }, audience: { minHeight: 46, borderRadius: 8, marginHorizontal: 14, marginTop: 11, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', gap: 9 }, audienceText: { flex: 1, fontSize: 12, lineHeight: 17 }, publishButton: { minHeight: 49, borderRadius: 8, margin: 14, marginTop: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }, publishText: { color: '#fff', fontSize: 13, fontWeight: '800' },
  historyList: { paddingHorizontal: 13, paddingTop: 11, paddingBottom: 13, gap: 9 }, noticeCard: { borderWidth: 1, borderRadius: 9, padding: 12 }, noticeTop: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 6 }, noticeBadge: { minHeight: 25, borderRadius: 5, paddingHorizontal: 7, flexDirection: 'row', alignItems: 'center', gap: 5 }, badgeDot: { width: 7, height: 7, borderRadius: 4 }, badgeText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.45 }, noticeTime: { fontSize: 11 }, noticeTitle: { fontSize: 15, fontWeight: '700', marginTop: 9 }, noticeMeta: { fontSize: 11, marginTop: 3 }, noticeMessage: { fontSize: 13, lineHeight: 19, marginTop: 8 }, removeNotice: { minHeight: 35, alignSelf: 'flex-start', marginTop: 7, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', gap: 5 }, removeNoticeText: { fontSize: 11, fontWeight: '700' },
  clearHistoryButton: { minHeight: 37, borderWidth: 1, borderRadius: 7, paddingHorizontal: 9, flexDirection: 'row', alignItems: 'center', gap: 5 }, clearHistoryText: { fontSize: 11, fontWeight: '700' }, confirmBox: { margin: 13, marginBottom: 0, borderWidth: 1, borderRadius: 9, padding: 12, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }, confirmTitle: { fontSize: 13, fontWeight: '800' }, confirmCopy: { fontSize: 12, lineHeight: 17, marginTop: 3 }, confirmAction: { minHeight: 38, borderRadius: 7, paddingHorizontal: 11, alignItems: 'center', justifyContent: 'center' }, confirmActionText: { color: '#fff', fontSize: 11, fontWeight: '800' }, cancelAction: { minHeight: 38, justifyContent: 'center', paddingHorizontal: 7 }, cancelText: { fontSize: 11, fontWeight: '700' }, removeConfirm: { minHeight: 42, borderRadius: 7, marginTop: 7, paddingHorizontal: 8, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }, removeConfirmText: { flex: 1, minWidth: 120, fontSize: 11, fontWeight: '700' }, smallDangerButton: { minHeight: 34, borderRadius: 6, paddingHorizontal: 9, justifyContent: 'center' }, emptyHistory: { minHeight: 180, alignItems: 'center', justifyContent: 'center', padding: 22, gap: 5 }, emptyTitle: { fontSize: 15, fontWeight: '700', marginTop: 3 }, emptyCopy: { fontSize: 12 }, feedback: { minHeight: 45, borderRadius: 8, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 9 }, feedbackText: { flex: 1, fontSize: 12, lineHeight: 17 },
});
