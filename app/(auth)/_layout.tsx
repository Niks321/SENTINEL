import { Redirect, Stack, useSegments } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { useAuth } from '../../providers/AuthProvider';
import { useTheme } from '../../theme';
export default function AuthLayout() { const { user, loading, registrationInProgress } = useAuth(); const { colors } = useTheme(); const segments = useSegments(); const viewingEmailVerification = segments[segments.length - 1] === 'verify-email'; if (loading) return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }}><ActivityIndicator color={colors.primary} /></View>; if (user && !registrationInProgress && !viewingEmailVerification) return <Redirect href="/" />; return <Stack screenOptions={{ headerShown: false }} />; }
