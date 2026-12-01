import { Redirect, Stack, useSegments } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { useAuth } from '../../providers/AuthProvider';
import { useTheme } from '../../theme';
export default function AuthLayout() { const { user, loading, registrationInProgress } = useAuth(); const { colors } = useTheme(); const segments = useSegments(); const viewingVerification = segments[segments.length - 1] === 'verify-email' || segments[segments.length - 1] === 'verify-phone'; if (loading) return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }}><ActivityIndicator color={colors.primary} /></View>; if (user && !registrationInProgress && !viewingVerification) return <Redirect href="/" />; return <Stack screenOptions={{ headerShown: false }} />; }
