import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '../../components/Button';
import { BackButton } from '../../components/BackButton';
import { Card } from '../../components/Card';
import { getAuthErrorMessage, logout, resendVerificationEmail } from '../../lib/authService';
import { useAuth } from '../../providers/AuthProvider';
import { useTheme } from '../../theme';

export default function VerifyEmailScreen() {
  const { colors } = useTheme();
  const { user, emailVerified, registrationEmailSent, setRegistrationEmailSent, refreshEmailVerification } = useAuth();
  const [checking, setChecking] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendSeconds, setResendSeconds] = useState(registrationEmailSent ? 60 : 0);
  const [message, setMessage] = useState(registrationEmailSent === false ? 'The account is ready, but the verification email did not send. Use the button below to try again.' : '');
  const [messageIsError, setMessageIsError] = useState(registrationEmailSent === false);

  useEffect(() => {
    if (resendSeconds <= 0) return;
    const timer = setTimeout(() => setResendSeconds(seconds => Math.max(0, seconds - 1)), 1000);
    return () => clearTimeout(timer);
  }, [resendSeconds]);

  const checkVerified = async () => {
    setChecking(true);
    setMessage('');
    try {
      if (await refreshEmailVerification()) router.replace('/');
      else {
        setMessage('We have not received confirmation yet. Open the link in your email, then check again.');
        setMessageIsError(false);
      }
    } catch (error) {
      setMessage(getAuthErrorMessage(error));
      setMessageIsError(true);
    } finally {
      setChecking(false);
    }
  };

  const resend = async () => {
    setResending(true);
    setMessage('');
    try {
      await resendVerificationEmail();
      setRegistrationEmailSent(true);
      setResendSeconds(60);
      setMessage('A new verification link was sent. Check your inbox and spam folder.');
      setMessageIsError(false);
    } catch (error) {
      setMessage(getAuthErrorMessage(error));
      setMessageIsError(true);
    } finally {
      setResending(false);
    }
  };

  const signOut = async () => {
    try {
      await logout();
      router.replace('/(auth)/login');
    } catch (error) {
      setMessage(getAuthErrorMessage(error));
      setMessageIsError(true);
    }
  };

  return <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
    {emailVerified || !user ? <View style={styles.back}><BackButton label={user ? 'Profile' : 'Sign in'} onPress={() => router.replace(user ? '/(tabs)/profile' : '/(auth)/login')} /></View> : null}
    <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
      <View style={[styles.hero, { backgroundColor: colors.navy }]}>
        <View style={[styles.icon, { backgroundColor: colors.secondary }]}>
          <MaterialCommunityIcons name="email-check-outline" size={35} color={colors.onPrimary} />
        </View>
        <Text style={styles.eyebrow}>{registrationEmailSent === false ? 'EMAIL NOT SENT YET' : 'ONE LAST STEP'}</Text>
        <Text style={styles.heroTitle}>{registrationEmailSent === false ? 'Let’s get your link to you' : 'Check your inbox'}</Text>
        <Text style={styles.heroCopy}>{registrationEmailSent === false
          ? 'Your account is ready. Send a verification link to confirm your email address and continue.'
          : 'Confirm your email address to protect your SENTINEL account and continue.'}</Text>
      </View>

      <View style={styles.body}>
        <Card style={[styles.card, { borderColor: colors.border }]}>
          <View style={[styles.emailRow, { backgroundColor: colors.blueSurface }]}>
            <View style={[styles.emailIcon, { backgroundColor: colors.primary }]}>
              <MaterialCommunityIcons name="email-outline" size={20} color={colors.onPrimary} />
            </View>
            <View style={styles.emailCopy}>
              <Text style={[styles.emailLabel, { color: colors.muted }]}>{registrationEmailSent === false ? 'ACCOUNT EMAIL' : 'VERIFICATION LINK SENT TO'}</Text>
              <Text style={[styles.email, { color: colors.text }]} numberOfLines={2}>{user?.email ?? 'your email address'}</Text>
            </View>
          </View>

          {registrationEmailSent === false ? <View style={styles.sendHint}>
            <MaterialCommunityIcons name="information-outline" size={17} color={colors.primary} />
            <Text style={[styles.sendHintText, { color: colors.text }]}>Tap <Text style={styles.strong}>Resend verification link</Text>. If it doesn’t arrive, check spam or junk mail.</Text>
          </View> : <View style={styles.steps}>
            <Step number="1" title="Open your email" copy="Check your inbox and spam or junk folder." />
            <Step number="2" title="Tap Verify your email" copy="The link confirms that this address belongs to you." />
            <Step number="3" title="Return to SENTINEL" copy="Tap the button below to finish verification." last />
          </View>}

          {message ? <View style={[styles.messageBox, { backgroundColor: messageIsError ? colors.dangerSurface : colors.successSurface }]}>
            <MaterialCommunityIcons name={messageIsError ? 'alert-circle-outline' : 'check-circle-outline'} size={18} color={messageIsError ? colors.danger : colors.success} />
            <Text style={[styles.message, { color: colors.text }]}>{message}</Text>
          </View> : null}

          <Button title={checking ? 'Checking email...' : 'I’ve verified my email'} onPress={() => void checkVerified()} loading={checking} style={styles.action} />
          <Button
            title={resending ? 'Sending link...' : resendSeconds > 0 ? `Resend link in ${Math.floor(resendSeconds / 60)}:${String(resendSeconds % 60).padStart(2, '0')}` : 'Resend verification link'}
            variant="outline"
            onPress={() => void resend()}
            loading={resending}
            disabled={resending || resendSeconds > 0 || !user}
            style={styles.action}
          />
          <Text style={[styles.cooldownHint, { color: colors.muted }]}>
            {resendSeconds > 0 ? 'You can request another link when the timer ends.' : 'If the email is missing, check your spam folder or resend the link.'}
          </Text>
        </Card>
        {user ? <Button title="Sign out" variant="outline" onPress={() => void signOut()} style={styles.signOut} /> : null}
      </View>
    </ScrollView>
  </SafeAreaView>;
}

function Step({ number, title, copy, last = false }: { number: string; title: string; copy: string; last?: boolean }) {
  const { colors } = useTheme();
  return <View style={styles.stepRow}>
    <View style={styles.stepRail}>
      <View style={[styles.stepNumber, { backgroundColor: colors.navy }]}><Text style={styles.stepNumberText}>{number}</Text></View>
      {!last ? <View style={[styles.stepLine, { backgroundColor: colors.border }]} /> : null}
    </View>
    <View style={styles.stepCopy}>
      <Text style={[styles.stepTitle, { color: colors.text }]}>{title}</Text>
      <Text style={[styles.stepDescription, { color: colors.muted }]}>{copy}</Text>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  back: { paddingHorizontal: 20, paddingTop: 8 },
  scroll: { flexGrow: 1, paddingBottom: 24 },
  hero: { alignItems: 'center', paddingHorizontal: 28, paddingTop: 36, paddingBottom: 42, borderBottomLeftRadius: 30, borderBottomRightRadius: 30 },
  icon: { width: 76, height: 76, borderRadius: 24, alignItems: 'center', justifyContent: 'center', marginBottom: 20, borderWidth: 4, borderColor: 'rgba(255,255,255,0.18)' },
  eyebrow: { color: '#FF6B35', fontSize: 11, fontWeight: '900', letterSpacing: 1.5, marginBottom: 9 },
  heroTitle: { color: '#FFFFFF', fontSize: 28, lineHeight: 34, fontWeight: '900', textAlign: 'center', letterSpacing: -0.5 },
  heroCopy: { color: '#DFE6F2', fontSize: 14, lineHeight: 21, textAlign: 'center', marginTop: 9, maxWidth: 340 },
  body: { width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: 18, marginTop: -18 },
  card: { width: '100%', padding: 18, borderWidth: 1, borderRadius: 20 },
  emailRow: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 14, padding: 12 },
  emailIcon: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  emailCopy: { flex: 1 },
  emailLabel: { fontSize: 9, fontWeight: '900', letterSpacing: 1.1, marginBottom: 3 },
  email: { fontSize: 15, fontWeight: '800' },
  steps: { marginTop: 20, marginBottom: 8 },
  sendHint: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginVertical: 20 },
  sendHintText: { flex: 1, fontSize: 12, lineHeight: 18 },
  strong: { fontWeight: '800' },
  stepRow: { flexDirection: 'row', minHeight: 58 },
  stepRail: { width: 34, alignItems: 'center' },
  stepNumber: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  stepNumberText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  stepLine: { width: 2, flex: 1, marginVertical: 3 },
  stepCopy: { flex: 1, paddingLeft: 7, paddingBottom: 12 },
  stepTitle: { fontSize: 13, fontWeight: '800', marginBottom: 2 },
  stepDescription: { fontSize: 11, lineHeight: 16 },
  messageBox: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', borderRadius: 12, padding: 11, marginBottom: 8 },
  message: { flex: 1, fontSize: 12, lineHeight: 17 },
  action: { marginTop: 8 },
  cooldownHint: { fontSize: 10, lineHeight: 15, textAlign: 'center', marginTop: 10 },
  signOut: { marginTop: 12, width: '100%' },
});
