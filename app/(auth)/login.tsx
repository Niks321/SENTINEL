import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Link } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { TextField } from '../../components/TextField';
import { useTheme } from '../../theme';
import { getAuthErrorMessage, login } from '../../lib/authService';
import { useAuth } from '../../providers/AuthProvider';

export default function LoginScreen() {
  const { colors, spacing } = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const { configured } = useAuth();

  const submit = async () => {
    if (!email.trim() || !password) { Alert.alert('Missing details', 'Enter your email and password.'); return; }
    setSubmitting(true);
    try {
      await login(email, password);
    }
    catch (error) { Alert.alert('Unable to sign in', getAuthErrorMessage(error)); }
    finally { setSubmitting(false); }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, { padding: spacing.lg }]}>
          <View style={[styles.brand, { backgroundColor: colors.navy }]}>
            <View style={styles.brandRow}>
              <View style={[styles.logo, { backgroundColor: colors.primary }]}><MaterialCommunityIcons name="shield-check" size={30} color={colors.white} /></View>
              <View style={styles.brandWords}>
                <Text style={styles.wordmark}>SENTINEL</Text>
                <Text style={styles.brandCaption}>CITIZEN SAFETY & RESPONSE</Text>
              </View>
            </View>
            <View style={styles.brandRule} />
            <Text style={styles.brandMessage}>Local safety information, in one place.</Text>
          </View>

          <Card style={styles.formCard}>
            <Text style={[styles.heading, { color: colors.text }]}>Welcome back</Text>
            <Text style={[styles.subheading, { color: colors.muted }]}>Sign in to open the citizen or response workspace assigned to your account.</Text>
            <View style={{ marginTop: 22 }}>
              <TextField label="Email address" placeholder="name@example.com" keyboardType="email-address" autoCapitalize="none" autoComplete="email" value={email} onChangeText={setEmail} />
              <TextField label="Password" placeholder="Enter your password" autoComplete="password" value={password} onChangeText={setPassword} secureToggle />
              {!configured && <Text style={{ color: colors.danger, fontSize: 12, lineHeight: 18, marginBottom: 12 }}>Firebase is not configured. Add your project settings to .env before signing in.</Text>}
              <Button title={submitting ? 'Signing in…' : 'Sign in'} onPress={() => void submit()} loading={submitting} disabled={!configured} style={{ marginTop: 4 }} />

            </View>
          </Card>
          <Link href="/(auth)/register" asChild><Text style={StyleSheet.flatten([styles.link, { color: colors.primary }])}>Create a citizen account</Text></Link>
          <Text style={[styles.footer, { color: colors.muted }]}>Philippines | Community emergency support</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, justifyContent: 'center' },
  brand: { borderRadius: 16, padding: 18, marginBottom: 18 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  brandWords: { gap: 5 },
  logo: { width: 54, height: 54, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  wordmark: { color: '#FFFFFF', fontSize: 22, fontWeight: '800', letterSpacing: 1.7 },
  brandCaption: { color: '#DCE6F3', fontSize: 9, fontWeight: '700', letterSpacing: 1 },
  brandRule: { height: 1, backgroundColor: '#FFFFFF33', marginTop: 17, marginBottom: 12 },
  brandMessage: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  formCard: { padding: 20 },
  heading: { fontSize: 21, fontWeight: '800', letterSpacing: -0.25 },
  subheading: { fontSize: 13, lineHeight: 19, marginTop: 5 },
  link: { fontSize: 14, fontWeight: '700', textAlign: 'center', padding: 14, marginTop: 7 },
  footer: { fontSize: 11, textAlign: 'center', marginTop: 24 },
});
