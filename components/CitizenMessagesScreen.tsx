import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ScreenHeader } from './ScreenHeader';
import { useAuth } from '../providers/AuthProvider';
import { sendCommunicationMessage, subscribeConversation, type ChatMessage } from '../lib/responderService';
import { useTheme } from '../theme';

const agencyIcon = 'lifebuoy' as const;

function formatMessageTime(value?: number) {
  if (!value) return '';
  return new Intl.DateTimeFormat('en-PH', { hour: 'numeric', minute: '2-digit' }).format(value);
}

function friendlyMessageError(error: unknown) {
  const code = (error as { code?: string })?.code;
  if (code === 'permission-denied' || code === 'firestore/permission-denied') {
    return 'Firebase denied this conversation. Confirm you are signed in and that the deployed Firestore rules match this app’s MDRRMO message path.';
  }
  if (code === 'unavailable' || code === 'deadline-exceeded') return 'Could not reach the message service. Check your connection and try again.';
  return error instanceof Error ? error.message : 'Message not sent. Check your connection and try again.';
}

export default function CitizenMessagesScreen({ showBack = true }: { showBack?: boolean }) {
  const { colors, spacing } = useTheme();
  const { user } = useAuth();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [messageError, setMessageError] = useState('');
  const channelMessages = messages;

  useEffect(() => {
    if (!user) return;
    return subscribeConversation(user.uid, items => { setMessages(items); setLoading(false); setMessageError(''); }, error => {
      setLoading(false);
      setMessageError(friendlyMessageError(error));
    });
  }, [user]);

  const send = async () => {
    const content = text.trim();
    if (!user || !content || sending) return;
    setSending(true);
    setMessageError('');
    try {
      await sendCommunicationMessage(user, user.uid, content, 'citizen', undefined, 'MDRRMO');
      setText('');
    } catch (error) {
      setMessageError(`Message not sent: ${friendlyMessageError(error)}`);
    } finally {
      setSending(false);
    }
  };

  return <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top', 'left', 'right']}>
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={{ flex: 1, paddingHorizontal: spacing.base, paddingTop: 8, paddingBottom: 8 }}>
        {showBack && <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}><MaterialCommunityIcons name="arrow-left" size={20} color={colors.primary} /><Text style={{ color: colors.primary, fontWeight: '700' }}>Back</Text></Pressable>}
        <ScreenHeader title="Messages" subtitle="Private conversation with the MDRRMO response team." />

        <View style={[styles.serviceCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.sectionHeading}>
            <View style={[styles.headingIcon, { backgroundColor: colors.blueSurface }]}><MaterialCommunityIcons name={agencyIcon} size={20} color={colors.primary} /></View>
            <View style={{ flex: 1 }}><Text style={[styles.heading, { color: colors.text }]}>MDRRMO response team</Text><Text style={[styles.caption, { color: colors.muted }]}>Disaster coordination, distress requests, and evacuation support</Text></View>
            <View style={[styles.officeBadge, { backgroundColor: colors.successSurface }]}><View style={[styles.onlineDot, { backgroundColor: colors.success }]} /><Text style={{ color: colors.success, fontSize: 9, fontWeight: '800' }}>OFFICIAL</Text></View>
          </View>
        </View>

        <View style={[styles.activeService, { backgroundColor: colors.primary }]}>
          <MaterialCommunityIcons name={agencyIcon} size={18} color="#fff" />
          <Text style={styles.activeServiceText}>Chatting with MDRRMO</Text>
          <View style={styles.secureLabel}><MaterialCommunityIcons name="lock-outline" size={12} color="#E8F3FF" /><Text style={styles.secureText}>Private channel</Text></View>
        </View>

        {messageError ? <View accessibilityRole="alert" style={[styles.errorBox, { backgroundColor: colors.dangerSurface }]}><MaterialCommunityIcons name="alert-circle-outline" size={17} color={colors.danger} /><Text style={{ color: colors.danger, flex: 1, fontSize: 11, lineHeight: 16 }}>{messageError}</Text></View> : null}

        <ScrollView style={styles.messageList} contentContainerStyle={[styles.messageContent, !channelMessages.length && styles.emptyContent]} keyboardShouldPersistTaps="handled">
          {loading ? <View style={styles.emptyState}><MaterialCommunityIcons name="message-processing-outline" size={30} color={colors.muted} /><Text style={{ color: colors.muted, fontSize: 12, marginTop: 8 }}>Loading conversation…</Text></View> : channelMessages.map(message => {
            const own = message.senderRole === 'citizen';
            return <View key={message.id} style={[styles.messageRow, { justifyContent: own ? 'flex-end' : 'flex-start' }]}>
              {!own && <View style={[styles.replyAvatar, { backgroundColor: colors.blueSurface }]}><MaterialCommunityIcons name={agencyIcon} size={15} color={colors.primary} /></View>}
              <View style={[styles.bubble, { alignSelf: own ? 'flex-end' : 'flex-start', backgroundColor: own ? colors.primary : colors.surface, borderColor: own ? colors.primary : colors.border }]}>
                {!own && <Text style={{ color: colors.primary, fontSize: 9, fontWeight: '800', marginBottom: 4 }}>MDRRMO Response Team</Text>}
                <Text style={{ color: own ? '#fff' : colors.text, fontSize: 14, lineHeight: 20 }}>{message.text}</Text>
                <Text style={{ color: own ? '#E3EEFF' : colors.muted, fontSize: 9, marginTop: 5, textAlign: 'right' }}>{formatMessageTime(message.createdAt)}{own ? message.pending ? '  ·  Sending…' : '  ·  Sent' : ''}</Text>
              </View>
            </View>;
          })}
          {!loading && !channelMessages.length && <View style={styles.emptyState}>
            <View style={[styles.emptyIcon, { backgroundColor: colors.blueSurface }]}><MaterialCommunityIcons name={agencyIcon} size={27} color={colors.primary} /></View>
            <Text style={[styles.emptyTitle, { color: colors.text }]}>Start a conversation</Text>
            <Text style={[styles.emptyCopy, { color: colors.muted }]}>Send a message to the MDRRMO office. Replies from responders will appear here.</Text>
            <View style={[styles.safetyNote, { backgroundColor: colors.surfaceAlt }]}><MaterialCommunityIcons name="phone-alert-outline" size={15} color={colors.muted} /><Text style={{ flex: 1, color: colors.muted, fontSize: 10, lineHeight: 14 }}>For immediate danger, contact local emergency services directly.</Text></View>
          </View>}
        </ScrollView>

        <View style={[styles.composer, { borderColor: colors.border, backgroundColor: colors.surface }]}>
          <TextInput value={text} onChangeText={setText} multiline maxLength={2000} placeholder="Write to MDRRMO…" placeholderTextColor={colors.muted} style={[styles.input, { color: colors.text }]} returnKeyType="default" />
          <Pressable accessibilityRole="button" accessibilityLabel="Send message to MDRRMO" accessibilityState={{ disabled: sending || !text.trim() }} disabled={sending || !text.trim()} onPress={() => void send()} style={[styles.send, { backgroundColor: colors.primary, opacity: sending || !text.trim() ? .48 : 1 }]}>
            <MaterialCommunityIcons name={sending ? 'clock-outline' : 'send'} size={18} color="white" />
          </Pressable>
        </View>
        <Text style={[styles.composerHint, { color: colors.muted }]}>Messages are visible to authorized responders in the selected service inbox.</Text>
      </View>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  back: { minHeight: 35, flexDirection: 'row', alignItems: 'center', gap: 6 },
  serviceCard: { borderWidth: 1, borderRadius: 14, padding: 12, marginBottom: 9 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 10 },
  headingIcon: { width: 35, height: 35, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  officeBadge: { minHeight: 25, borderRadius: 8, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', gap: 5 },
  onlineDot: { width: 6, height: 6, borderRadius: 3 },
  heading: { fontSize: 13, fontWeight: '800' },
  caption: { fontSize: 10, marginTop: 2 },
  agencyGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  agencyOption: { width: '48%', minHeight: 61, borderWidth: 1, borderRadius: 10, padding: 8, flexDirection: 'row', alignItems: 'center', gap: 7, flexGrow: 1 },
  agencyIcon: { width: 31, height: 31, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  activeService: { minHeight: 42, borderRadius: 10, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 7 },
  activeServiceText: { color: '#fff', fontSize: 12, fontWeight: '800', flex: 1 },
  secureLabel: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  secureText: { color: '#E8F3FF', fontSize: 9, fontWeight: '600' },
  errorBox: { borderRadius: 9, padding: 9, flexDirection: 'row', alignItems: 'flex-start', gap: 7, marginBottom: 7 },
  messageList: { flex: 1, minHeight: 100 },
  messageContent: { gap: 10, paddingVertical: 12 },
  emptyContent: { flexGrow: 1, justifyContent: 'center' },
  messageRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  replyAvatar: { width: 25, height: 25, borderRadius: 13, alignItems: 'center', justifyContent: 'center', marginBottom: 3 },
  bubble: { maxWidth: '84%', borderWidth: 1, borderRadius: 15, paddingHorizontal: 12, paddingVertical: 9 },
  emptyState: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20, paddingVertical: 24 },
  emptyIcon: { width: 56, height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  emptyTitle: { fontSize: 15, fontWeight: '800', textAlign: 'center' },
  emptyCopy: { fontSize: 11, lineHeight: 17, textAlign: 'center', marginTop: 5, maxWidth: 280 },
  safetyNote: { maxWidth: 290, borderRadius: 8, padding: 9, flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 14 },
  composer: { minHeight: 54, borderWidth: 1, borderRadius: 13, paddingLeft: 12, paddingRight: 5, flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: { flex: 1, maxHeight: 110, minHeight: 38, paddingVertical: 9, fontSize: 13 },
  send: { width: 43, height: 43, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  composerHint: { fontSize: 9, marginTop: 5, marginLeft: 4 },
});
