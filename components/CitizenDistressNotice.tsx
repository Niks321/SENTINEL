import { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Card } from './Card';
import { useAuth } from '../providers/AuthProvider';
import { subscribeCitizenDistress } from '../lib/responderService';
import { useTheme } from '../theme';

export function CitizenDistressNotice() {
  const { user } = useAuth();
  const { colors } = useTheme();
  const [notice, setNotice] = useState<{ signalId?: string; status?: string; message?: string } | null>(null);
  const [dismissedSignalId, setDismissedSignalId] = useState('');
  useEffect(() => {
    if (!user) return;
    try { return subscribeCitizenDistress(user.uid, value => setNotice(value), () => setNotice(null)); }
    catch { return undefined; }
  }, [user]);
  if (!notice) return null;
  const done = notice.status === 'resolved';
  if (done && notice.signalId && dismissedSignalId === notice.signalId) return null;
  const accent = done ? colors.success : colors.danger;
  const surface = done ? colors.successSurface : colors.dangerSurface;
  const statusLabel = (typeof notice.status === 'string' && notice.status.trim() ? notice.status : 'acknowledged').split('_').join(' ');
  const message = (typeof notice.message === 'string' && notice.message.trim() ? notice.message : 'Your request is with the response team. Updates will appear here.')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, 'MDRRMO Response Team');

  return (
    <Card style={[styles.card, { backgroundColor: surface, borderColor: accent }]}>
      <View style={styles.topRow}>
        <View style={[styles.icon, { backgroundColor: accent }]}>
          <MaterialCommunityIcons name={done ? 'check-circle-outline' : 'alarm-light-outline'} size={21} color="#FFFFFF" />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={[styles.eyebrow, { color: accent }]}>
            {done ? 'DISTRESS RESOLVED' : `ACTIVE EMERGENCY · ${statusLabel.toUpperCase()}`}
          </Text>
          <Text style={[styles.title, { color: colors.text }]}>
            {done ? 'Distress request resolved' : 'Responders have received your alert'}
          </Text>
          <Text style={[styles.message, { color: colors.text }]}>{message}</Text>
        </View>
      </View>
      {done ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => setDismissedSignalId(notice.signalId || 'resolved')}
          style={[styles.actionBtn, styles.actionBtnOutline, { borderColor: colors.success, backgroundColor: colors.surface, alignSelf: 'flex-start' }]}
        >
          <MaterialCommunityIcons name="close" size={15} color={colors.success} />
          <Text style={[styles.actionBtnOutlineText, { color: colors.success }]}>Dismiss</Text>
        </Pressable>
      ) : (
        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            onPress={() => { void Linking.openURL('tel:911'); }}
            style={[styles.actionBtn, { backgroundColor: accent }]}
          >
            <MaterialCommunityIcons name="phone-alert-outline" size={15} color="#FFFFFF" />
            <Text style={styles.actionBtnPrimaryText}>Call 911</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/(tabs)/communication')}
            style={[styles.actionBtn, styles.actionBtnOutline, { borderColor: colors.navy, backgroundColor: colors.surface }]}
          >
            <MaterialCommunityIcons name="message-text-outline" size={15} color={colors.navy} />
            <Text style={[styles.actionBtnOutlineText, { color: colors.navy }]}>Message responders</Text>
          </Pressable>
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1.5, marginBottom: 12, gap: 12 },
  topRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  icon: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  eyebrow: { fontSize: 10, fontWeight: '900', letterSpacing: 0.9 },
  title: { fontSize: 14, fontWeight: '800' },
  message: { fontSize: 12, lineHeight: 18 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  actionBtn: { minHeight: 38, borderRadius: 10, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 6 },
  actionBtnOutline: { borderWidth: 1 },
  actionBtnPrimaryText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  actionBtnOutlineText: { fontSize: 12, fontWeight: '800' },
});
