import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BackButton } from '../../components/BackButton';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { ScreenHeader } from '../../components/ScreenHeader';
import { TextField } from '../../components/TextField';
import { getCitizenProfile } from '../../lib/authService';
import { requestSmsOtp, saveVerifiedPhone, verifySmsOtp } from '../../lib/smsVerificationService';
import { useAuth } from '../../providers/AuthProvider';
import { useTheme } from '../../theme';

export default function VerifyPhoneScreen() {
  const { colors, spacing } = useTheme();
  const { user } = useAuth();
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [demoNotice, setDemoNotice] = useState('');
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState('');
  const [verifiedSuccess, setVerifiedSuccess] = useState(false);

  useEffect(() => {
    if (!user) return;
    getCitizenProfile(user)
      .then(profile => {
        if (profile.phone) setPhone(profile.phone);
      })
      .catch(() => undefined);
  }, [user]);

  const sendCode = async () => {
    setError('');
    setDemoNotice('');
    setSending(true);
    try {
      const result = await requestSmsOtp(phone);
      setPhone(result.normalizedPhone);
      setCodeSent(true);
      setDemoNotice(`6-digit SMS verification code sent to ${result.normalizedPhone}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send SMS verification code.');
    } finally {
      setSending(false);
    }
  };

  const confirmCode = async () => {
    if (!user) return;
    setError('');
    setVerifying(true);
    try {
      const normalized = await verifySmsOtp(phone, code);
      await saveVerifiedPhone(user, normalized);
      setVerifiedSuccess(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid verification code.');
    } finally {
      setVerifying(false);
    }
  };

  if (verifiedSuccess) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
        <View style={styles.successWrap}>
          <Card style={[styles.successCard, { borderColor: colors.border }]}>
            <View style={[styles.successIcon, { backgroundColor: colors.successSurface }]}>
              <MaterialCommunityIcons name="cellphone-check" size={40} color={colors.success} />
            </View>
            <Text style={[styles.successTitle, { color: colors.text }]}>Mobile number verified</Text>
            <Text style={[styles.successCopy, { color: colors.muted }]}>
              {`${phone} is now verified for MDRRMO SMS emergency alerts.`}
            </Text>
            <Button title="Back to Profile" onPress={() => router.replace('/(tabs)/profile')} style={{ width: '100%' }} />
          </Card>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={[styles.scrollContent, { padding: spacing.base }]}>
          <View style={styles.pageContainer}>
            <BackButton label="Profile" onPress={() => router.replace('/(tabs)/profile')} />
            <ScreenHeader title="Verify mobile number" subtitle="Receive MDRRMO SMS emergency alerts even offline" />
            <Card style={styles.card}>
              <TextField
                label="Philippine mobile number"
                placeholder="09171234567 or +639171234567"
                keyboardType="phone-pad"
                value={phone}
                onChangeText={value => { setPhone(value); setError(''); }}
              />
              <Button
                title={sending ? 'Sending code…' : codeSent ? 'Resend SMS code' : 'Send SMS verification code'}
                variant={codeSent ? 'outline' : 'primary'}
                onPress={() => void sendCode()}
                loading={sending}
                disabled={sending}
                style={{ marginBottom: 14 }}
              />

              {demoNotice ? (
                <View style={[styles.noticeBox, { backgroundColor: colors.blueSurface, borderColor: colors.primary }]}>
                  <MaterialCommunityIcons name="information-outline" size={18} color={colors.primary} />
                  <Text style={[styles.noticeText, { color: colors.text }]}>{demoNotice}</Text>
                </View>
              ) : null}

              {codeSent ? (
                <>
                  <TextField
                    label="6-digit SMS code"
                    placeholder="Enter 6-digit code"
                    keyboardType="number-pad"
                    maxLength={6}
                    value={code}
                    onChangeText={value => { setCode(value); setError(''); }}
                  />
                  <Button
                    title={verifying ? 'Verifying…' : 'Verify mobile number'}
                    onPress={() => void confirmCode()}
                    loading={verifying}
                    disabled={verifying || !user}
                  />
                </>
              ) : null}

              {error ? (
                <View style={[styles.errorBox, { backgroundColor: colors.dangerSurface, borderColor: colors.danger }]}>
                  <MaterialCommunityIcons name="alert-circle-outline" size={17} color={colors.danger} />
                  <Text style={[styles.errorText, { color: colors.text }]}>{error}</Text>
                </View>
              ) : null}
            </Card>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  scrollContent: { paddingBottom: 32 },
  pageContainer: { width: '100%', maxWidth: 520, alignSelf: 'center' },
  card: { padding: 18 },
  noticeBox: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 10, padding: 10, marginBottom: 14 },
  noticeText: { flex: 1, fontSize: 12, lineHeight: 17, fontWeight: '600' },
  errorBox: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 10, padding: 10, marginTop: 12 },
  errorText: { flex: 1, fontSize: 12, lineHeight: 17 },
  successWrap: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
  successCard: { width: '100%', maxWidth: 420, padding: 24, alignItems: 'center', gap: 12 },
  successIcon: { width: 74, height: 74, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  successTitle: { fontSize: 20, fontWeight: '800', textAlign: 'center' },
  successCopy: { fontSize: 13, lineHeight: 19, textAlign: 'center', marginBottom: 6 },
});
