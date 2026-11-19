import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { router } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SectionTitle } from '../../components/SectionTitle';
import { ScrollHint, useScrollHint } from '../../components/ScrollHint';
import { getAuthErrorMessage, getCitizenProfile, logout, type CitizenProfile } from '../../lib/authService';
import { useAuth } from '../../providers/AuthProvider';
import { useLocationSharing } from '../../providers/LocationSharingProvider';
import { useTheme } from '../../theme';

function DetailRow({ icon, label, value }: { icon: keyof typeof MaterialCommunityIcons.glyphMap; label: string; value: string }) {
  const { colors } = useTheme();
  return <View style={styles.detailRow}>
    <View style={[styles.detailIcon, { backgroundColor: colors.surfaceAlt }]}><MaterialCommunityIcons name={icon} size={17} color={colors.primary} /></View>
    <View style={{ flex: 1 }}><Text style={[styles.detailLabel, { color: colors.muted }]}>{label}</Text><Text style={[styles.detailValue, { color: colors.text }]}>{value || 'Not provided'}</Text></View>
  </View>;
}

function getDisplayAddress(profile: CitizenProfile | null) {
  if (!profile) return '';
  const street = profile.street?.trim();
  const barangay = profile.barangay?.trim();
  const municipality = profile.municipality?.trim();
  // The legacy `address` field stores a pre-composed full address. Once any
  // structured dropdown field exists, use only those fields to avoid showing
  // the full address and its individual parts together.
  if (street || barangay || municipality) {
    const structuredParts = [
      street,
      barangay ? `Barangay ${barangay.replace(/^barangay\s+/i, '')}` : undefined,
      municipality,
      'Misamis Occidental',
    ].filter((part): part is string => Boolean(part));
    return structuredParts.filter((part, index, parts) =>
      parts.findIndex(value => value.toLocaleLowerCase() === part.toLocaleLowerCase()) === index,
    ).join(', ');
  }

  const segments = (profile.address ?? '').split(',').map(part => part.trim()).filter(Boolean);
  const uniqueSegments = segments.filter((part, index) => segments.findIndex(value => value.toLocaleLowerCase() === part.toLocaleLowerCase()) === index);
  if (!uniqueSegments.some(part => part.toLocaleLowerCase() === 'misamis occidental')) uniqueSegments.push('Misamis Occidental');
  return uniqueSegments.join(', ');
}

export default function ProfileScreen() {
  const { colors, spacing } = useTheme();
  const scrollHint = useScrollHint();
  const { user, emailVerified } = useAuth();
  const locationSharing = useLocationSharing();
  const [profile, setProfile] = useState<CitizenProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    if (!user) return;
    getCitizenProfile(user).then(setProfile).catch(error => Alert.alert('Profile unavailable', getAuthErrorMessage(error))).finally(() => setLoading(false));
  }, [user]);

  const signOutUser = async () => {
    setSigningOut(true);
    try { await logout(); router.replace('/(auth)/login'); }
    catch (error) { Alert.alert('Unable to sign out', getAuthErrorMessage(error)); }
    finally { setSigningOut(false); }
  };

  const toggleLocationSharing = async (enabled: boolean) => {
    try {
      if (enabled) await locationSharing.enable();
      else await locationSharing.disable();
    } catch (error) {
      Alert.alert('Location sharing unavailable', error instanceof Error ? error.message : 'Check location permission and try again.');
    }
  };

  const supportNeeds = profile?.supportNeeds ?? [];
  const address = getDisplayAddress(profile);

  return <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}><ScrollView contentContainerStyle={{ padding: spacing.base, paddingBottom: 48 }} onLayout={scrollHint.onLayout} onContentSizeChange={scrollHint.onContentSizeChange} onScroll={scrollHint.onScroll} scrollEventThrottle={scrollHint.scrollEventThrottle}>
    <ScreenHeader title="Citizen profile" subtitle="Personal and emergency assistance details" />
    <Card style={[styles.identityCard, { backgroundColor: colors.navy, borderColor: colors.navy }]}>
      <View style={styles.identityHeader}>
        <View style={[styles.identityAvatar, { backgroundColor: '#FFFFFF1C' }]}><MaterialCommunityIcons name="account-outline" size={27} color="#FFFFFF" /></View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.accountLabel, { color: '#C4D8D2' }]}>REGISTERED CITIZEN</Text>
          <Text style={[styles.name, { color: '#FFFFFF' }]}>{profile?.fullName ?? user?.displayName ?? 'Citizen account'}</Text>
          <Text style={[styles.email, { color: '#C4D8D2' }]}>{profile?.email ?? user?.email ?? ''}</Text>
        </View>
        <MaterialCommunityIcons name="check-decagram" size={22} color={colors.secondary} />
      </View>
    </Card>

    {!emailVerified && <Card style={{ marginTop: 14, borderColor: colors.primary, borderWidth: 1 }}>
      <Text style={[styles.sharingTitle, { color: colors.text }]}>Verify your email address</Text>
      <Text style={[styles.sharingCopy, { color: colors.muted, marginTop: 5 }]}>Verification protects responder access for this account. We’ll send a verification link to your email.</Text>
      <Button title="Verify email" variant="outline" onPress={() => router.push('/(auth)/verify-email')} style={{ marginTop: 12 }} icon={<MaterialCommunityIcons name="email-check-outline" size={18} color={colors.primary} />} />
    </Card>}

    <SectionTitle title="Contact information" />
    <Card style={styles.detailsCard}>
      {loading ? <ActivityIndicator color={colors.primary} /> : <>
        <DetailRow icon="phone-outline" label="Phone number" value={profile?.phone ?? ''} />
        <View style={[styles.separator, { backgroundColor: colors.border }]} />
        <DetailRow icon="map-marker-outline" label="Home address" value={address} />
      </>}
    </Card>

    <SectionTitle title="Responder location sharing" />
    <Card style={styles.sharingCard}>
      <View style={[styles.detailIcon, { backgroundColor: colors.blueSurface }]}><MaterialCommunityIcons name="crosshairs-gps" size={18} color={colors.primary} /></View>
      <View style={{ flex: 1 }}><Text style={[styles.sharingTitle, { color: colors.text }]}>Share my live location</Text><Text style={[styles.sharingCopy, { color: colors.muted }]}>When enabled, your location is shared with authorized responders only while SENTINEL is open. It is not emergency dispatch.</Text></View>
      <Switch accessibilityLabel="Share my live location with responders" value={locationSharing.enabled} disabled={!locationSharing.ready} onValueChange={value => void toggleLocationSharing(value)} trackColor={{ false: colors.border, true: colors.primary }} />
    </Card>

    <SectionTitle title="Emergency assistance" action={<MaterialCommunityIcons name="account-heart-outline" size={20} color={colors.primary} />} />
    <Card>
      <Text style={[styles.assistanceCaption, { color: colors.muted }]}>Information you chose to share for emergency planning.</Text>
      {loading ? <ActivityIndicator color={colors.primary} style={{ marginTop: 12 }} /> : supportNeeds.length ? <View style={styles.needsList}>{supportNeeds.map((item, index) => <View key={item} style={[styles.needRow, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]}><MaterialCommunityIcons name="check" size={16} color={colors.primary} /><Text style={[styles.needText, { color: colors.text }]}>{item}</Text></View>)}</View> : <Text style={[styles.none, { color: colors.muted }]}>No assistance needs added.</Text>}
      <View style={[styles.privacyNote, { borderTopColor: colors.border }]}><MaterialCommunityIcons name="lock-outline" size={15} color={colors.muted} /><Text style={[styles.privacyText, { color: colors.muted }]}>These details stay in your profile. No help request is sent automatically.</Text></View>
    </Card>

    <Button title="Edit profile" variant="outline" onPress={() => router.push('/edit-profile')} style={{ marginTop: 18 }} icon={<MaterialCommunityIcons name="account-edit-outline" size={18} color={colors.primary} />} />
    <Button title={signingOut ? 'Signing out...' : 'Sign out'} variant="outline" onPress={() => void signOutUser()} loading={signingOut} style={{ marginTop: 10, borderColor: colors.danger }} icon={<MaterialCommunityIcons name="logout" size={18} color={colors.danger} />} />
  </ScrollView><ScrollHint visible={scrollHint.visible} /></SafeAreaView>;
}

const styles = StyleSheet.create({
  identityCard: { padding: 0, borderRadius: 23 }, identityHeader: { minHeight: 112, padding: 20, flexDirection: 'row', alignItems: 'center', gap: 14 }, identityAvatar: { width: 58, height: 58, borderRadius: 20, alignItems: 'center', justifyContent: 'center' }, accountLabel: { fontSize: 9, fontWeight: '800', letterSpacing: 1, marginBottom: 5 }, name: { fontSize: 18, fontWeight: '800' }, email: { fontSize: 12, marginTop: 5 }, detailsCard: { paddingVertical: 5 }, detailRow: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: 11 }, detailIcon: { width: 34, height: 34, borderRadius: 8, alignItems: 'center', justifyContent: 'center' }, detailLabel: { fontSize: 12, fontWeight: '600' }, detailValue: { fontSize: 14, lineHeight: 20, fontWeight: '500', marginTop: 3 }, separator: { height: StyleSheet.hairlineWidth, marginHorizontal: 0 },
  sharingCard: { flexDirection: 'row', alignItems: 'center', gap: 10 }, sharingTitle: { fontSize: 13, fontWeight: '700' }, sharingCopy: { fontSize: 11, lineHeight: 16, marginTop: 4 },
  assistanceCaption: { fontSize: 13, lineHeight: 19 }, needsList: { marginTop: 10 }, needRow: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 8 }, needText: { flex: 1, fontSize: 14, lineHeight: 20 }, none: { fontSize: 13, marginTop: 12 }, privacyNote: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, borderTopWidth: 1, marginTop: 14, paddingTop: 12 }, privacyText: { flex: 1, fontSize: 12, lineHeight: 18 },
});
