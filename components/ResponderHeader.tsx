import { Alert, Pressable } from 'react-native';
import { router } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { signOut } from 'firebase/auth';
import { ScreenHeader } from './ScreenHeader';
import { auth } from '../lib/firebaseAuth';
import { useTheme } from '../theme';

export function ResponderHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  const { colors } = useTheme();
  const exit = () => Alert.alert('Sign out of response portal?', 'Your session will end on this device.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Sign out', style: 'destructive', onPress: () => { void signOut(auth!).then(() => router.replace('/responder-login')); } },
  ]);
  return <ScreenHeader title={title} subtitle={subtitle} right={<Pressable accessibilityRole="button" accessibilityLabel="Sign out" onPress={exit} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}><MaterialCommunityIcons name="logout" size={20} color={colors.primary} /></Pressable>} />;
}
