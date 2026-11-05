import { Redirect, Stack, useSegments } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { AuthProvider, useAuth } from '../providers/AuthProvider';
import { LocationSharingProvider } from '../providers/LocationSharingProvider';
import '../lib/firebaseAnalytics';
import { CitizenPushRegistration } from '../components/CitizenPushRegistration';

function RootNavigator() {
  const { colors, isDark } = useTheme();
  const { user, loading, registrationInProgress } = useAuth();
  const segments = useSegments();
  const routeSegments: string[] = segments;
  const inAuth = routeSegments[0] === '(auth)';

  if (loading) return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }}><ActivityIndicator color={colors.primary} /></View>;
  if (!user && routeSegments[0] !== 'index' && !inAuth) return <Redirect href="/(auth)/login" />;
  if (user && inAuth && !registrationInProgress) return <Redirect href="/" />;

  return <><StatusBar style={isDark ? 'light' : 'dark'} /><Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}><Stack.Screen name="index" /><Stack.Screen name="(auth)" /><Stack.Screen name="(tabs)" /><Stack.Screen name="(responder)" /><Stack.Screen name="local-conditions" /></Stack></>;
}

export default function RootLayout() {
  return <SafeAreaProvider><AuthProvider><CitizenPushRegistration /><LocationSharingProvider><RootNavigator /></LocationSharingProvider></AuthProvider></SafeAreaProvider>;
}
