import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Card } from './Card';
import { useAuth } from '../providers/AuthProvider';
import { subscribeCitizenDistress } from '../lib/responderService';
import { useTheme } from '../theme';

export function CitizenDistressNotice() {
  const { user } = useAuth();
  const { colors } = useTheme();
  const [notice, setNotice] = useState<{ status?: string; message?: string } | null>(null);
  useEffect(() => {
    if (!user) return;
    try { return subscribeCitizenDistress(user.uid, value => setNotice(value), () => setNotice(null)); }
    catch { return undefined; }
  }, [user]);
  if (!notice) return null;
  const done = notice.status === 'resolved';
  const statusLabel = (typeof notice.status === 'string' && notice.status.trim() ? notice.status : 'acknowledged').split('_').join(' ');
  const message = (typeof notice.message === 'string' && notice.message.trim() ? notice.message : 'Your request is with the response team. Updates will appear here.')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, 'MDRRMO Response Team');
  return <Card style={[styles.card, { backgroundColor: done ? colors.successSurface : colors.blueSurface, borderColor: done ? colors.success : colors.primary }]}>
    <View style={[styles.icon, { backgroundColor: colors.surface }]}><MaterialCommunityIcons name={done ? 'check-circle-outline' : 'account-hard-hat-outline'} size={21} color={done ? colors.success : colors.primary} /></View>
    <View style={{ flex: 1, gap: 6 }}><Text style={[styles.title, { color: colors.text }]}>{done ? 'Distress request resolved' : `Distress request · ${statusLabel}`}</Text><Text style={[styles.message, { color: colors.text }]}>{message}</Text></View>
  </Card>;
}

const styles = StyleSheet.create({ card: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, borderWidth: 1, marginBottom: 10 }, icon: { width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' }, title: { fontSize: 13, fontWeight: '800' }, message: { fontSize: 12, lineHeight: 17 } });
