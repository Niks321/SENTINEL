import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '../components/Button';
import { BackButton } from '../components/BackButton';
import { Card } from '../components/Card';
import { IconTile } from '../components/IconTile';
import { ScreenHeader } from '../components/ScreenHeader';
import { SupportNeedsOptions } from '../components/SupportNeedsOptions';
import { TextField } from '../components/TextField';
import { getAuthErrorMessage, getCitizenProfile, saveCitizenProfile, type CitizenProfile } from '../lib/authService';
import { useAuth } from '../providers/AuthProvider';
import { useTheme } from '../theme';

export default function EditProfileScreen() {
  const { colors, spacing } = useTheme();
  const { user, loading: authLoading } = useAuth();
  const [profile, setProfile] = useState<CitizenProfile>({ fullName: '', firstName: '', lastName: '', middleName: '', nameExtension: '', email: '', phone: '', address: '', municipality: '', barangay: '', street: '', supportNeeds: [] });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    getCitizenProfile(user).then(setProfile).catch(error => Alert.alert('Profile unavailable', getAuthErrorMessage(error))).finally(() => setLoading(false));
  }, [user]);

  const update = (field: keyof CitizenProfile, value: string | string[]) => setProfile(current => ({ ...current, [field]: value }));
  const save = async () => {
    if (!user) return;
    if (!profile.fullName.trim() || !profile.phone.trim() || !profile.address.trim()) { Alert.alert('Missing details', 'Name, phone number, and address are required.'); return; }
    setSaving(true);
    try { await saveCitizenProfile(user, profile); Alert.alert('Profile updated', 'Your changes have been saved.'); router.back(); }
    catch (error) { Alert.alert('Unable to save profile', getAuthErrorMessage(error)); }
    finally { setSaving(false); }
  };

  if (authLoading) return <SafeAreaView style={{ flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={colors.primary} /></SafeAreaView>;
  if (!user) return <Redirect href="/(auth)/login" />;

  return <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}><ScrollView contentContainerStyle={{ padding: spacing.base }}>
    <BackButton label="Profile" onPress={() => router.replace('/(tabs)/profile')} />
    <ScreenHeader title="Edit profile" />
    {loading ? <Card><ActivityIndicator color={colors.primary} /></Card> : <>
      <Card>
        <TextField label="Last name" value={profile.lastName} onChangeText={value => update('lastName', value)} autoCapitalize="words" autoComplete="family-name" />
        <TextField label="First name" value={profile.firstName} onChangeText={value => update('firstName', value)} autoCapitalize="words" autoComplete="given-name" />
        <TextField label="MI / Middle name" value={profile.middleName} onChangeText={value => update('middleName', value)} autoCapitalize="words" />
        <TextField label="Extension" value={profile.nameExtension} onChangeText={value => update('nameExtension', value)} placeholder="Jr., Sr., III" />
        <TextField label="Email address" value={profile.email || user.email || ''} editable={false} autoCapitalize="none" />
        <TextField label="Phone number" value={profile.phone} onChangeText={value => update('phone', value)} keyboardType="phone-pad" />
        <TextField label="City / Municipality" value={profile.municipality} onChangeText={value => update('municipality', value)} autoCapitalize="words" />
        <TextField label="Barangay" value={profile.barangay} onChangeText={value => update('barangay', value)} autoCapitalize="words" />
        <TextField label="Street" value={profile.street} onChangeText={value => update('street', value)} autoComplete="street-address" />
      </Card>
      <Card style={{ marginTop: 12 }}>
        <View style={styles.supportHeading}><IconTile name="account-heart-outline" color={colors.primary} backgroundColor={colors.blueSurface} /><View style={{ flex: 1 }}><Text style={[styles.supportTitle, { color: colors.text }]}>Emergency assistance needs</Text><Text style={[styles.supportHint, { color: colors.muted }]}>Optional. Select any that apply to you or your household.</Text></View></View>
        <View style={[styles.privacyNote, { backgroundColor: colors.surfaceAlt }]}><MaterialCommunityIcons name="lock-outline" size={15} color={colors.muted} /><Text style={[styles.privacyText, { color: colors.muted }]}>Saved to your profile only. SENTINEL will not automatically send a request for help.</Text></View>
        <View style={{ marginTop: 12 }}><SupportNeedsOptions value={profile.supportNeeds ?? []} onChange={value => update('supportNeeds', value)} /></View>
      </Card>
      <Button title={saving ? 'Saving…' : 'Save changes'} onPress={() => void save()} loading={saving} style={{ marginTop: 16 }} />
    </>}
  </ScrollView></SafeAreaView>;
}

const styles = StyleSheet.create({
  supportHeading: { flexDirection: 'row', alignItems: 'center', gap: 10 }, supportTitle: { fontSize: 14, fontWeight: '800' }, supportHint: { fontSize: 11, lineHeight: 16, marginTop: 3 },
  privacyNote: { flexDirection: 'row', alignItems: 'flex-start', gap: 7, borderRadius: 9, padding: 9, marginTop: 14 }, privacyText: { flex: 1, fontSize: 10, lineHeight: 15 },
});
