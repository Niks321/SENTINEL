import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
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
  const { colors, spacing } = useTheme();
  const { user, refreshEmailVerification } = useAuth();
  const [checking, setChecking] = useState(false);
  const [resending, setResending] = useState(false);

  const checkVerified = async () => {
    setChecking(true);
    try {
      if (await refreshEmailVerification()) router.replace('/');
      else Alert.alert('Not verified yet', 'Open the verification link in your email, then return here and check again.');
    } catch (error) {
      Alert.alert('Unable to check verification', getAuthErrorMessage(error));
    } finally {
      setChecking(false);
    }
  };

  const resend = async () => {
    setResending(true);
    try {
      await resendVerificationEmail();
      Alert.alert('Verification link sent', `Check the inbox for ${user?.email ?? 'your email address'}.`);
    } catch (error) {
      Alert.alert('Unable to send link', getAuthErrorMessage(error));
    } finally {
      setResending(false);
    }
  };

  const signOut = async () => {
    try {
      await logout();
      router.replace('/(auth)/login');
    } catch (error) {
      Alert.alert('Unable to sign out', getAuthErrorMessage(error));
    }
  };

  return <SafeAreaView style={[styles.container, { backgroundColor: colors.background, padding: spacing.lg }]}>
    <BackButton label={user ? 'Profile' : 'Sign in'} onPress={() => router.replace(user ? '/(tabs)/profile' : '/(auth)/login')} />
    <View style={styles.content}>
      <View style={[styles.icon, { backgroundColor: colors.primary }]}><MaterialCommunityIcons name="email-check-outline" size={34} color={colors.onPrimary} /></View>
      <Text style={[styles.title, { color: colors.text }]}>Verify your email</Text>
      <Text style={[styles.copy, { color: colors.muted }]}>We sent a secure verification link to</Text>
      <Text style={[styles.email, { color: colors.text }]}>{user?.email ?? 'your email address'}</Text>
      <Card style={styles.card}>
        <Text style={[styles.note, { color: colors.text }]}>Open the link in the email, then return to SENTINEL and confirm your address. You need a verified email to continue.</Text>
        <Button title="I’ve verified my email" onPress={() => void checkVerified()} loading={checking} style={styles.action} />
        <Button title="Resend verification link" variant="outline" onPress={() => void resend()} loading={resending} style={styles.action} />
      </Card>
      <Button title="Sign out" variant="outline" onPress={() => void signOut()} style={styles.signOut} />
    </View>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  icon: { width: 68, height: 68, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginBottom: 22 },
  title: { fontSize: 22, fontWeight: '600', marginBottom: 8 },
  copy: { fontSize: 14, textAlign: 'center' },
  email: { fontSize: 15, fontWeight: '600', textAlign: 'center', marginTop: 4, marginBottom: 24 },
  card: { width: '100%', padding: 18 },
  note: { fontSize: 14, lineHeight: 21, marginBottom: 16 },
  action: { marginTop: 8 },
  signOut: { marginTop: 16, width: '100%' },
});
