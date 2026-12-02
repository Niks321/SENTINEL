import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Link, router } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '../../components/Button';
import { BackButton } from '../../components/BackButton';
import { Card } from '../../components/Card';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SelectField, type SelectOption } from '../../components/SelectField';
import { TextField } from '../../components/TextField';
import { getAuthErrorMessage, register, type CitizenProfile } from '../../lib/authService';
import { isValidPhPhone, normalizePhPhone } from '../../lib/smsVerificationService';
import { getBarangays, getMisamisOccidentalCitiesMunicipalities, type GeographicOption } from '../../lib/geographyService';
import { MultiSelectField } from '../../components/MultiSelectField';
import { SUPPORT_NEED_OPTIONS } from '../../data/supportNeeds';
import { useAuth } from '../../providers/AuthProvider';
import { useTheme } from '../../theme';

const extensionOptions: SelectOption[] = ['', 'Jr.', 'Sr.', 'II', 'III', 'IV', 'V'].map(value => ({ label: value || 'None', value }));
type RegistrationField = 'lastName' | 'firstName' | 'municipality' | 'barangay' | 'street' | 'phone' | 'email' | 'password' | 'confirmPassword';
type RegistrationErrors = Partial<Record<RegistrationField, string>>;

function isStrongPassword(value: string) {
  return value.length >= 8 && /[A-Z]/.test(value) && /[a-z]/.test(value) && /\d/.test(value) && /[^A-Za-z0-9\s]/.test(value);
}

export default function RegisterScreen() {
  const { colors, spacing } = useTheme();
  const { configured, setRegistrationInProgress, setRegistrationEmailSent } = useAuth();
  const [lastName, setLastName] = useState('');
  const [firstName, setFirstName] = useState('');
  const [middleName, setMiddleName] = useState('');
  const [nameExtension, setNameExtension] = useState('');
  const [municipalities, setMunicipalities] = useState<GeographicOption[]>([]);
  const [municipalityCode, setMunicipalityCode] = useState('');
  const [barangays, setBarangays] = useState<GeographicOption[]>([]);
  const [barangayCode, setBarangayCode] = useState('');
  const [loadingMunicipalities, setLoadingMunicipalities] = useState(true);
  const [loadingBarangays, setLoadingBarangays] = useState(false);
  const barangayRequestId = useRef(0);
  const [locationError, setLocationError] = useState('');
  const [locationCanRetry, setLocationCanRetry] = useState(false);
  const [street, setStreet] = useState('');
  const [supportNeeds, setSupportNeeds] = useState<string[]>([]);
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<RegistrationErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const municipality = municipalities.find(item => item.code === municipalityCode)?.name ?? '';
  const barangay = barangays.find(item => item.code === barangayCode)?.name ?? '';
  const municipalityOptions = municipalities.map(item => ({ label: item.name, value: item.code }));
  const barangayOptions = barangays.map(item => ({ label: item.name, value: item.code }));

  const loadMunicipalities = async () => {
    setLoadingMunicipalities(true);
    setLocationError('');
    setLocationCanRetry(false);
    try {
      const values = await getMisamisOccidentalCitiesMunicipalities();
      if (values.length === 0) throw new Error('No live locations were returned.');
      setMunicipalities(values);
    } catch (error) {
      setMunicipalities([]);
      setLocationError(error instanceof Error ? error.message : 'Could not load cities and municipalities.');
      setLocationCanRetry(true);
    } finally {
      setLoadingMunicipalities(false);
    }
  };

  useEffect(() => {
    let active = true;
    getMisamisOccidentalCitiesMunicipalities()
      .then(values => {
        if (!active) return;
        if (values.length === 0) throw new Error('No live locations were returned.');
        setMunicipalities(values);
      })
      .catch(error => {
        if (!active) return;
        setMunicipalities([]);
        setLocationError(error instanceof Error ? error.message : 'Could not load cities and municipalities.');
        setLocationCanRetry(true);
      })
      .finally(() => { if (active) setLoadingMunicipalities(false); });
    return () => { active = false; };
  }, []);

  const chooseMunicipality = async (code: string) => {
    const requestId = ++barangayRequestId.current;
    setMunicipalityCode(code);
    setBarangays([]);
    setBarangayCode('');
    setLocationError('');
    setLocationCanRetry(false);
    setLoadingBarangays(true);
    setLocationError('');
    try {
      const values = await getBarangays(code);
      if (requestId !== barangayRequestId.current) return;
      setBarangays(values);
      if (values.length === 0) {
        setLocationError('No barangays were returned for this city or municipality. Tap retry to load the list again.');
        setLocationCanRetry(true);
      }
    } catch (error) {
      if (requestId !== barangayRequestId.current) return;
      setLocationError(error instanceof Error ? error.message : 'Could not load barangays.');
      setLocationCanRetry(true);
    } finally {
      if (requestId === barangayRequestId.current) setLoadingBarangays(false);
    }
  };

  const updateEmail = (value: string) => {
    setEmail(value);
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())) {
      setFieldErrors(current => ({ ...current, email: undefined }));
    }
  };

  const submit = async () => {
    const emailValue = email.trim().toLowerCase();
    const errors: RegistrationErrors = {};
    if (!lastName.trim()) errors.lastName = 'This field is required.';
    if (!firstName.trim()) errors.firstName = 'This field is required.';
    if (!municipality) errors.municipality = 'Select a city or municipality.';
    if (!barangay) errors.barangay = 'Select a barangay.';
    if (!street.trim()) errors.street = 'This field is required.';
    if (phone.trim() && !isValidPhPhone(phone)) errors.phone = 'Enter a valid 10-digit mobile number starting with 9.';
    if (!emailValue) errors.email = 'This field is required.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailValue)) errors.email = 'Enter a valid email address.';
    if (!password) errors.password = 'This field is required.';
    else if (!isStrongPassword(password)) errors.password = 'Use 8 or more characters with uppercase and lowercase letters, a number, and a special character.';
    if (!confirmPassword) errors.confirmPassword = 'This field is required.';
    else if (password !== confirmPassword) errors.confirmPassword = 'Passwords do not match.';
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    const fullName = [firstName, middleName, lastName, nameExtension].map(value => value.trim()).filter(Boolean).join(' ');
    const profile: CitizenProfile = {
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      middleName: middleName.trim(),
      nameExtension: nameExtension.trim(),
      fullName,
      email: emailValue,
      phone: phone.trim() ? normalizePhPhone(phone) : '',
      street: street.trim(),
      barangay,
      municipality,
      address: `${street.trim()}, Barangay ${barangay}, ${municipality}, Misamis Occidental, Philippines`,
      supportNeeds,
    };

    setSubmitting(true);
    setSubmitError('');
    setRegistrationInProgress(true);
    try {
      const result = await register(profile, password);
      setRegistrationEmailSent(result.verificationEmailSent);
      router.replace('/(auth)/verify-email');
    } catch (error) {
      setSubmitError(getAuthErrorMessage(error));
    } finally {
      setRegistrationInProgress(false);
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: spacing.base, paddingBottom: 24 }}>
            <BackButton onPress={() => router.replace('/(auth)/login')} />
          <ScreenHeader title="Create account" subtitle="Register in Misamis Occidental" />
          <Card style={styles.formCard}>
            <Text style={[styles.section, { color: colors.text }]}>Personal details</Text>
            <TextField label="Last name" placeholder="Last name" autoCapitalize="words" autoComplete="family-name" value={lastName} error={fieldErrors.lastName} onChangeText={value => { setLastName(value); if (value.trim()) setFieldErrors(current => ({ ...current, lastName: undefined })); }} />
            <TextField label="First name" placeholder="First name" autoCapitalize="words" autoComplete="given-name" value={firstName} error={fieldErrors.firstName} onChangeText={value => { setFirstName(value); if (value.trim()) setFieldErrors(current => ({ ...current, firstName: undefined })); }} />
            <View style={styles.nameRow}>
              <View style={styles.middleName}><TextField label="MI / Middle name" placeholder="Optional" autoCapitalize="words" value={middleName} onChangeText={setMiddleName} /></View>
              <View style={styles.extension}><SelectField label="Ext." placeholder="None" value={nameExtension} options={extensionOptions} onSelect={setNameExtension} /></View>
            </View>

            <Text style={[styles.section, styles.sectionSpaced, { color: colors.text }]}>Address</Text>
            <SelectField
              label="City / Municipality"
              placeholder="Select a city or municipality"
              value={municipalityCode}
              error={fieldErrors.municipality}
              options={municipalityOptions}
              onSelect={code => { setFieldErrors(current => ({ ...current, municipality: undefined, barangay: undefined })); void chooseMunicipality(code); }}
              loading={loadingMunicipalities}
              searchable
              hint={loadingMunicipalities ? 'Loading Misamis Occidental locations…' : undefined}
            />
            <SelectField
              label="Barangay"
              placeholder={municipalityCode ? 'Select a barangay' : 'Choose city / municipality first'}
              value={barangayCode}
              error={fieldErrors.barangay}
              options={barangayOptions}
              onSelect={code => { setBarangayCode(code); if (code) setFieldErrors(current => ({ ...current, barangay: undefined })); }}
              disabled={!municipalityCode || loadingBarangays}
              loading={loadingBarangays}
              searchable
              hint={municipalityCode && !loadingBarangays && !barangayOptions.length ? 'No barangays loaded. Tap the retry icon below.' : undefined}
            />
            {locationError ? <View style={styles.locationRetry}>
              <Text style={{ color: colors.muted, fontSize: 12, flex: 1 }}>{locationError}{locationCanRetry ? ' Tap to retry.' : ''}</Text>
              {locationCanRetry ? <Pressable accessibilityRole="button" accessibilityLabel="Retry loading address list" onPress={() => municipalityCode ? void chooseMunicipality(municipalityCode) : void loadMunicipalities()} hitSlop={8}>
                <MaterialCommunityIcons name="refresh" size={20} color={colors.primary} />
              </Pressable> : null}
            </View> : null}
            <TextField label="Street" placeholder="House number, street, or sitio" autoCapitalize="words" value={street} error={fieldErrors.street} onChangeText={value => { setStreet(value); if (value.trim()) setFieldErrors(current => ({ ...current, street: undefined })); }} />

            <MultiSelectField
              label="Emergency assistance needs"
              placeholder="Choose assistance needs"
              hint="Optional. Choose “No” or select any that apply to you or someone in your household."
              options={SUPPORT_NEED_OPTIONS.map(option => ({ label: option, value: option }))}
              value={supportNeeds}
              onChange={setSupportNeeds}
            />
            <View style={[styles.privacyNote, { backgroundColor: colors.surfaceAlt }]}><MaterialCommunityIcons name="lock-outline" size={15} color={colors.muted} /><Text style={[styles.privacyText, { color: colors.muted }]}>This is private profile information for emergency planning. You can leave it blank or change it later in Edit Profile.</Text></View>

            <Text style={[styles.section, styles.sectionSpaced, { color: colors.text }]}>Mobile number (optional)</Text>
            <TextField
              label="Philippine mobile number"
              prefix="+63"
              placeholder="9171234567"
              keyboardType="phone-pad"
              maxLength={10}
              value={phone}
              error={fieldErrors.phone}
              onChangeText={value => {
                const digits = value.replace(/\D/g, '').slice(0, 10);
                setPhone(digits);
                if (!digits || isValidPhPhone(digits)) {
                  setFieldErrors(current => ({ ...current, phone: undefined }));
                }
              }}
            />

            <Text style={[styles.section, styles.sectionSpaced, { color: colors.text }]}>Account</Text>
            <TextField label="Email address" placeholder="name@example.com" keyboardType="email-address" autoCapitalize="none" autoComplete="email" value={email} error={fieldErrors.email} onChangeText={updateEmail} />
            <View style={[styles.privacyNote, { backgroundColor: colors.blueSurface }]}>
              <MaterialCommunityIcons name="email-check-outline" size={16} color={colors.primary} />
              <Text style={[styles.privacyText, { color: colors.text }]}>
                We’ll email you a verification link after registration. Open it to confirm your email address.
              </Text>
            </View>
            <TextField label="Password" placeholder="Create a strong password" autoComplete="new-password" secureToggle value={password} error={fieldErrors.password} onChangeText={value => { setPassword(value); if (isStrongPassword(value)) setFieldErrors(current => ({ ...current, password: undefined })); if (confirmPassword && value === confirmPassword) setFieldErrors(current => ({ ...current, confirmPassword: undefined })); }} />
            <Text style={[styles.passwordHint, { color: colors.muted }]}>Use 8 or more characters with uppercase and lowercase letters, a number, and a special character.</Text>
            <TextField label="Confirm password" placeholder="Re-enter your password" autoComplete="new-password" secureToggle value={confirmPassword} error={fieldErrors.confirmPassword} onChangeText={value => { setConfirmPassword(value); if (value && value === password) setFieldErrors(current => ({ ...current, confirmPassword: undefined })); }} />
            {!configured && <Text style={{ color: colors.danger, fontSize: 12, lineHeight: 18, marginBottom: 12 }}>Account creation is temporarily unavailable. Please try again later.</Text>}
            {submitError ? (
              <View style={[styles.submitErrorBox, { backgroundColor: colors.dangerSurface, borderColor: colors.danger }]}>
                <MaterialCommunityIcons name="alert-circle-outline" size={18} color={colors.danger} />
                <Text style={[styles.submitErrorText, { color: colors.text }]}>{submitError}</Text>
              </View>
            ) : null}
            <Button
              title={submitting ? 'Creating account...' : 'Register'}
              onPress={() => void submit()}
              loading={submitting}
              disabled={!configured || submitting}
              style={{ marginTop: 2 }}
            />
          </Card>
          <Link href="/(auth)/login" asChild><Text style={StyleSheet.flatten([styles.link, { color: colors.primary }])}>Already have an account? Sign in</Text></Link>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  formCard: { padding: 18 },
  section: { fontSize: 14, fontWeight: '700', marginBottom: 14 },
  sectionSpaced: { marginTop: 4 },
  passwordHint: { fontSize: 11, lineHeight: 16, marginTop: -7, marginBottom: 12 },
  nameRow: { flexDirection: 'row', gap: 12 },
  middleName: { flex: 1 },
  extension: { width: 108 },
  privacyNote: { flexDirection: 'row', alignItems: 'flex-start', gap: 7, borderRadius: 9, padding: 9, marginBottom: 12 },
  privacyText: { flex: 1, fontSize: 10, lineHeight: 15 },
  locationRetry: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: -8, marginBottom: 8 },
  smsVerifyBox: { marginTop: -4, marginBottom: 14, gap: 6 },
  smsNoticeText: { fontSize: 12, lineHeight: 17, fontWeight: '600', marginTop: 4 },
  smsErrorText: { fontSize: 12, lineHeight: 17, marginTop: 4 },
  smsVerifiedPill: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, marginBottom: 14 },
  submitErrorBox: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 10, padding: 10, marginBottom: 12 },
  submitErrorText: { flex: 1, fontSize: 12, lineHeight: 17 },
  link: { fontSize: 14, textAlign: 'center', fontWeight: '600', padding: 14 },
});
