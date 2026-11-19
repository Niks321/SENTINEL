import { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Redirect, router, Tabs, useLocalSearchParams, useSegments } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../providers/AuthProvider';
import { useTheme } from '../../theme';
import { ResponderDataProvider } from '../../hooks/useResponderData';
import { ResponderSignOutButton } from '../../components/ResponderHeader';

type PageName = 'index' | 'map' | 'weather' | 'users' | 'reports' | 'communication' | 'evacuation' | 'assessment';
type SubPage = { title: string; icon: keyof typeof MaterialCommunityIcons.glyphMap; page: PageName; section?: string };
type NavGroup = { id: string; title: string; icon: keyof typeof MaterialCommunityIcons.glyphMap; children: SubPage[] };
const navGroups: NavGroup[] = [
  { id: 'operations', title: 'Operations', icon: 'view-dashboard-outline', children: [
    { title: 'Overview', icon: 'view-dashboard-outline', page: 'index' },
    { title: 'Operations map', icon: 'map-outline', page: 'map' },
    { title: 'Weather & hazards', icon: 'weather-partly-rainy', page: 'weather' },
    { title: 'Reports', icon: 'file-document-multiple-outline', page: 'reports' },
    { title: 'Incident assessment', icon: 'clipboard-pulse-outline', page: 'assessment' },
  ] },
  { id: 'response', title: 'Response network', icon: 'radio-tower', children: [
    { title: 'Citizens', icon: 'account-group-outline', page: 'users' },
    { title: 'Broadcasts', icon: 'bullhorn-outline', page: 'communication', section: 'broadcast' },
  ] },
  { id: 'evacuation', title: 'Evacuation planning', icon: 'account-arrow-right-outline', children: [
    { title: 'Overview', icon: 'view-dashboard-outline', page: 'evacuation', section: 'overview' },
    { title: 'People & routes', icon: 'account-group-outline', page: 'evacuation', section: 'people' },
  ] },
];

function openPage(name: PageName, section?: string) {
  if (name === 'index') router.push('/(responder)');
  else if (name === 'map') router.push('/(responder)/map');
  else if (name === 'weather') router.push('/(responder)/weather');
  else if (name === 'users') router.push('/(responder)/users');
  else if (name === 'communication') router.push('/(responder)/communication/broadcasts');
  else if (name === 'evacuation') router.push(section === 'people' ? '/(responder)/evacuation/people' : '/(responder)/evacuation');
  else if (name === 'assessment') router.push('/(responder)/assessment');
  else if (name === 'reports') router.push('/(responder)/reports');
}

export default function ResponderLayout() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { user, responderAuthorized } = useAuth();
  const segments = useSegments();
  const params = useLocalSearchParams<{ section?: string }>();
  const current = segments[segments.length - 1] || 'index';
  const inEvacuation = segments.includes('evacuation');
  const inCommunication = segments.includes('communication');
  const currentSection = typeof params.section === 'string' ? params.section : '';
  const [expanded, setExpanded] = useState<Record<string, boolean>>({ operations: true });
  const desktop = Platform.OS === 'web' && width >= 960;
  if (!user) return <Redirect href="/(auth)/login" />;
  if (!responderAuthorized) return <Redirect href="/(tabs)" />;

  const tabs = <Tabs screenOptions={({ route }) => ({
    headerShown: false,
    tabBarActiveTintColor: colors.primary,
    tabBarInactiveTintColor: colors.muted,
    tabBarActiveBackgroundColor: colors.secondary,
    tabBarStyle: desktop ? { display: 'none' } : { backgroundColor: colors.navy, borderTopColor: colors.navy, borderTopWidth: 0, height: 68 + insets.bottom, paddingTop: 5, paddingBottom: Math.max(insets.bottom, 9), elevation: 12, shadowColor: '#16324F', shadowOpacity: 0.1, shadowRadius: 18, shadowOffset: { width: 0, height: -6 } },
    tabBarItemStyle: { marginHorizontal: 2, marginVertical: 5, borderRadius: 15 },
    tabBarLabelStyle: { fontSize: 9, fontWeight: '700', marginTop: 1 },
    tabBarIcon: ({ color, size }) => <MaterialCommunityIcons name={navGroups.flatMap(group => group.children).find(item => item.page === route.name)?.icon ?? 'circle-outline'} color={typeof color === 'string' ? color : colors.primary} size={size} />,
  })}>
    <Tabs.Screen name="index" options={{ title: 'Overview' }} />
    <Tabs.Screen name="map" options={{ title: 'Map' }} />
    <Tabs.Screen name="weather" options={{ title: 'Weather' }} />
    <Tabs.Screen name="users" options={{ title: 'Citizens' }} />
    <Tabs.Screen name="communication" options={{ title: 'Broadcasts' }} />
    <Tabs.Screen name="evacuation" options={{ title: 'Planning' }} />
    <Tabs.Screen name="reports" options={{ title: 'Reports' }} />
    <Tabs.Screen name="assessment" options={{ href: null }} />
  </Tabs>;

  if (!desktop) return <ResponderDataProvider>{tabs}</ResponderDataProvider>;

  return <ResponderDataProvider><View style={[styles.desktopRoot, { backgroundColor: colors.background }]}>
    <View style={[styles.sidebar, { backgroundColor: colors.navy, paddingTop: Math.max(insets.top, 24), paddingBottom: Math.max(insets.bottom, 18) }]}>
      <View style={styles.brand}><View style={styles.brandIcon}><MaterialCommunityIcons name="shield-account-outline" size={23} color="#FFFFFF" /></View><View><Text style={styles.brandName}>SENTINEL</Text><Text style={styles.brandCaption}>RESPONSE OPERATIONS</Text></View></View>
      <View style={styles.rule} />
      <ScrollView style={styles.navScroll} showsVerticalScrollIndicator={false} contentContainerStyle={styles.navScrollContent}>
        <Text style={styles.navCaption}>MAIN NAVIGATION</Text>
        {navGroups.map(group => {
          const groupActive = inEvacuation ? group.id === 'evacuation' : inCommunication ? group.id === 'response' : group.children.some(child => child.page === current);
          const isExpanded = expanded[group.id] ?? groupActive;
          return <View key={group.id} style={styles.navGroup}>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: isExpanded }} onPress={() => setExpanded(state => ({ ...state, [group.id]: !isExpanded }))} style={[styles.navItem, styles.navParent, groupActive && { backgroundColor: '#FFFFFF12' }]}>
              <MaterialCommunityIcons name={group.icon} size={18} color={groupActive ? '#FFFFFF' : '#C6D3E2'} />
              <Text style={[styles.navText, groupActive && { color: '#FFFFFF', fontWeight: '700' }]}>{group.title}</Text>
              <MaterialCommunityIcons name={isExpanded ? 'chevron-up' : 'chevron-down'} size={17} color="#AFC0D2" />
            </Pressable>
            {isExpanded && <View style={styles.subNav}>{group.children.map(child => {
              const active = child.page === 'evacuation'
                ? (inEvacuation && (child.section === 'overview' ? current === 'index' : current === child.section))
                : child.page === 'communication'
                  ? (inCommunication && current === 'broadcasts')
                : child.page === current && (!child.section || child.section === currentSection || (!currentSection && child.section === 'direct'));
              return <Pressable key={`${child.page}-${child.section ?? child.title}`} accessibilityRole="button" accessibilityState={{ selected: active }} onPress={() => openPage(child.page, child.section)} style={[styles.subNavItem, active && { backgroundColor: '#FFFFFF1B' }]}>
                <View style={[styles.subNavRail, active && styles.subNavRailActive]} />
                <MaterialCommunityIcons name={child.icon} size={16} color={active ? '#FFFFFF' : '#AFC0D2'} />
                <Text numberOfLines={1} style={[styles.subNavText, active && { color: '#FFFFFF', fontWeight: '700' }]}>{child.title}</Text>
                {active && <View style={styles.activeMark} />}
              </Pressable>;
            })}</View>}
          </View>;
        })}
      </ScrollView>
      <View style={styles.sidebarFooter}><View style={styles.onlineDot} /><Text style={styles.footerText}>MISAMIS OCCIDENTAL</Text><Text numberOfLines={1} style={styles.footerEmail}>{user.email}</Text></View>
    </View>
    <View style={styles.mainArea}>
      <View style={[styles.topBar, { backgroundColor: colors.surface, borderBottomColor: colors.border, paddingTop: Math.max(insets.top, 12) }]}><View><Text style={[styles.topTitle, { color: colors.text }]}>Emergency response center</Text><Text style={[styles.topSub, { color: colors.muted }]}>Authorized personnel workspace</Text></View><ResponderSignOutButton showLabel /></View>
      <View style={styles.pageArea}>{tabs}</View>
    </View>
  </View></ResponderDataProvider>;
}

const styles = StyleSheet.create({
  desktopRoot: { flex: 1, flexDirection: 'row', minHeight: 0 },
  sidebar: { width: 272, paddingHorizontal: 20 }, brand: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 12 }, brandIcon: { width: 46, height: 46, borderRadius: 16, backgroundColor: '#FFFFFF20', alignItems: 'center', justifyContent: 'center' }, brandName: { color: '#FFFFFF', fontSize: 18, fontWeight: '900', letterSpacing: 1.25 }, brandCaption: { color: '#C6D3CE', fontSize: 8, fontWeight: '800', letterSpacing: 1, marginTop: 4 },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: '#FFFFFF35', marginVertical: 18 }, navScroll: { flex: 1, minHeight: 0 }, navScrollContent: { gap: 9, paddingBottom: 14 }, navCaption: { color: '#AFC0D0', fontSize: 9, fontWeight: '800', letterSpacing: 1.2, marginBottom: 5, marginLeft: 10 }, navGroup: { gap: 4 }, navItem: { minHeight: 47, borderRadius: 14, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', gap: 10 }, navParent: { backgroundColor: '#FFFFFF0C' }, navText: { color: '#D7E0E8', fontSize: 12, fontWeight: '700', flex: 1 }, subNav: { marginLeft: 14, paddingLeft: 10, borderLeftWidth: 1, borderLeftColor: '#FFFFFF32', gap: 3 }, subNavItem: { minHeight: 39, borderRadius: 11, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', gap: 9 }, subNavRail: { width: 3, height: 18, borderRadius: 2, backgroundColor: 'transparent' }, subNavRailActive: { backgroundColor: '#FF6B35' }, subNavText: { color: '#BFCBDC', fontSize: 11, fontWeight: '600', flex: 1 }, activeMark: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#FF6B35' }, sidebarFooter: { marginTop: 'auto', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#FFFFFF35', paddingTop: 17 }, onlineDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#75C892', marginBottom: 9 }, footerText: { color: '#D7E0E8', fontSize: 9, fontWeight: '800', letterSpacing: 0.6 }, footerEmail: { color: '#AFC0D0', fontSize: 10, marginTop: 6 },
  mainArea: { flex: 1, minWidth: 0, minHeight: 0, alignItems: 'center' }, topBar: { width: '100%', minHeight: 76, paddingHorizontal: 30, paddingBottom: 12, borderBottomWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, topTitle: { fontSize: 16, fontWeight: '800', letterSpacing: -0.2 }, topSub: { fontSize: 11, marginTop: 4 }, pageArea: { flex: 1, width: '100%', maxWidth: 1600, minHeight: 0 },
});
