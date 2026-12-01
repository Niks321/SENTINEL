import { Redirect, Stack, useSegments } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { AuthProvider, useAuth } from '../providers/AuthProvider';
import { LocationSharingProvider } from '../providers/LocationSharingProvider';
import '../lib/firebaseAnalytics';
import { CitizenPushRegistration } from '../components/CitizenPushRegistration';
import { SplashAnimation } from '../components/SplashAnimation';

function RootNavigator() {
  const { colors, isDark } = useTheme();
  const { user, loading, registrationInProgress } = useAuth();
  const segments = useSegments();
  const routeSegments: string[] = segments;
  const inAuth = routeSegments[0] === '(auth)';
  const viewingVerification = inAuth && (routeSegments[1] === 'verify-email' || routeSegments[1] === 'verify-phone');
  const viewingPublicNotices = routeSegments[0] === 'notifications';

  if (loading) return <><View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }}><ActivityIndicator color={colors.primary} /></View><SplashAnimation ready={false} /></>;
  if (!user && routeSegments[0] !== 'index' && !inAuth && !viewingPublicNotices) return <><Redirect href="/(auth)/login" /><SplashAnimation ready={!loading} /></>;
  if (user && inAuth && !registrationInProgress && !viewingVerification) return <><Redirect href="/" /><SplashAnimation ready={!loading} /></>;

  return <><StatusBar style={isDark ? 'light' : 'dark'} /><Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}><Stack.Screen name="index" /><Stack.Screen name="(auth)" /><Stack.Screen name="(tabs)" /><Stack.Screen name="(responder)" /><Stack.Screen name="local-conditions" /><Stack.Screen name="notifications" /></Stack><SplashAnimation ready={!loading} /></>;
}

export default function RootLayout() {
  return <SafeAreaProvider><AuthProvider><CitizenPushRegistration /><LocationSharingProvider><RootNavigator /></LocationSharingProvider></AuthProvider></SafeAreaProvider>;
}
