import { ActivityIndicator, View } from 'react-native';
import { Redirect } from 'expo-router';
import { resolvePortalRole } from '../lib/portalAccess';
import { useAuth } from '../providers/AuthProvider';
import { useTheme } from '../theme';

export default function Index() {
  const { user, loading, responderAuthorized } = useAuth();
  const { colors } = useTheme();

  if (loading) {
    return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }}>
      <ActivityIndicator color={colors.primary} />
    </View>;
  }

  if (!user) return <Redirect href="/(auth)/login" />;
  return <Redirect href={resolvePortalRole(responderAuthorized) === 'responder' ? '/(responder)' : '/(tabs)'} />;
}
