import { Redirect, Tabs } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../theme';
import { ActivityIndicator, View } from 'react-native';
import { useAuth } from '../../providers/AuthProvider';

const icons: Record<string, keyof typeof MaterialCommunityIcons.glyphMap> = {
  index: 'view-dashboard-outline',
  map: 'map-outline',
  weather: 'weather-partly-rainy',
  communication: 'phone-alert-outline',
  messages: 'message-text-outline',
  profile: 'account-outline',
};

export default function TabsLayout() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { user, loading, responderAuthorized } = useAuth();
  if (loading) return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }}><ActivityIndicator color={colors.primary} /></View>;
  if (!user) return <Redirect href="/(auth)/login" />;
  if (responderAuthorized) return <Redirect href="/(responder)" />;
  return (
    <Tabs screenOptions={({ route }) => ({
      headerShown: false,
      tabBarActiveTintColor: colors.navy,
      tabBarInactiveTintColor: colors.navyMuted,
      tabBarActiveBackgroundColor: colors.secondary,
      tabBarStyle: {
        backgroundColor: colors.navy,
        borderTopColor: colors.navy,
        height: 68 + insets.bottom,
        paddingTop: 6,
        paddingBottom: Math.max(insets.bottom, 8),
        borderTopWidth: 0,
        elevation: 12,
        shadowColor: '#16324F',
        shadowOpacity: 0.12,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: -4 },
      },
      tabBarItemStyle: { marginHorizontal: 4, marginVertical: 4, borderRadius: 14 },
      tabBarLabelStyle: { fontSize: 11, fontWeight: '700', marginTop: 2 },
      tabBarIcon: ({ color, size }) => <MaterialCommunityIcons name={icons[route.name] ?? 'circle-outline'} color={typeof color === 'string' ? color : colors.primary} size={size + 1} />,
    })}>
      <Tabs.Screen name="index" options={{ title: 'Dashboard' }} />
      <Tabs.Screen name="map" options={{ title: 'Map' }} />
      <Tabs.Screen name="weather" options={{ title: 'Weather' }} />
      <Tabs.Screen name="communication" options={{ title: 'Help' }} />
      <Tabs.Screen name="messages" options={{ href: null }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
    </Tabs>
  );
}
