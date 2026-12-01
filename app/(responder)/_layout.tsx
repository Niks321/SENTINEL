import { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Redirect, router, Slot, Tabs, useSegments } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../providers/AuthProvider';
import { useTheme } from '../../theme';
import { ResponderDataProvider } from '../../hooks/useResponderData';
import { ResponderSignOutButton } from '../../components/ResponderHeader';

type NavRouteId =
  | 'overview'
  | 'map'
  | 'weather'
  | 'reports'
  | 'assessment'
  | 'users'
  | 'broadcasts'
  | 'evacuation-overview'
  | 'evacuation-people';

type SubPage = {
  id: NavRouteId;
  title: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  href:
    | '/(responder)'
    | '/(responder)/map'
    | '/(responder)/weather'
    | '/(responder)/reports'
    | '/(responder)/assessment'
    | '/(responder)/users'
    | '/(responder)/communication/broadcasts'
    | '/(responder)/evacuation'
    | '/(responder)/evacuation/people';
};

type NavGroup = {
  id: string;
  title: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  children: SubPage[];
};

const navGroups: NavGroup[] = [
  {
    id: 'operations',
    title: 'Operations',
    icon: 'view-dashboard-outline',
    children: [
      { id: 'overview', title: 'Overview', icon: 'view-dashboard-outline', href: '/(responder)' },
      { id: 'map', title: 'Operations map', icon: 'map-outline', href: '/(responder)/map' },
      { id: 'weather', title: 'Weather & hazards', icon: 'weather-partly-rainy', href: '/(responder)/weather' },
      { id: 'reports', title: 'Reports', icon: 'file-document-multiple-outline', href: '/(responder)/reports' },
      { id: 'assessment', title: 'Incident assessment', icon: 'clipboard-pulse-outline', href: '/(responder)/assessment' },
    ],
  },
  {
    id: 'response',
    title: 'Response network',
    icon: 'radio-tower',
    children: [
      { id: 'users', title: 'Citizens', icon: 'account-group-outline', href: '/(responder)/users' },
      { id: 'broadcasts', title: 'Broadcasts', icon: 'bullhorn-outline', href: '/(responder)/communication/broadcasts' },
    ],
  },
  {
    id: 'evacuation',
    title: 'Evacuation planning',
    icon: 'account-arrow-right-outline',
    children: [
      { id: 'evacuation-overview', title: 'Evacuation overview', icon: 'view-dashboard-outline', href: '/(responder)/evacuation' },
      { id: 'evacuation-people', title: 'People & routes', icon: 'account-group-outline', href: '/(responder)/evacuation/people' },
    ],
  },
];

const mobileQuickLinks: SubPage[] = [
  { id: 'weather', title: 'Weather', icon: 'weather-partly-rainy', href: '/(responder)/weather' },
  { id: 'evacuation-overview', title: 'Evacuation', icon: 'account-arrow-right-outline', href: '/(responder)/evacuation' },
  { id: 'evacuation-people', title: 'People & routes', icon: 'account-group-outline', href: '/(responder)/evacuation/people' },
  { id: 'assessment', title: 'Assessment', icon: 'clipboard-pulse-outline', href: '/(responder)/assessment' },
];

const tabIcons: Record<string, keyof typeof MaterialCommunityIcons.glyphMap> = {
  index: 'view-dashboard-outline',
  map: 'map-outline',
  users: 'account-group-outline',
  communication: 'bullhorn-outline',
  reports: 'file-document-multiple-outline',
};

function resolveActiveRouteId(segments: string[]): NavRouteId {
  const responderIndex = segments.indexOf('(responder)');
  const sub = responderIndex >= 0 ? segments.slice(responderIndex + 1) : segments;
  const first = sub[0] || 'index';
  const second = sub[1] || '';

  if (first === 'evacuation') {
    if (second === 'people') return 'evacuation-people';
    return 'evacuation-overview';
  }
  if (first === 'communication') {
    return 'broadcasts';
  }
  if (first === 'map') return 'map';
  if (first === 'weather') return 'weather';
  if (first === 'reports') return 'reports';
  if (first === 'assessment') return 'assessment';
  if (first === 'users') return 'users';
  return 'overview';
}

export default function ResponderLayout() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { user, responderAuthorized } = useAuth();
  const segments = useSegments();
  const activeRouteId = resolveActiveRouteId(segments);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    operations: true,
    response: true,
    evacuation: true,
  });
  const desktop = width >= 960;

  if (!user) return <Redirect href="/(auth)/login" />;
  if (!responderAuthorized) return <Redirect href="/(tabs)" />;

  const tabs = (
    <Tabs
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: colors.navy,
        tabBarInactiveTintColor: colors.navyMuted,
        tabBarActiveBackgroundColor: colors.secondary,
        tabBarStyle: desktop
          ? { display: 'none' }
          : {
              backgroundColor: colors.navy,
              borderTopColor: colors.navy,
              borderTopWidth: 0,
              height: 66 + insets.bottom,
              paddingTop: 6,
              paddingBottom: Math.max(insets.bottom, 8),
              elevation: 12,
              shadowColor: '#16324F',
              shadowOpacity: 0.14,
              shadowRadius: 16,
              shadowOffset: { width: 0, height: -4 },
            },
        tabBarItemStyle: { marginHorizontal: 4, marginVertical: 4, borderRadius: 14 },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '700', marginTop: 2 },
        tabBarIcon: ({ color, size }) => (
          <MaterialCommunityIcons
            name={tabIcons[route.name] ?? 'circle-outline'}
            color={typeof color === 'string' ? color : colors.navyMuted}
            size={size}
          />
        ),
      })}
    >
      <Tabs.Screen name="index" options={{ title: 'Overview' }} />
      <Tabs.Screen name="map" options={{ title: 'Map' }} />
      <Tabs.Screen name="users" options={{ title: 'Citizens' }} />
      <Tabs.Screen name="communication" options={{ title: 'Broadcasts' }} />
      <Tabs.Screen name="reports" options={{ title: 'Reports' }} />
      <Tabs.Screen name="weather" options={{ tabBarItemStyle: { display: 'none' } }} />
      <Tabs.Screen name="evacuation" options={{ tabBarItemStyle: { display: 'none' } }} />
      <Tabs.Screen name="assessment" options={{ tabBarItemStyle: { display: 'none' } }} />
    </Tabs>
  );

  if (!desktop) {
    return (
      <ResponderDataProvider>
        <View style={{ flex: 1, backgroundColor: colors.background }}>
          <View
            style={[
              styles.mobileQuickBar,
              {
                backgroundColor: colors.navy,
                paddingTop: Math.max(insets.top, 6),
                borderBottomColor: '#FFFFFF1F',
              },
            ]}
          >
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.mobileQuickScroll}>
              {mobileQuickLinks.map(item => {
                const active = activeRouteId === item.id;
                return (
                  <Pressable
                    key={item.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => router.push(item.href)}
                    style={[
                      styles.mobileQuickChip,
                      active && { backgroundColor: colors.secondary },
                    ]}
                  >
                    <MaterialCommunityIcons
                      name={item.icon}
                      size={14}
                      color={active ? colors.navy : '#DCE6F2'}
                    />
                    <Text style={[styles.mobileQuickText, { color: active ? colors.navy : '#DCE6F2' }]}>
                      {item.title}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
          <View style={{ flex: 1 }}>{tabs}</View>
        </View>
      </ResponderDataProvider>
    );
  }

  return (
    <ResponderDataProvider>
      <View style={[styles.desktopRoot, { backgroundColor: colors.background }]}>
        <View
          style={[
            styles.sidebar,
            {
              backgroundColor: colors.navy,
              paddingTop: Math.max(insets.top, 22),
              paddingBottom: Math.max(insets.bottom, 16),
            },
          ]}
        >
          <Pressable accessibilityRole="button" onPress={() => router.push('/(responder)')} style={styles.brand}>
            <View style={styles.brandIcon}>
              <MaterialCommunityIcons name="shield-account-outline" size={23} color="#FFFFFF" />
            </View>
            <View>
              <Text style={styles.brandName}>SENTINEL</Text>
              <Text style={styles.brandCaption}>RESPONSE OPERATIONS</Text>
            </View>
          </Pressable>
          <View style={styles.rule} />
          <ScrollView style={styles.navScroll} showsVerticalScrollIndicator={false} contentContainerStyle={styles.navScrollContent}>
            <Text style={styles.navCaption}>MAIN NAVIGATION</Text>
            {navGroups.map(group => {
              const groupActive = group.children.some(child => child.id === activeRouteId);
              const isExpanded = expanded[group.id] ?? groupActive;
              return (
                <View key={group.id} style={styles.navGroup}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded: isExpanded }}
                    onPress={() => setExpanded(state => ({ ...state, [group.id]: !isExpanded }))}
                    style={[styles.navItem, styles.navParent, groupActive && { backgroundColor: '#FFFFFF14' }]}
                  >
                    <MaterialCommunityIcons name={group.icon} size={18} color={groupActive ? '#FFFFFF' : '#C6D3E2'} />
                    <Text style={[styles.navText, groupActive && { color: '#FFFFFF', fontWeight: '700' }]}>{group.title}</Text>
                    <MaterialCommunityIcons name={isExpanded ? 'chevron-up' : 'chevron-down'} size={17} color="#AFC0D2" />
                  </Pressable>
                  {isExpanded && (
                    <View style={styles.subNav}>
                      {group.children.map(child => {
                        const active = child.id === activeRouteId;
                        return (
                          <Pressable
                            key={child.id}
                            accessibilityRole="button"
                            accessibilityState={{ selected: active }}
                            onPress={() => router.push(child.href)}
                            style={[styles.subNavItem, active && { backgroundColor: '#FFFFFF1F' }]}
                          >
                            <View style={[styles.subNavRail, active && styles.subNavRailActive]} />
                            <MaterialCommunityIcons name={child.icon} size={16} color={active ? '#FFFFFF' : '#AFC0D2'} />
                            <Text numberOfLines={1} style={[styles.subNavText, active && { color: '#FFFFFF', fontWeight: '700' }]}>
                              {child.title}
                            </Text>
                            {active && <View style={styles.activeMark} />}
                          </Pressable>
                        );
                      })}
                    </View>
                  )}
                </View>
              );
            })}
          </ScrollView>
          <View style={styles.sidebarFooter}>
            <View style={styles.onlineDot} />
            <Text style={styles.footerText}>MISAMIS OCCIDENTAL</Text>
            <Text numberOfLines={1} style={styles.footerEmail}>{user.email}</Text>
          </View>
        </View>
        <View style={styles.mainArea}>
          <View
            style={[
              styles.topBar,
              {
                backgroundColor: colors.surface,
                borderBottomColor: colors.border,
                paddingTop: Math.max(insets.top, 12),
              },
            ]}
          >
            <View>
              <Text style={[styles.topTitle, { color: colors.text }]}>Emergency response center</Text>
              <Text style={[styles.topSub, { color: colors.muted }]}>
                {Platform.OS === 'web' ? 'Authorized personnel workspace' : 'Responder tablet console'}
              </Text>
            </View>
            <ResponderSignOutButton showLabel />
          </View>
          <View style={styles.pageArea}><Slot /></View>
        </View>
      </View>
    </ResponderDataProvider>
  );
}

const styles = StyleSheet.create({
  mobileQuickBar: { borderBottomWidth: 1, paddingBottom: 8, paddingHorizontal: 12 },
  mobileQuickScroll: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  mobileQuickChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#FFFFFF14',
  },
  mobileQuickText: { fontSize: 12, fontWeight: '700' },
  desktopRoot: { flex: 1, flexDirection: 'row', minHeight: 0 },
  sidebar: { width: 268, paddingHorizontal: 18 },
  brand: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12 },
  brandIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: '#FFFFFF20', alignItems: 'center', justifyContent: 'center' },
  brandName: { color: '#FFFFFF', fontSize: 18, fontWeight: '900', letterSpacing: 1.2 },
  brandCaption: { color: '#C6D3CE', fontSize: 9, fontWeight: '800', letterSpacing: 1, marginTop: 3 },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: '#FFFFFF35', marginVertical: 16 },
  navScroll: { flex: 1, minHeight: 0 },
  navScrollContent: { gap: 8, paddingBottom: 14 },
  navCaption: { color: '#AFC0D0', fontSize: 10, fontWeight: '800', letterSpacing: 1.1, marginBottom: 4, marginLeft: 10 },
  navGroup: { gap: 4 },
  navItem: { minHeight: 44, borderRadius: 12, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 10 },
  navParent: { backgroundColor: '#FFFFFF0C' },
  navText: { color: '#D7E0E8', fontSize: 13, fontWeight: '700', flex: 1 },
  subNav: { marginLeft: 14, paddingLeft: 10, borderLeftWidth: 1, borderLeftColor: '#FFFFFF32', gap: 3 },
  subNavItem: { minHeight: 38, borderRadius: 10, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', gap: 9 },
  subNavRail: { width: 3, height: 18, borderRadius: 2, backgroundColor: 'transparent' },
  subNavRailActive: { backgroundColor: '#FF6B35' },
  subNavText: { color: '#BFCBDC', fontSize: 12, fontWeight: '600', flex: 1 },
  activeMark: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#FF6B35' },
  sidebarFooter: { marginTop: 'auto', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#FFFFFF35', paddingTop: 15 },
  onlineDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#75C892', marginBottom: 8 },
  footerText: { color: '#D7E0E8', fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
  footerEmail: { color: '#AFC0D0', fontSize: 11, marginTop: 5 },
  mainArea: { flex: 1, minWidth: 0, minHeight: 0, alignItems: 'center' },
  topBar: { width: '100%', minHeight: 72, paddingHorizontal: 28, paddingBottom: 12, borderBottomWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  topTitle: { fontSize: 16, fontWeight: '800', letterSpacing: -0.2 },
  topSub: { fontSize: 12, marginTop: 3 },
  pageArea: { flex: 1, width: '100%', maxWidth: 1600, minHeight: 0 },
});
