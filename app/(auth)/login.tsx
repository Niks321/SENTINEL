import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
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
  const [emailError, setEmailError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const { configured } = useAuth();
  const { width } = useWindowDimensions();
  const wide = width >= 900;

  const submit = async () => {
    const nextEmailError = email.trim() ? '' : 'This field is required.';
    const nextPasswordError = password ? '' : 'This field is required.';
    setEmailError(nextEmailError);
    setPasswordError(nextPasswordError);
    if (nextEmailError || nextPasswordError) return;
    setSubmitting(true);
    try {
      await login(email, password);
    }
    catch (error) { setPasswordError(getAuthErrorMessage(error)); }
    finally { setSubmitting(false); }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, { padding: spacing.lg }]}>
          <View style={[styles.authLayout, wide && styles.authLayoutWide]}>
          <View style={[styles.brand, wide && styles.brandWide, { backgroundColor: colors.navy }]}>
            <View style={styles.brandRow}>
              <View style={[styles.logo, { backgroundColor: colors.secondary }]}><MaterialCommunityIcons name="shield-check" size={30} color={colors.navy} /></View>
              <View style={styles.brandWords}>
                <Text style={styles.wordmark}>SENTINEL</Text>
                <Text style={styles.brandCaption}>COMMUNITY SAFETY NETWORK</Text>
              </View>
            </View>
            <View style={styles.brandRule} />
            <Text style={styles.brandMessage}>Know your community. Find help when it matters.</Text>
            <View style={styles.brandFoot}><MaterialCommunityIcons name="map-marker-radius-outline" size={14} color={colors.secondary} /><Text style={styles.brandFootText}>MISAMIS OCCIDENTAL · PHILIPPINES</Text></View>
            {wide && <View style={styles.brandGraphic}><MaterialCommunityIcons name="map-marker-radius-outline" size={112} color="#FFFFFF12" /></View>}
          </View>

          <View style={[styles.formColumn, wide && styles.formColumnWide]}>
          <Card style={styles.formCard}>
            <Text style={[styles.heading, { color: colors.text }]}>Welcome back</Text>
            <Text style={[styles.subheading, { color: colors.muted }]}>Sign in to open the citizen or response workspace assigned to your account.</Text>
            <View style={{ marginTop: 22 }}>
              <TextField label="Email address" placeholder="name@example.com" keyboardType="email-address" autoCapitalize="none" autoComplete="email" value={email} error={emailError} onChangeText={value => { setEmail(value); if (value.trim()) setEmailError(''); setPasswordError(''); }} />
              <TextField label="Password" placeholder="Enter your password" autoComplete="password" value={password} error={passwordError} onChangeText={value => { setPassword(value); if (value) setPasswordError(''); }} secureToggle />
              {!configured && <Text style={{ color: colors.danger, fontSize: 12, lineHeight: 18, marginBottom: 12 }}>Firebase is not configured. Add your project settings to .env before signing in.</Text>}
              <Button title={submitting ? 'Signing in…' : 'Sign in'} onPress={() => void submit()} loading={submitting} disabled={!configured} style={{ marginTop: 4 }} />

            </View>
          </Card>
          <Link href="/(auth)/register" asChild><Text style={StyleSheet.flatten([styles.link, { color: colors.primary }])}>Create a citizen account</Text></Link>
          <Text style={[styles.responderAccess, { color: colors.muted }]}>Responder accounts are provisioned by an administrator. Email verification alone does not grant responder access.</Text>
          <Link href="/notifications" asChild><Text style={StyleSheet.flatten([styles.link, styles.noticeLink, { color: colors.secondary }])}>View the latest public safety notice</Text></Link>
          </View>
          </View>
          <Text style={[styles.footer, { color: colors.muted }]}>PHILIPPINES  ·  COMMUNITY EMERGENCY SUPPORT</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, justifyContent: 'center', alignItems: 'center' },
  authLayout: { width: '100%', maxWidth: 520, justifyContent: 'center', gap: 18 },
  authLayoutWide: { maxWidth: 1080, flexDirection: 'row', alignItems: 'center', gap: 48 },
  brand: { borderRadius: 24, padding: 22, marginBottom: 2, minHeight: 236, justifyContent: 'center', backgroundColor: '#16324F', overflow: 'hidden' },
  brandWide: { flex: 1, minWidth: 280, minHeight: 430, padding: 34, justifyContent: 'flex-end' },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  brandWords: { gap: 5 },
  logo: { width: 58, height: 58, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  wordmark: { color: '#FFFFFF', fontSize: 23, fontWeight: '900', letterSpacing: 1.6 },
  brandCaption: { color: '#C8D4DF', fontSize: 8, fontWeight: '800', letterSpacing: 1 },
  brandRule: { height: 1, backgroundColor: '#FFFFFF35', marginTop: 19, marginBottom: 14 },
  brandMessage: { color: '#FFFFFF', fontSize: 16, lineHeight: 23, fontWeight: '800', maxWidth: 280 },
  brandFoot: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 15 },
  brandFootText: { color: '#D5DFE8', fontSize: 8, fontWeight: '800', letterSpacing: 0.9 },
  brandGraphic: { position: 'absolute', right: 15, top: 24 },
  formColumn: { width: '100%' },
  formColumnWide: { flex: 1, width: 470, maxWidth: 470 },
  formCard: { padding: 25, borderRadius: 20 },
  heading: { fontSize: 24, fontWeight: '800', letterSpacing: -0.5 },
  subheading: { fontSize: 13, lineHeight: 19, marginTop: 5 },
  link: { fontSize: 14, fontWeight: '700', textAlign: 'center', padding: 14, marginTop: 7 },
  noticeLink: { marginTop: 0, paddingTop: 9, paddingBottom: 9 },
  responderAccess: { fontSize: 11, lineHeight: 16, textAlign: 'center', paddingHorizontal: 20, marginTop: 3 },
  footer: { fontSize: 9, fontWeight: '700', letterSpacing: 0.7, textAlign: 'center', marginTop: 22 },
});
