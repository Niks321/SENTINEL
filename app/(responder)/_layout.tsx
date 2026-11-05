import { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Redirect, router, Tabs, useLocalSearchParams, useSegments } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { hasResponderAccess } from '../../lib/responderService';
import { useAuth } from '../../providers/AuthProvider';
import { useTheme } from '../../theme';
import { ResponderDataProvider } from '../../hooks/useResponderData';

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
    { title: 'Inbox', icon: 'message-text-outline', page: 'communication', section: 'direct' },
    { title: 'Broadcasts', icon: 'bullhorn-outline', page: 'communication', section: 'broadcast' },
    { title: 'Evacuation routes', icon: 'map-marker-path', page: 'communication', section: 'routes' },
  ] },
  { id: 'evacuation', title: 'Evacuation planning', icon: 'account-arrow-right-outline', children: [
    { title: 'Overview', icon: 'view-dashboard-outline', page: 'evacuation', section: 'overview' },
    { title: 'People & routes', icon: 'account-group-outline', page: 'evacuation', section: 'people' },
    { title: 'Warnings & actions', icon: 'bullhorn-outline', page: 'evacuation', section: 'warnings' },
  ] },
];

function openPage(name: PageName, section?: string) {
  if (name === 'index') router.push('/(responder)');
  else if (name === 'map') router.push('/(responder)/map');
  else if (name === 'weather') router.push('/(responder)/weather');
  else if (name === 'users') router.push('/(responder)/users');
  else if (name === 'communication') router.push(section === 'broadcast' ? '/(responder)/communication/broadcasts' : section === 'routes' ? '/(responder)/communication/routes' : '/(responder)/communication');
  else if (name === 'evacuation') router.push(section === 'people' ? '/(responder)/evacuation/people' : section === 'warnings' ? '/(responder)/evacuation/warnings' : '/(responder)/evacuation');
  else if (name === 'assessment') router.push('/(responder)/assessment');
  else if (name === 'reports') router.push('/(responder)/reports');
}

export default function ResponderLayout() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { user } = useAuth();
  const segments = useSegments();
  const params = useLocalSearchParams<{ section?: string }>();
  const current = segments[segments.length - 1] || 'index';
  const inEvacuation = segments.includes('evacuation');
  const inCommunication = segments.includes('communication');
  const currentSection = typeof params.section === 'string' ? params.section : '';
  const [expanded, setExpanded] = useState<Record<string, boolean>>({ operations: true });
  const desktop = Platform.OS === 'web' && width >= 960;
  if (!user) return <Redirect href="/(auth)/login" />;
  if (!hasResponderAccess(user)) return <Redirect href="/(tabs)" />;

  const tabs = <Tabs screenOptions={({ route }) => ({
    headerShown: false,
    tabBarActiveTintColor: colors.primary,
    tabBarInactiveTintColor: colors.muted,
    tabBarStyle: desktop ? { display: 'none' } : { backgroundColor: colors.surface, borderTopColor: colors.border, height: 58 + insets.bottom, paddingTop: 5, paddingBottom: Math.max(insets.bottom, 7), elevation: 0 },
    tabBarLabelStyle: { fontSize: 10, fontWeight: '600', marginTop: 1 },
    tabBarIcon: ({ color, size }) => <MaterialCommunityIcons name={navGroups.flatMap(group => group.children).find(item => item.page === route.name)?.icon ?? 'circle-outline'} color={typeof color === 'string' ? color : colors.primary} size={size} />,
  })}>
    <Tabs.Screen name="index" options={{ title: 'Overview' }} />
    <Tabs.Screen name="map" options={{ title: 'Map' }} />
    <Tabs.Screen name="weather" options={{ title: 'Weather' }} />
    <Tabs.Screen name="users" options={{ title: 'Citizens' }} />
    <Tabs.Screen name="communication" options={{ title: 'Messages' }} />
    <Tabs.Screen name="evacuation" options={{ title: 'Evacuation' }} />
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
                  ? (inCommunication && (child.section === 'direct' ? current === 'index' : child.section === 'broadcast' ? current === 'broadcasts' : current === 'routes'))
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
      <View style={[styles.topBar, { backgroundColor: colors.surface, borderBottomColor: colors.border, paddingTop: Math.max(insets.top, 12) }]}><View><Text style={[styles.topTitle, { color: colors.text }]}>Emergency response center</Text><Text style={[styles.topSub, { color: colors.muted }]}>Authorized personnel workspace</Text></View><MaterialCommunityIcons name="shield-check-outline" size={22} color={colors.primary} /></View>
      <View style={styles.pageArea}>{tabs}</View>
    </View>
  </View></ResponderDataProvider>;
}

const styles = StyleSheet.create({
  desktopRoot: { flex: 1, flexDirection: 'row', minHeight: 0 },
  sidebar: { width: 252, paddingHorizontal: 17 }, brand: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 11 }, brandIcon: { width: 42, height: 42, borderRadius: 9, backgroundColor: '#FFFFFF20', alignItems: 'center', justifyContent: 'center' }, brandName: { color: '#FFFFFF', fontSize: 17, fontWeight: '800', letterSpacing: 1.2 }, brandCaption: { color: '#C6D3E2', fontSize: 9, fontWeight: '700', letterSpacing: 0.9, marginTop: 3 },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: '#FFFFFF35', marginVertical: 14 }, navScroll: { flex: 1, minHeight: 0 }, navScrollContent: { gap: 7, paddingBottom: 12 }, navCaption: { color: '#AFC0D2', fontSize: 10, fontWeight: '700', letterSpacing: 1, marginBottom: 3, marginLeft: 10 }, navGroup: { gap: 3 }, navItem: { minHeight: 43, borderRadius: 8, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', gap: 9 }, navParent: { backgroundColor: '#FFFFFF08' }, navText: { color: '#D7E0EA', fontSize: 12, fontWeight: '600', flex: 1 }, subNav: { marginLeft: 13, paddingLeft: 9, borderLeftWidth: 1, borderLeftColor: '#FFFFFF32', gap: 2 }, subNavItem: { minHeight: 36, borderRadius: 7, paddingHorizontal: 7, flexDirection: 'row', alignItems: 'center', gap: 8 }, subNavRail: { width: 3, height: 18, borderRadius: 2, backgroundColor: 'transparent' }, subNavRailActive: { backgroundColor: '#80C5FF' }, subNavText: { color: '#BFCBDC', fontSize: 11, fontWeight: '500', flex: 1 }, activeMark: { width: 5, height: 5, borderRadius: 3, backgroundColor: '#FFFFFF' }, sidebarFooter: { marginTop: 'auto', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#FFFFFF35', paddingTop: 16 }, onlineDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#75C892', marginBottom: 8 }, footerText: { color: '#D7E0EA', fontSize: 10, fontWeight: '700', letterSpacing: 0.5 }, footerEmail: { color: '#AFC0D2', fontSize: 10, marginTop: 5 },
  mainArea: { flex: 1, minWidth: 0, minHeight: 0, alignItems: 'center' }, topBar: { width: '100%', minHeight: 68, paddingHorizontal: 26, paddingBottom: 12, borderBottomWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, topTitle: { fontSize: 15, fontWeight: '700' }, topSub: { fontSize: 11, marginTop: 3 }, pageArea: { flex: 1, width: '100%', maxWidth: 1600, minHeight: 0 },
});
