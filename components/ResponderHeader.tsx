import { Alert, Pressable, StyleSheet, Text } from 'react-native';
import { router } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { signOut } from 'firebase/auth';
import { ScreenHeader } from './ScreenHeader';
import { auth } from '../lib/firebaseAuth';
import { useTheme } from '../theme';

export function ResponderHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return <ScreenHeader eyebrow="RESPONSE DESK" title={title} subtitle={subtitle} right={<ResponderSignOutButton />} />;
}

export function ResponderSignOutButton({ showLabel = false }: { showLabel?: boolean }) {
  const { colors } = useTheme();
  const exit = () => Alert.alert('Sign out of response portal?', 'Your session will end on this device.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Sign out', style: 'destructive', onPress: () => { void signOut(auth!).then(() => router.replace('/(auth)/login')); } },
  ]);
  return <Pressable accessibilityRole="button" accessibilityLabel="Sign out" onPress={exit} style={({ pressed }) => [styles.signOut, { backgroundColor: colors.surface, borderColor: colors.border, opacity: pressed ? 0.75 : 1 }, showLabel && styles.signOutLabeled]}>
    <MaterialCommunityIcons name="logout" size={19} color={colors.primary} />
    {showLabel && <Text style={[styles.signOutText, { color: colors.primary }]}>Sign out</Text>}
  </Pressable>;
}

const styles = StyleSheet.create({
  signOut: { width: 44, height: 44, borderRadius: 13, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  signOutLabeled: { width: 'auto', minWidth: 112, paddingHorizontal: 13, flexDirection: 'row', gap: 8 },
  signOutText: { fontSize: 12, fontWeight: '800' },
});
