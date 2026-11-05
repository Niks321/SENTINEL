import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ResponderHeader } from './ResponderHeader';
import { useResponderData } from '../hooks/useResponderData';
import { updateCitizenSafetyByResponder, type SafetyStatus } from '../lib/citizenSafetyService';
import { clearActiveWarning, messageAgency, sendCommunicationMessage, sendEvacuationRouteTrigger, sendSafetyBroadcast, subscribeActiveWarning, subscribeConversation, subscribeSafetyBroadcasts, type ActiveWarning, type ChatMessage, type CommunicationAgency, type SafetyBroadcast, type WarningLevel } from '../lib/responderService';
import { useAuth } from '../providers/AuthProvider';
import { useTheme } from '../theme';

const warningLevels: { level: WarningLevel; label: string; color: string; category: string; title: string; message: string }[] = [
  { level: 'yellow', label: 'Yellow - Prepare', color: '#D6A500', category: 'Yellow warning', title: 'Yellow warning - Stay prepared', message: 'Rain conditions are being monitored. Prepare your emergency supplies, keep phones charged, and follow updates from local responders.' },
  { level: 'orange', label: 'Orange - Prepare to evacuate', color: '#EF7D22', category: 'Orange warning', title: 'Orange warning - Prepare to evacuate', message: 'Prepare to evacuate. Pack essential medicines and documents, monitor official updates, and follow instructions from local responders.' },
  { level: 'red', label: 'Red - Evacuate', color: '#D32F2F', category: 'Red warning', title: 'Red warning - Evacuate now', message: 'Evacuate now using the designated safe route and go to a marked evacuation center. Avoid floodwater and damaged roads. Follow responder instructions.' },
];
const templates = [
  { category: 'Weather', warningLevel: 'yellow' as const, title: 'Heavy rain expected', message: 'Heavy rain is expected in your area. Avoid flooded roads, keep children close, and follow local government updates.' },
  { category: 'Flood', warningLevel: 'orange' as const, title: 'Flood safety advisory', message: 'Flooding may affect low-lying areas. Move to higher ground if water rises and do not walk or drive through floodwater.' },
  { category: 'Evacuation', warningLevel: 'orange' as const, title: 'Evacuation advisory', message: 'Please prepare to evacuate as directed by local responders. Bring essential medicines, identification, water, and supplies for children or dependents.' },
  { category: 'Earthquake', warningLevel: 'red' as const, title: 'Earthquake safety update', message: 'An earthquake has been reported. Stay away from damaged buildings and follow official safety instructions.' },
];

const warningColor = (level?: WarningLevel) => warningLevels.find(item => item.level === level)?.color ?? '#718096';
const safetyStatusOptions: { value: SafetyStatus; label: string }[] = [
  { value: 'safe', label: 'Safe' }, { value: 'needs_help', label: 'Need help' }, { value: 'evacuated', label: 'Evacuated' }, { value: 'staying_home', label: 'At home' },
];
const disasterTypes = ['Storm / typhoon', 'Flash flood - river', 'Flash flood - coastal / sea', 'Landslide', 'Earthquake', 'Fire', 'Other'];

function dedupeBroadcasts(items: SafetyBroadcast[]) {
  const seen = new Map<string, number>();
  return items.filter(item => {
    const key = `${item.warningLevel ?? 'yellow'}|${item.category}|${item.title.trim().toLowerCase()}|${item.message.trim().toLowerCase()}`;
    const previousTime = seen.get(key);
    if (previousTime != null && Math.abs(previousTime - item.createdAt) <= 120_000) return false;
    seen.set(key, item.createdAt);
    return true;
  });
}

function formatTime(value?: number) {
  if (!value) return '';
  return new Intl.DateTimeFormat('en-PH', { hour: 'numeric', minute: '2-digit' }).format(value);
}

export default function ResponderCommunicationScreen({ mode }: { mode: 'direct' | 'broadcast' | 'routes' }) {
  const { colors, spacing } = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= 1240;
  const { user } = useAuth();
  const { citizens, statuses, signals, locations, features, error: responseDataError } = useResponderData();
  const responderAgency: CommunicationAgency = 'MDRRMO';
  const [inboxScope, setInboxScope] = useState<'inbox' | 'people'>('inbox');
  const [selected, setSelected] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [conversationLoadingFor, setConversationLoadingFor] = useState('');
  const [previews, setPreviews] = useState<Record<string, ChatMessage | undefined>>({});
  const [readReplies, setReadReplies] = useState<Set<string>>(() => new Set());
  const [inboxError, setInboxError] = useState('');
  const [updatingCitizenStatus, setUpdatingCitizenStatus] = useState(false);
  const [broadcasts, setBroadcasts] = useState<SafetyBroadcast[]>([]);
  const [query, setQuery] = useState('');
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('');
  const [warningLevel, setWarningLevel] = useState<WarningLevel>('yellow');
  const [disasterType, setDisasterType] = useState(disasterTypes[0]);
  const [activeWarning, setActiveWarning] = useState<ActiveWarning | null>(null);
  const [broadcastMessage, setBroadcastMessage] = useState('');
  const [confirmRouteTrigger, setConfirmRouteTrigger] = useState(false);
  const [routeTriggerMessage, setRouteTriggerMessage] = useState('');

  const searchedCitizens = useMemo(() => citizens.filter(citizen => `${citizen.fullName} ${citizen.email} ${citizen.barangay}`.toLowerCase().includes(query.trim().toLowerCase())), [citizens, query]);
  const visibleCitizens = useMemo(() => inboxScope === 'people' ? searchedCitizens : searchedCitizens.filter(item => item.uid === selected || Boolean(previews[item.uid]) || signals.some(signal => signal.userId === item.uid && signal.status !== 'resolved')), [inboxScope, searchedCitizens, previews, signals, selected]);
  const citizen = citizens.find(item => item.uid === selected);
  const conversationLoading = mode === 'direct' && Boolean(selected) && conversationLoadingFor === selected;
  const activeDistress = signals.find(signal => signal.userId === selected && signal.status !== 'resolved');
  const visibleBroadcasts = useMemo(() => dedupeBroadcasts(broadcasts), [broadcasts]);
  const channelMessages = useMemo(() => messages.filter(message => messageAgency(message) === responderAgency), [messages, responderAgency]);
  const assessableMessage = [...channelMessages].reverse().find(message => message.senderRole === 'citizen');

  useEffect(() => {
    if (mode !== 'broadcast') return;
    try { return subscribeSafetyBroadcasts(setBroadcasts, error => Alert.alert('Broadcast history unavailable', error.message)); }
    catch (error) { Alert.alert('Broadcast history unavailable', String(error)); }
  }, [mode]);

  useEffect(() => {
    try { return subscribeActiveWarning(setActiveWarning, error => setInboxError(error.message)); }
    catch (error) { console.warn('Could not subscribe to active warnings.', error); return undefined; }
  }, []);

  useEffect(() => {
    if (!selected || mode !== 'direct') return;
    let active = true;
    const stop = subscribeConversation(selected, items => {
      if (!active) return;
      setMessages(items);
      setConversationLoadingFor(current => current === selected ? '' : current);
      setInboxError('');
    }, error => {
      if (!active) return;
      setConversationLoadingFor(current => current === selected ? '' : current);
      setInboxError(`Conversation unavailable: ${error.message}`);
    });
    return () => { active = false; stop(); };
  }, [selected, mode]);

  useEffect(() => {
    if (mode !== 'direct') return;
    let active = true;
    const stops = citizens.filter(item => item.uid !== selected).map(item => subscribeConversation(
      item.uid,
      thread => { if (active) setPreviews(current => ({ ...current, [item.uid]: thread[thread.length - 1] })); },
      error => { if (active) setInboxError((error as { code?: string }).code === 'permission-denied' ? 'Inbox read denied. Confirm this session is signed in as the authorized MDRRMO account (admin@example.com) and that its Firestore access is current.' : `Inbox unavailable: ${error.message}`); },
    ));
    return () => { active = false; stops.forEach(stop => stop()); };
  }, [citizens, mode, selected]);

  const sendDirect = async () => {
    const message = text.trim();
    if (!message || !selected || !user || sending) return;
    setSending(true);
    try { await sendCommunicationMessage(user, selected, message, 'responder', { name: 'MDRRMO Response Team', agency: 'MDRRMO' }); setText(''); setInboxError(''); }
    catch (error) { const code = (error as { code?: string })?.code; setInboxError(code === 'permission-denied' ? 'Message write denied. Confirm this session is signed in as the authorized MDRRMO account (admin@example.com) and that its Firestore access is current.' : `Message not sent: ${error instanceof Error ? error.message : 'Check the connection and responder access.'}`); }
    finally { setSending(false); }
  };

  const updateCitizenStatus = async (status: SafetyStatus) => {
    if (!selected || !user || updatingCitizenStatus) return;
    setUpdatingCitizenStatus(true);
    try { await updateCitizenSafetyByResponder(selected, status, user.uid); }
    catch (error) { Alert.alert('Status not updated', error instanceof Error ? error.message : 'Check responder access and database connection.'); }
    finally { setUpdatingCitizenStatus(false); }
  };

  const publish = async () => {
    if (!user || !title.trim() || !broadcastMessage.trim() || sending) return;
    setSending(true);
    try {
      await sendSafetyBroadcast(user, { title: title.trim(), message: broadcastMessage.trim(), category: disasterType, disasterType, warningLevel });
      Alert.alert('Alert published', `Your notice was sent to ${citizens.length} registered citizens.`);
      setTitle(''); setBroadcastMessage(''); setCategory(''); setWarningLevel('yellow');
    } catch (error) { Alert.alert('Alert not sent', error instanceof Error ? error.message : 'Check database access and internet.'); }
    finally { setSending(false); }
  };

  const clearWarning = async () => {
    if (!user || sending) return;
    setSending(true);
    try { await clearActiveWarning(user); }
    catch (error) { Alert.alert('Warning not cleared', error instanceof Error ? error.message : 'Check database access and internet.'); }
    finally { setSending(false); }
  };

  const triggerRoutesForAll = async () => {
    if (!user || sending) return;
    setSending(true); setRouteTriggerMessage('');
    try {
      await sendEvacuationRouteTrigger(user);
      setRouteTriggerMessage(`Route request sent to all ${citizens.length} registered citizens. Their app will calculate a road route from their own location to the nearest marked evacuation center.`);
      setConfirmRouteTrigger(false);
    } catch (error) {
      setRouteTriggerMessage(error instanceof Error ? error.message : 'Could not trigger evacuation routes.');
    } finally { setSending(false); }
  };

  const thread = <View style={[styles.chatPane, { backgroundColor: colors.surface, borderColor: colors.border }]}>
    {citizen ? <View style={[styles.chatHeader, { borderBottomColor: colors.border }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back to inbox" onPress={() => { setSelected(''); setText(''); setMessages([]); setConversationLoadingFor(''); setInboxError(''); }} style={[styles.backButton, wide && styles.backButtonHidden]}><MaterialCommunityIcons name="arrow-left" size={20} color={colors.primary} /></Pressable>
      <View style={[styles.avatar, { backgroundColor: colors.blueSurface }]}><Text style={{ color: colors.primary, fontWeight: '800' }}>{(citizen.fullName || 'C').slice(0, 1).toUpperCase()}</Text></View>
      <View style={{ flex: 1 }}><Text style={[styles.name, { color: colors.text }]}>{citizen.fullName || 'Citizen'}</Text><Text style={{ color: colors.muted, fontSize: 11, marginTop: 2 }}>{[citizen.barangay, citizen.email].filter(Boolean).join(' · ')}</Text></View>
      <View style={[styles.statusPill, { backgroundColor: statuses[selected]?.status === 'needs_help' ? colors.dangerSurface : colors.successSurface }]}><Text style={{ color: statuses[selected]?.status === 'needs_help' ? colors.danger : colors.success, fontSize: 10, fontWeight: '700' }}>{(statuses[selected]?.status || 'no status').replace('_', ' ')}</Text></View>
    </View> : <View style={[styles.chatHeader, { borderBottomColor: colors.border }]}><View style={[styles.avatar, { backgroundColor: colors.blueSurface }]}><MaterialCommunityIcons name="message-text-outline" size={19} color={colors.primary} /></View><View style={{ flex: 1 }}><Text style={[styles.name, { color: colors.text }]}>Choose a conversation</Text><Text style={{ color: colors.muted, fontSize: 11, marginTop: 2 }}>Reply directly to a registered citizen</Text></View></View>}
    {citizen && <View style={[styles.citizenContext, { borderBottomColor: colors.border, backgroundColor: colors.surfaceAlt }]}>
      <View style={styles.contextHeading}><Text style={[styles.contextTitle, { color: colors.text }]}>Citizen status</Text><Text style={{ color: statuses[selected]?.updatedByRole === 'responder' ? colors.primary : colors.muted, fontSize: 9 }}>{statuses[selected]?.updatedByRole === 'responder' ? 'Updated by response team' : statuses[selected]?.updatedAt ? 'Shared by citizen' : 'No status shared'}</Text></View>
      <View style={styles.statusChoices}>{safetyStatusOptions.map(option => <Pressable key={option.value} accessibilityRole="button" accessibilityState={{ selected: statuses[selected]?.status === option.value, disabled: updatingCitizenStatus }} disabled={updatingCitizenStatus} onPress={() => void updateCitizenStatus(option.value)} style={[styles.statusChoice, { backgroundColor: statuses[selected]?.status === option.value ? colors.primary : colors.surface, borderColor: statuses[selected]?.status === option.value ? colors.primary : colors.border, opacity: updatingCitizenStatus ? .65 : 1 }]}><Text numberOfLines={1} style={{ color: statuses[selected]?.status === option.value ? '#fff' : colors.text, fontSize: 9, fontWeight: '700' }}>{option.label}</Text></Pressable>)}</View>
      {(activeDistress || assessableMessage) && <Pressable accessibilityRole="button" onPress={() => activeDistress
        ? router.push({ pathname: '/(responder)/assessment', params: { source: 'distress', incident_id: activeDistress.signalId } })
        : assessableMessage && router.push({ pathname: '/(responder)/assessment', params: { source: 'conversation', incident_id: assessableMessage.id, citizen_uid: selected } })} style={{ minHeight: 34, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 7, paddingHorizontal: 10, borderRadius: 8, backgroundColor: colors.blueSurface }}><MaterialCommunityIcons name="clipboard-pulse-outline" size={15} color={colors.primary} /><Text style={{ color: colors.primary, fontSize: 10, fontWeight: '800' }}>{activeDistress ? 'Assess active distress signal' : 'Assess latest citizen message'}</Text></Pressable>}
      {activeDistress ? <View style={[styles.requestSummary, { backgroundColor: colors.dangerSurface }]}><MaterialCommunityIcons name="alarm-light-outline" size={16} color={colors.danger} /><View style={{ flex: 1 }}><Text style={{ color: colors.danger, fontSize: 10, fontWeight: '800' }}>Open request - {activeDistress.needType || 'General emergency'}</Text>{activeDistress.details ? <Text style={{ color: colors.text, fontSize: 10, lineHeight: 14, marginTop: 2 }}>{activeDistress.details}</Text> : null}<Text style={{ color: colors.muted, fontSize: 9, marginTop: 2 }}>Case status: {activeDistress.status.replace('_', ' ')}</Text></View></View> : <Text numberOfLines={2} style={{ color: colors.muted, fontSize: 9, marginTop: 5 }}>Assistance needs on profile: {citizen.supportNeeds?.filter(need => need.toLowerCase() !== 'no additional assistance needs').join(', ') || 'None listed'}</Text>}
    </View>}
    {citizen && !wide && <View style={[styles.agencySelector, { borderBottomColor: colors.border }]}><Text style={{ color: colors.primary, fontSize: 10, fontWeight: '800' }}>MDRRMO RESPONSE TEAM</Text></View>}
    {citizen && inboxError ? <Text accessibilityRole="alert" style={{ color: colors.danger, fontSize: 11, paddingHorizontal: 12, paddingTop: 7 }}>{inboxError}</Text> : null}
    {citizen ? <ScrollView style={styles.messageList} contentContainerStyle={styles.messageContent} keyboardShouldPersistTaps="handled">
      {conversationLoading ? <View style={styles.emptyChat}><ActivityIndicator color={colors.primary} /><Text style={{ color: colors.muted, fontSize: 12, marginTop: 8 }}>Loading conversation…</Text></View> : channelMessages.map(message => <View key={message.id} style={[styles.messageLine, { justifyContent: message.senderRole === 'responder' ? 'flex-end' : 'flex-start' }]}>
        <View style={[styles.bubble, { backgroundColor: message.senderRole === 'responder' ? colors.primary : colors.surfaceAlt, borderColor: message.senderRole === 'responder' ? colors.primary : colors.border }]}>
          <Text style={{ color: message.senderRole === 'responder' ? '#FFFFFF' : colors.text, fontSize: 13, lineHeight: 19 }}>{message.text}</Text>
          <Text style={[styles.messageMeta, { color: message.senderRole === 'responder' ? '#DCE6F3' : colors.muted }]}>{message.senderRole === 'responder' ? [message.senderAgency || responderAgency, message.senderName].filter(Boolean).join(' · ') : 'Citizen'}{message.createdAt ? ` · ${formatTime(message.createdAt)}` : ''}{message.pending ? ' · Sending…' : ''}</Text>
        </View>
      </View>)}
      {!conversationLoading && !channelMessages.length && <View style={styles.emptyChat}><MaterialCommunityIcons name="chat-outline" size={26} color={colors.muted} /><Text style={{ color: colors.text, fontWeight: '700', marginTop: 8 }}>{messages.length ? `No ${responderAgency} messages in this thread` : 'Start the conversation'}</Text><Text style={{ color: colors.muted, fontSize: 12, textAlign: 'center', marginTop: 4 }}>This channel shows messages addressed to {responderAgency}.</Text></View>}
    </ScrollView> : <View style={styles.emptyChat}><MaterialCommunityIcons name="message-text-outline" size={32} color={colors.muted} /><Text style={{ color: colors.text, fontWeight: '700', marginTop: 10 }}>Your inbox is ready</Text><Text style={{ color: colors.muted, fontSize: 12, textAlign: 'center', marginTop: 5 }}>Select a citizen on the left to view messages and reply.</Text></View>}
    {citizen && <View style={[styles.composer, { borderColor: colors.border, backgroundColor: colors.background }]}><TextInput value={text} onChangeText={setText} multiline maxLength={2000} placeholder="Write a message…" placeholderTextColor={colors.muted} style={[styles.composerInput, { color: colors.text }]} /><Pressable accessibilityRole="button" accessibilityLabel="Send message" disabled={sending || !text.trim()} onPress={() => void sendDirect()} style={[styles.sendButton, { backgroundColor: colors.primary, opacity: sending || !text.trim() ? .5 : 1 }]}><MaterialCommunityIcons name="send" size={18} color="#fff" /></Pressable></View>}
  </View>;

  return <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}><View style={{ flex: 1, padding: spacing.base, minHeight: 0 }}>
    <ResponderHeader title={mode === 'direct' ? 'Inbox' : mode === 'broadcast' ? 'Broadcasts' : 'Evacuation route trigger'} subtitle={mode === 'direct' ? 'Private conversations with registered citizens' : mode === 'broadcast' ? 'Compose and review public safety notices' : 'Send a route request to citizens as a separate action'} />


    {mode === 'direct' ? <>
      {responseDataError ? <Text accessibilityRole="alert" style={{ color: colors.danger, fontSize: 11, lineHeight: 16, marginBottom: 8 }}>Response data could not be loaded: {responseDataError}</Text> : null}
      <View style={[styles.directLayout, wide && styles.wideLayout]}>
      {(wide || !selected) && <View style={[styles.inbox, wide && styles.wideInbox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={styles.inboxTitle}><View style={{ flex: 1 }}><Text style={[styles.sectionTitle, { color: colors.text }]}>Inbox · {responderAgency}</Text><Text style={{ color: colors.muted, fontSize: 11, marginTop: 2 }}>Open a citizen’s conversation</Text></View><Text style={{ color: colors.muted, fontSize: 11 }}>{visibleCitizens.length}</Text></View>
        <View style={[styles.searchBox, { backgroundColor: colors.background, borderColor: colors.border }]}><MaterialCommunityIcons name="magnify" size={18} color={colors.muted} /><TextInput value={query} onChangeText={setQuery} placeholder="Search citizens" placeholderTextColor={colors.muted} style={[styles.searchInput, { color: colors.text }]} /></View>
        <View style={[styles.scopeRow, { borderBottomColor: colors.border }]}>{([{ id: 'inbox', title: 'Inbox' }, { id: 'people', title: 'All citizens' }] as const).map(item => <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: inboxScope === item.id }} onPress={() => setInboxScope(item.id)} style={[styles.scopeButton, { backgroundColor: inboxScope === item.id ? colors.blueSurface : 'transparent' }]}><Text style={{ color: inboxScope === item.id ? colors.primary : colors.muted, fontSize: 11, fontWeight: '800' }}>{item.title}</Text></Pressable>)}</View>
        <View style={[styles.agencySelector, { borderBottomColor: colors.border }]}><Text style={{ color: colors.primary, fontSize: 10, fontWeight: '800' }}>MDRRMO RESPONSE INBOX</Text></View>
        {inboxError ? <Text accessibilityRole="alert" style={{ color: colors.danger, fontSize: 10, paddingHorizontal: 12 }}>{inboxError}</Text> : null}
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 8 }}>
          {visibleCitizens.map(item => { const status = statuses[item.uid]?.status || 'no status'; const active = item.uid === selected; const latestMessage = active ? [...channelMessages].reverse()[0] ?? previews[item.uid] : previews[item.uid]; const threadAgency = 'MDRRMO' as const; const threadKey = `${item.uid}:${threadAgency}`; const unread = latestMessage?.senderRole === 'citizen' && !readReplies.has(threadKey); const request = signals.find(signal => signal.userId === item.uid && signal.status !== 'resolved'); const needs = item.supportNeeds?.filter(need => need.toLowerCase() !== 'no additional assistance needs') ?? []; return <Pressable key={item.uid} accessibilityRole="button" accessibilityState={{ selected: active }} onPress={() => { setText(''); if (!active) { setMessages([]); setInboxError(''); setConversationLoadingFor(item.uid); setSelected(item.uid); } setReadReplies(current => new Set(current).add(threadKey)); }} style={[styles.inboxRow, { borderBottomColor: colors.border, backgroundColor: active ? colors.blueSurface : 'transparent' }]}>
            <View style={[styles.avatar, { backgroundColor: active ? colors.primary : colors.surfaceAlt }]}><Text style={{ color: active ? '#fff' : colors.primary, fontWeight: '800' }}>{(item.fullName || 'C').slice(0, 1).toUpperCase()}</Text></View>
            <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} style={[styles.name, { color: colors.text }]}>{item.fullName || 'Citizen'}</Text><Text numberOfLines={1} style={{ color: colors.muted, fontSize: 10, marginTop: 2 }}>{item.barangay || item.email || 'Registered citizen'} · {latestMessage ? threadAgency : responderAgency}</Text><Text numberOfLines={1} style={[styles.preview, { color: unread ? colors.text : colors.muted }]}>{request ? `${request.needType || 'Emergency help'} - ${request.status.replace('_', ' ')}` : latestMessage ? `${latestMessage.senderRole === 'responder' ? 'You: ' : ''}${latestMessage.text}` : needs.length ? `Assistance: ${needs.join(', ')}` : 'No messages yet · tap to start'}</Text></View>
            {unread && <View style={[styles.newReply, { backgroundColor: colors.primary }]}><Text style={styles.newReplyText}>NEW</Text></View>}
            <View style={[styles.statusDot, { backgroundColor: status === 'needs_help' || request ? colors.danger : status === 'safe' || status === 'evacuated' ? colors.success : colors.muted }]} />
          </Pressable>; })}
          {!visibleCitizens.length && <Text style={{ padding: 18, color: colors.muted, fontSize: 12 }}>{inboxScope === 'inbox' ? `No ${responderAgency} conversations or open requests. Choose All citizens to start a conversation.` : citizens.length ? 'No citizen matches your search.' : 'No registered citizens yet.'}</Text>}
        </ScrollView>
      </View>}
      {(wide || selected) && thread}
      </View>
    </> : mode === 'broadcast' ? <View style={[styles.broadcastLayout, wide && styles.wideLayout]}>
      <View style={[styles.broadcastHistory, wide && styles.wideHistory, !wide && styles.mobileHistory, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={styles.inboxTitle}><View style={{ flex: 1 }}><Text style={[styles.sectionTitle, { color: colors.text }]}>Community notices</Text><Text style={{ color: colors.muted, fontSize: 11, marginTop: 2 }}>{visibleBroadcasts.length} recent notices{visibleBroadcasts.length !== broadcasts.length ? ` - ${broadcasts.length - visibleBroadcasts.length} near-duplicates hidden` : ''}</Text></View><Text style={{ color: colors.muted, fontSize: 11 }}>{broadcasts.length} sent</Text></View>
        <ScrollView contentContainerStyle={{ gap: 9, paddingBottom: 12 }}>
          {visibleBroadcasts.map(item => <View key={item.id} style={[styles.noticeCard, { borderColor: `${warningColor(item.warningLevel)}88`, backgroundColor: colors.background }]}><View style={styles.noticeMeta}><View style={[styles.levelBadge, { backgroundColor: `${warningColor(item.warningLevel)}22` }]}><View style={[styles.levelDot, { backgroundColor: warningColor(item.warningLevel) }]} /><Text style={[styles.noticeCategory, { color: warningColor(item.warningLevel) }]}>{(item.warningLevel || 'yellow').toUpperCase()} WARNING</Text></View><Text style={{ color: colors.muted, fontSize: 10 }}>{formatTime(item.createdAt)}</Text></View><Text style={[styles.noticeTitle, { color: colors.text }]}>{item.title}</Text><Text style={[styles.noticeMetaText, { color: colors.muted }]}>{item.category || 'Safety'}</Text><Text style={{ color: colors.text, fontSize: 12, lineHeight: 17, marginTop: 5 }}>{item.message}</Text><Text style={{ color: colors.muted, fontSize: 10, marginTop: 7 }}>Sent to all citizens</Text></View>)}
          {!broadcasts.length && <View style={styles.emptyChat}><MaterialCommunityIcons name="bullhorn-outline" size={28} color={colors.muted} /><Text style={{ color: colors.muted, fontSize: 12, textAlign: 'center', marginTop: 8 }}>No community notices have been sent yet.</Text></View>}
        </ScrollView>
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" style={[styles.composePane, { backgroundColor: colors.surface, borderColor: colors.border }]} contentContainerStyle={styles.composeContent}>
        <View style={styles.inboxTitle}><View><Text style={[styles.sectionTitle, { color: colors.text }]}>New broadcast</Text><Text style={{ color: colors.muted, fontSize: 11, marginTop: 2 }}>One message delivered to every citizen</Text></View></View>
        <Text style={[styles.label, { color: colors.text }]}>1. Select warning level</Text>
        <Text style={{ color: colors.muted, fontSize: 10, lineHeight: 15, marginBottom: 7 }}>Select one level, review the message, then send it. This is manual simulation for future sensor integration.</Text>
        <View style={styles.levelOptions}>{warningLevels.map(item => <Pressable key={item.level} accessibilityRole="button" accessibilityState={{ selected: warningLevel === item.level }} onPress={() => { setWarningLevel(item.level); setCategory(item.category); setTitle(item.title); setBroadcastMessage(item.message); }} style={[styles.levelOption, { backgroundColor: warningLevel === item.level ? `${item.color}20` : colors.background, borderColor: warningLevel === item.level ? item.color : colors.border }]}><View style={[styles.levelDot, { backgroundColor: item.color }]} /><Text style={{ color: warningLevel === item.level ? item.color : colors.text, flex: 1, fontSize: 10, fontWeight: '800' }}>{item.label}</Text></Pressable>)}</View>
        <Text style={[styles.label, { color: colors.text }]}>2. What kind of disaster?</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.templates, { marginBottom: 10 }]}>{disasterTypes.map(item => <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected: disasterType === item }} onPress={() => { setDisasterType(item); setCategory(item); setTitle(`${item} - ${warningLevel.toUpperCase()} warning`); }} style={[styles.template, { borderColor: disasterType === item ? colors.primary : colors.border, backgroundColor: disasterType === item ? colors.blueSurface : colors.surface }]}><Text style={{ color: disasterType === item ? colors.primary : colors.text, fontSize: 10, fontWeight: '700' }}>{item}</Text></Pressable>)}</ScrollView>
        <View style={[styles.activeWarningBanner, { backgroundColor: activeWarning?.warningLevel && activeWarning.warningLevel !== 'none' ? `${warningColor(activeWarning.warningLevel)}18` : colors.surfaceAlt, borderColor: activeWarning?.warningLevel && activeWarning.warningLevel !== 'none' ? warningColor(activeWarning.warningLevel) : colors.border }]}><View style={[styles.levelDot, { backgroundColor: activeWarning?.warningLevel && activeWarning.warningLevel !== 'none' ? warningColor(activeWarning.warningLevel) : '#2E9B63' }]} /><Text style={{ flex: 1, color: colors.text, fontSize: 10, fontWeight: '700' }}>{activeWarning?.warningLevel && activeWarning.warningLevel !== 'none' ? `Active on all danger zones: ${activeWarning.warningLevel.toUpperCase()} · ${activeWarning.disasterType}` : 'No active alert · danger zones are green'}</Text>{activeWarning?.warningLevel && activeWarning.warningLevel !== 'none' && <Pressable accessibilityRole="button" disabled={sending} onPress={() => void clearWarning()}><Text style={{ color: colors.danger, fontSize: 10, fontWeight: '800' }}>Clear</Text></Pressable>}</View>
        <Text style={[styles.label, { color: colors.text }]}>Quick templates</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.templates}>{templates.map(item => <Pressable key={item.category} onPress={() => { setCategory(item.category); setWarningLevel(item.warningLevel); setTitle(item.title); setBroadcastMessage(item.message); }} style={[styles.template, { borderColor: category === item.category ? colors.primary : colors.border, backgroundColor: category === item.category ? colors.blueSurface : colors.surface }]}><Text style={{ color: category === item.category ? colors.primary : colors.text, fontSize: 11, fontWeight: '700' }}>{item.category}</Text></Pressable>)}</ScrollView>
        <Text style={[styles.label, { color: colors.text, marginTop: 10 }]}>Title</Text><TextInput value={title} onChangeText={setTitle} maxLength={120} placeholder="Short, clear alert title" placeholderTextColor={colors.muted} style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.background }]} />
        <Text style={[styles.label, { color: colors.text, marginTop: 12 }]}>Message</Text><TextInput value={broadcastMessage} onChangeText={setBroadcastMessage} multiline textAlignVertical="top" maxLength={2000} placeholder="Write the message citizens will receive" placeholderTextColor={colors.muted} style={[styles.broadcastInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.background }]} />
        <View style={[styles.recipientBar, { backgroundColor: colors.blueSurface }]}><MaterialCommunityIcons name="account-group-outline" size={18} color={colors.primary} /><Text style={{ color: colors.text, flex: 1, fontSize: 11, fontWeight: '600' }}>All registered citizens · {citizens.length} recipients</Text></View>
        <Text style={{ color: colors.muted, fontSize: 10, lineHeight: 15, marginTop: 8 }}>This posts an in-app notice. Push notifications appear when the citizen app is connected; background delivery needs a configured notification sender.</Text>
        <Pressable disabled={sending || !title.trim() || !broadcastMessage.trim()} onPress={() => void publish()} style={[styles.publish, { backgroundColor: colors.primary, opacity: sending || !title.trim() || !broadcastMessage.trim() ? .55 : 1 }]}><MaterialCommunityIcons name="send" size={17} color="#fff" /><Text style={{ color: '#fff', fontWeight: '700', fontSize: 13 }}>{sending ? 'Sending…' : `Send to all ${citizens.length} citizens`}</Text></Pressable>
      </ScrollView>
    </View> : <ScrollView style={[styles.routeCommandPane, { backgroundColor: colors.surface, borderColor: colors.border }]} contentContainerStyle={styles.routeCommandContent} keyboardShouldPersistTaps="handled">
      <View style={[styles.routeHero, { backgroundColor: '#7A202A' }]}><View style={styles.routeHeroIcon}><MaterialCommunityIcons name="map-marker-path" size={25} color="#FFFFFF" /></View><View style={{ flex: 1 }}><Text style={styles.routeHeroEyebrow}>SEPARATE SYSTEM ACTION</Text><Text style={styles.routeHeroTitle}>Send evacuation routes</Text><Text style={styles.routeHeroCopy}>Request a route for every citizen, independently of the current warning color or disaster selection.</Text></View></View>
      <View style={styles.routeFacts}><View style={[styles.routeFact, { backgroundColor: colors.background, borderColor: colors.border }]}><MaterialCommunityIcons name="account-group-outline" size={19} color={colors.primary} /><Text style={[styles.routeFactValue, { color: colors.text }]}>{citizens.length}</Text><Text style={[styles.routeFactLabel, { color: colors.muted }]}>citizens notified</Text></View><View style={[styles.routeFact, { backgroundColor: colors.background, borderColor: colors.border }]}><MaterialCommunityIcons name="map-marker-radius-outline" size={19} color={colors.success} /><Text style={[styles.routeFactValue, { color: colors.text }]}>{Object.keys(locations).length}</Text><Text style={[styles.routeFactLabel, { color: colors.muted }]}>sharing location</Text></View><View style={[styles.routeFact, { backgroundColor: colors.background, borderColor: colors.border }]}><MaterialCommunityIcons name="home-group" size={19} color="#B7791F" /><Text style={[styles.routeFactValue, { color: colors.text }]}>{features.filter(feature => feature.type === 'evacuation').length}</Text><Text style={[styles.routeFactLabel, { color: colors.muted }]}>marked centers</Text></View></View>
      <View style={[styles.routeExplain, { backgroundColor: colors.blueSurface }]}><MaterialCommunityIcons name="information-outline" size={19} color={colors.primary} /><Text style={[styles.routeExplainText, { color: colors.text }]}>Each citizen’s phone calculates its own road route from current GPS to the nearest marked evacuation center. Red danger zones are avoided. This command does not change warning levels or zone colors. People need location permission and a marked center for a route to be found.</Text></View>
      {confirmRouteTrigger ? <View style={[styles.routeConfirm, { backgroundColor: '#FFF0EF', borderColor: '#E8A4A4' }]}><View style={{ flex: 1 }}><Text style={{ color: '#761F28', fontSize: 13, fontWeight: '900' }}>Confirm route request?</Text><Text style={{ color: '#713B3D', fontSize: 11, lineHeight: 16, marginTop: 3 }}>This sends a notification to all citizens and opens the route calculation when they open the map.</Text></View><Pressable accessibilityRole="button" disabled={sending} onPress={() => void triggerRoutesForAll()} style={[styles.routeConfirmButton, { opacity: sending ? .6 : 1 }]}>{sending ? <MaterialCommunityIcons name="loading" size={18} color="#fff" /> : <Text style={{ color: '#fff', fontSize: 11, fontWeight: '900' }}>Confirm send</Text>}</Pressable></View> : <Pressable accessibilityRole="button" disabled={sending || !citizens.length} onPress={() => setConfirmRouteTrigger(true)} style={[styles.routeTriggerButton, { backgroundColor: '#D32F2F', opacity: sending || !citizens.length ? .55 : 1 }]}><MaterialCommunityIcons name="map-marker-path" size={21} color="#fff" /><Text style={styles.routeTriggerLabel}>{sending ? 'Sending route request…' : 'Trigger routes for all citizens'}</Text><MaterialCommunityIcons name="arrow-right" size={18} color="#fff" /></Pressable>}
      {routeTriggerMessage ? <View accessibilityRole="alert" style={[styles.routeResult, { backgroundColor: routeTriggerMessage.includes('sent') ? colors.successSurface : colors.dangerSurface }]}><MaterialCommunityIcons name={routeTriggerMessage.includes('sent') ? 'check-circle-outline' : 'alert-circle-outline'} size={18} color={routeTriggerMessage.includes('sent') ? colors.success : colors.danger} /><Text style={{ color: colors.text, flex: 1, fontSize: 11, lineHeight: 16 }}>{routeTriggerMessage}</Text></View> : null}
      <View style={[styles.routeLiveStatus, { borderColor: colors.border }]}><Text style={[styles.routeLiveLabel, { color: colors.muted }]}>CURRENT WARNING</Text><View style={styles.routeLiveValue}><View style={[styles.levelDot, { backgroundColor: activeWarning?.warningLevel && activeWarning.warningLevel !== 'none' ? warningColor(activeWarning.warningLevel) : '#2E9B63' }]} /><Text style={{ color: colors.text, fontSize: 12, fontWeight: '800' }}>{activeWarning?.warningLevel && activeWarning.warningLevel !== 'none' ? `${activeWarning.warningLevel.toUpperCase()} · ${activeWarning.disasterType}` : 'Stable · Green zones'}</Text></View><Text style={{ color: colors.muted, fontSize: 11, lineHeight: 16 }}>The route command is separate. Sending it leaves this warning unchanged.</Text></View>
    </ScrollView>}
  </View></SafeAreaView>;
}

const styles = StyleSheet.create({
  commsSummary: { minHeight: 52, borderRadius: 11, paddingHorizontal: 13, paddingVertical: 8, marginVertical: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 9 }, commsBrand: { flexDirection: 'row', alignItems: 'center', gap: 7 }, commsBrandText: { color: '#EAF2F4', fontSize: 9, fontWeight: '900', letterSpacing: .8 }, commsStats: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 12, flexWrap: 'wrap' }, commsStat: { color: '#D4E0E8', fontSize: 10 },
  modes: { flexGrow: 0, borderWidth: 1, borderRadius: 12, marginBottom: 10 },
  agencySelector: { borderBottomWidth: StyleSheet.hairlineWidth, paddingHorizontal: 10, paddingTop: 6, paddingBottom: 7, gap: 5 }, agencyOptions: { flexDirection: 'row', gap: 5 }, agencyOption: { minHeight: 28, borderWidth: 1, borderRadius: 15, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center' },
  modesContent: { flexDirection: 'row', gap: 4, padding: 4 },
  mode: { minWidth: 116, minHeight: 42, borderRadius: 9, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  modeCount: { minWidth: 21, height: 21, borderRadius: 11, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  directLayout: { flex: 1, minHeight: 0, gap: 10 }, wideLayout: { flexDirection: 'row' },
  inbox: { flex: 1, minHeight: 220, borderWidth: 1, borderRadius: 12, overflow: 'hidden' }, wideInbox: { flex: 0, width: 315 },
  inboxTitle: { minHeight: 59, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#D5DEE9' },
  scopeRow: { minHeight: 38, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, borderBottomWidth: StyleSheet.hairlineWidth }, scopeButton: { minHeight: 29, borderRadius: 7, justifyContent: 'center', paddingHorizontal: 10 },
  sectionTitle: { fontSize: 14, fontWeight: '800' },
  searchBox: { minHeight: 40, borderWidth: 1, borderRadius: 8, margin: 10, paddingHorizontal: 9, flexDirection: 'row', alignItems: 'center', gap: 7 }, searchInput: { flex: 1, paddingVertical: 7, fontSize: 12 },
  inboxRow: { minHeight: 67, borderBottomWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' }, name: { fontSize: 13, fontWeight: '700' }, statusDot: { width: 8, height: 8, borderRadius: 4 }, statusPill: { borderRadius: 15, paddingHorizontal: 9, paddingVertical: 6 },
  chatPane: { flex: 1, minWidth: 0, minHeight: 0, borderWidth: 1, borderRadius: 12, overflow: 'hidden' },
  chatHeader: { minHeight: 64, borderBottomWidth: 1, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }, backButton: { width: 34, height: 38, alignItems: 'center', justifyContent: 'center' }, backButtonHidden: { display: 'none' },
  messageList: { flex: 1 }, messageContent: { flexGrow: 1, padding: 14, gap: 9, justifyContent: 'flex-end' }, messageLine: { flexDirection: 'row' },
  bubble: { maxWidth: '82%', borderWidth: 1, borderRadius: 15, paddingHorizontal: 12, paddingVertical: 9 }, messageMeta: { fontSize: 9, marginTop: 5, textAlign: 'right' },
  emptyChat: { flex: 1, minHeight: 150, alignItems: 'center', justifyContent: 'center', padding: 24 },
  composer: { minHeight: 55, borderWidth: 1, borderRadius: 11, margin: 10, paddingLeft: 12, paddingRight: 5, flexDirection: 'row', alignItems: 'center', gap: 8 }, composerInput: { flex: 1, maxHeight: 100, paddingVertical: 9 }, sendButton: { width: 42, height: 42, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  citizenContext: { padding: 10, borderBottomWidth: 1 }, contextHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }, contextTitle: { fontSize: 11, fontWeight: '800' }, statusChoices: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 7 }, statusChoice: { minHeight: 30, borderWidth: 1, borderRadius: 7, paddingHorizontal: 8, justifyContent: 'center' }, requestSummary: { flexDirection: 'row', alignItems: 'flex-start', gap: 7, borderRadius: 8, padding: 8, marginTop: 7 }, preview: { fontSize: 10, marginTop: 3 }, newReply: { borderRadius: 5, paddingHorizontal: 5, paddingVertical: 3 }, newReplyText: { color: '#fff', fontSize: 8, fontWeight: '900' },
  broadcastLayout: { flex: 1, minHeight: 0, gap: 10 }, broadcastHistory: { flex: 1, minHeight: 140, borderWidth: 1, borderRadius: 12, overflow: 'hidden' }, wideHistory: { flex: 1 }, mobileHistory: { flex: 0, height: 220 },
  noticeCard: { marginHorizontal: 10, borderWidth: 1, borderRadius: 10, padding: 11 }, noticeMeta: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, levelBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 6, paddingVertical: 3, borderRadius: 5 }, levelDot: { width: 7, height: 7, borderRadius: 4 }, levelOptions: { gap: 6, marginBottom: 10 }, levelOption: { minHeight: 37, flexDirection: 'row', alignItems: 'center', gap: 7, borderWidth: 1, borderRadius: 8, paddingHorizontal: 9 }, activeWarningBanner: { minHeight: 40, borderWidth: 1, borderRadius: 8, paddingHorizontal: 9, flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 9 }, noticeMetaText: { fontSize: 10, marginTop: 2 }, noticeCategory: { fontSize: 10, fontWeight: '800', textTransform: 'uppercase', letterSpacing: .5 }, noticeTitle: { fontSize: 13, fontWeight: '800', marginTop: 6 },
  composePane: { flex: 1.2, minWidth: 0, borderWidth: 1, borderRadius: 12 }, composeContent: { flexGrow: 1, padding: 12 }, label: { fontSize: 11, fontWeight: '700', marginBottom: 5 }, templates: { flexDirection: 'row', gap: 7 }, template: { minHeight: 35, paddingHorizontal: 10, justifyContent: 'center', borderWidth: 1, borderRadius: 8 }, input: { minHeight: 43, borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, fontSize: 12 }, broadcastInput: { minHeight: 108, maxHeight: 230, borderWidth: 1, borderRadius: 8, padding: 10, fontSize: 12, lineHeight: 18 }, recipientBar: { minHeight: 39, borderRadius: 8, marginTop: 10, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 8 }, publish: { minHeight: 46, borderRadius: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 10 },
  routeCommandPane: { flex: 1, minHeight: 0, borderWidth: 1, borderRadius: 13, overflow: 'hidden' }, routeCommandContent: { flexGrow: 1, padding: 16, gap: 14, maxWidth: 900, width: '100%', alignSelf: 'center' }, routeHero: { minHeight: 142, borderRadius: 13, padding: 18, flexDirection: 'row', alignItems: 'center', gap: 14 }, routeHeroIcon: { width: 52, height: 52, borderRadius: 16, backgroundColor: '#FFFFFF20', alignItems: 'center', justifyContent: 'center' }, routeHeroEyebrow: { color: '#FFD7D7', fontSize: 9, fontWeight: '900', letterSpacing: 1.1 }, routeHeroTitle: { color: '#FFFFFF', fontSize: 22, fontWeight: '900', marginTop: 5 }, routeHeroCopy: { color: '#F3DCDD', fontSize: 12, lineHeight: 18, marginTop: 5 }, routeFacts: { flexDirection: 'row', gap: 9, flexWrap: 'wrap' }, routeFact: { flex: 1, minWidth: 100, minHeight: 92, borderWidth: 1, borderRadius: 10, padding: 12, justifyContent: 'center', alignItems: 'center', gap: 3 }, routeFactValue: { fontSize: 21, fontWeight: '900' }, routeFactLabel: { fontSize: 10, fontWeight: '600' }, routeExplain: { borderRadius: 10, padding: 12, flexDirection: 'row', alignItems: 'flex-start', gap: 9 }, routeExplainText: { flex: 1, fontSize: 11, lineHeight: 17 }, routeTriggerButton: { minHeight: 56, borderRadius: 11, paddingHorizontal: 16, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 10 }, routeTriggerLabel: { color: '#FFFFFF', fontSize: 13, fontWeight: '900', flexShrink: 1, textAlign: 'center' }, routeConfirm: { borderWidth: 1, borderRadius: 11, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12 }, routeConfirmButton: { minHeight: 42, borderRadius: 9, backgroundColor: '#D32F2F', paddingHorizontal: 14, justifyContent: 'center', alignItems: 'center' }, routeResult: { borderRadius: 9, padding: 11, flexDirection: 'row', alignItems: 'center', gap: 8 }, routeLiveStatus: { minHeight: 68, borderWidth: 1, borderRadius: 10, padding: 11, gap: 4 }, routeLiveLabel: { fontSize: 9, fontWeight: '900', letterSpacing: .8 }, routeLiveValue: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
