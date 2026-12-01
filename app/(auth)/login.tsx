import { useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { TextField } from '../../components/TextField';
import { useTheme } from '../../theme';
import { getAuthErrorMessage, login } from '../../lib/authService';
import { useAuth } from '../../providers/AuthProvider';

const highlights: { icon: keyof typeof MaterialCommunityIcons.glyphMap; title: string; copy: string }[] = [
  {
    icon: 'alarm-light-outline',
    title: 'One-tap SOS & offline SMS',
    copy: 'Share your GPS coordinates or send an MDRRMO SMS alert even without mobile data.',
  },
  {
    icon: 'map-marker-radius-outline',
    title: 'Facilities & hazard map',
    copy: 'Locate evacuation centers, hospitals, police, and fire stations in real time.',
  },
  {
    icon: 'shield-check-outline',
    title: 'Coordinated emergency response',
    copy: 'Real-time alerts, safety check-ins, and AI-assisted evacuation planning.',
  },
];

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
    } catch (error) {
      setPasswordError(getAuthErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  };

  const formContent = (
    <View style={styles.formWrap}>
      {!wide ? (
        <View style={styles.mobileHeader}>
          <View style={styles.mobileLogoBox}>
            <Image source={require('../../assets/sentinel-logo.jpg')} style={styles.mobileLogo} resizeMode="contain" />
          </View>
          <Text style={[styles.mobileEyebrow, { color: colors.muted }]}>COMMUNITY SAFETY NETWORK</Text>
        </View>
      ) : null}

      <Card style={[styles.formCard, { borderColor: colors.border }]}>
        <Text style={[styles.heading, { color: colors.text }]}>Welcome back</Text>
        <Text style={[styles.subheading, { color: colors.muted }]}>
          Sign in to open your citizen or responder workspace.
        </Text>

        <View style={styles.fields}>
          <TextField
            label="Email address"
            placeholder="name@example.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            value={email}
            error={emailError}
            onChangeText={value => {
              setEmail(value);
              if (value.trim()) setEmailError('');
              setPasswordError('');
            }}
          />
          <TextField
            label="Password"
            placeholder="Enter your password"
            autoComplete="password"
            value={password}
            error={passwordError}
            onChangeText={value => {
              setPassword(value);
              if (value) setPasswordError('');
            }}
            secureToggle
          />
          {!configured ? (
            <Text style={{ color: colors.danger, fontSize: 12, lineHeight: 18, marginBottom: 12 }}>
              Firebase is not configured. Add your project settings to .env before signing in.
            </Text>
          ) : null}
          <Button
            title={submitting ? 'Signing in…' : 'Sign in'}
            onPress={() => { void submit(); }}
            loading={submitting}
            disabled={!configured}
            style={{ marginTop: 4 }}
          />
        </View>

        <View style={[styles.dividerRow, { borderTopColor: colors.border }]}>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/(auth)/register')}
            style={[styles.registerBtn, { borderColor: colors.primary }]}
          >
            <Text style={[styles.registerBtnText, { color: colors.primary }]}>Create a citizen account</Text>
          </Pressable>
        </View>
      </Card>

      <Pressable
        accessibilityRole="button"
        onPress={() => router.push('/notifications')}
        style={[styles.noticePill, { backgroundColor: colors.dangerSurface, borderColor: `${colors.secondary}55` }]}
      >
        <MaterialCommunityIcons name="bullhorn-outline" size={16} color={colors.secondary} />
        <Text style={[styles.noticePillText, { color: colors.secondary }]}>View latest public safety notice</Text>
        <MaterialCommunityIcons name="chevron-right" size={16} color={colors.secondary} />
      </Pressable>

      <Text style={[styles.responderAccess, { color: colors.muted }]}>
        Responder accounts are provisioned by an administrator.
      </Text>
    </View>
  );

  if (wide) {
    return (
      <SafeAreaView style={[styles.splitRoot, { backgroundColor: colors.background }]}>
        <View style={[styles.leftPane, { backgroundColor: colors.navy }]}>
          <View style={styles.leftInner}>
            <View style={styles.brandRow}>
              <View style={styles.webLogoBox}>
                <Image source={require('../../assets/sentinel-logo.jpg')} style={styles.webLogo} resizeMode="contain" />
              </View>
              <View>
                <Text style={styles.wordmark}>SENTINEL</Text>
                <Text style={styles.brandCaption}>EMERGENCY LIFELINE RESPONSE</Text>
              </View>
            </View>

            <View style={styles.heroCopy}>
              <Text style={styles.heroHeadline}>Rapid emergency response when every second counts.</Text>
              <Text style={styles.heroLead}>
                Unified citizen safety alerts, live responder dispatch, and privacy-first community mapping.
              </Text>
            </View>

            <View style={styles.highlightList}>
              {highlights.map(item => (
                <View key={item.title} style={styles.highlightItem}>
                  <View style={[styles.highlightIcon, { backgroundColor: '#FF6B3524' }]}>
                    <MaterialCommunityIcons name={item.icon} size={20} color={colors.secondary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.highlightTitle}>{item.title}</Text>
                    <Text style={styles.highlightCopy}>{item.copy}</Text>
                  </View>
                </View>
              ))}
            </View>

            <View style={styles.leftFooter}>
              <MaterialCommunityIcons name="map-marker-outline" size={15} color={colors.secondary} />
              <Text style={styles.leftFooterText}>MISAMIS OCCIDENTAL · PHILIPPINES</Text>
            </View>
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.rightPane} keyboardShouldPersistTaps="handled">
          {formContent}
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.mobileScroll, { padding: spacing.base }]}
        >
          {formContent}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  splitRoot: { flex: 1, flexDirection: 'row' },
  leftPane: { width: '46%', minWidth: 380, padding: 44, justifyContent: 'center' },
  leftInner: { maxWidth: 480, width: '100%', alignSelf: 'center', gap: 32 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  webLogoBox: {
    width: 60,
    height: 60,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  webLogo: { width: 54, height: 54 },
  wordmark: { color: '#FFFFFF', fontSize: 22, fontWeight: '900', letterSpacing: 1.5 },
  brandCaption: { color: '#C8D4DF', fontSize: 10, fontWeight: '800', letterSpacing: 1, marginTop: 3 },
  heroCopy: { gap: 10 },
  heroHeadline: { color: '#FFFFFF', fontSize: 30, lineHeight: 38, fontWeight: '800', letterSpacing: -0.6 },
  heroLead: { color: '#C8D4DF', fontSize: 14, lineHeight: 22 },
  highlightList: { gap: 18 },
  highlightItem: { flexDirection: 'row', alignItems: 'flex-start', gap: 13 },
  highlightIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  highlightTitle: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  highlightCopy: { color: '#B7C7D8', fontSize: 12, lineHeight: 18, marginTop: 2 },
  leftFooter: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#FFFFFF20' },
  leftFooterText: { color: '#D5DFE8', fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  rightPane: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 36 },
  mobileScroll: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 28 },
  formWrap: { width: '100%', maxWidth: 430, gap: 14 },
  mobileHeader: { alignItems: 'center', marginBottom: 4, gap: 8 },
  mobileLogoBox: { width: 88, height: 88, borderRadius: 22, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', elevation: 2 },
  mobileLogo: { width: 82, height: 82 },
  mobileEyebrow: { fontSize: 10, fontWeight: '800', letterSpacing: 1.1 },
  formCard: { padding: 26, borderRadius: 20 },
  heading: { fontSize: 24, fontWeight: '800', letterSpacing: -0.5 },
  subheading: { fontSize: 13, lineHeight: 19, marginTop: 5 },
  fields: { marginTop: 20 },
  dividerRow: { marginTop: 18, paddingTop: 16, borderTopWidth: 1 },
  registerBtn: { minHeight: 46, borderRadius: 12, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  registerBtnText: { fontSize: 13, fontWeight: '800' },
  noticePill: {
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  noticePillText: { fontSize: 12, fontWeight: '800' },
  responderAccess: { fontSize: 11, lineHeight: 16, textAlign: 'center', paddingHorizontal: 12 },
});
