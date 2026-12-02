import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, AppState, Easing, Image, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { prepareAlertNotifications, loadNotificationsModule } from '../lib/notifications';
import { useOnboarding } from '../providers/OnboardingProvider';

const navy = '#10294A';
const orange = '#FF6B18';
const card = '#E5E7F0';
const white = '#FFFFFF';

type PermissionState = 'unknown' | 'enabled' | 'disabled' | 'unavailable';
type IntroCard = { icon: keyof typeof MaterialCommunityIcons.glyphMap; title: string; description: string; accent?: boolean };

const purposeCards: IntroCard[] = [
  { icon: 'shield-check-outline', title: 'Authorized Incident Control', description: 'MDRRMO personnel review sensor warnings on the web dashboard before activating an official incident.' },
  { icon: 'human', title: 'Protect Vulnerable Residents', description: 'Maps the danger zone and prioritizes registered and vulnerable users in or near affected areas.', accent: true },
  { icon: 'map-marker-check-outline', title: 'Accountable Safe Arrival', description: 'Uses an evacuation center geofence to record your arrival automatically once you reach safety.' },
];

const featureCards: IntroCard[] = [
  { icon: 'bell-outline', title: 'Receive Broadcast Alerts', description: 'Get alerted immediately on your phone whenever MDRRMO broadcasts an emergency or evacuation notice.', accent: true },
  { icon: 'alarm-light-outline', title: 'Send Distress & Call for Help', description: 'Send an emergency distress signal directly to the MDRRMO admin server or call responders for immediate help.', accent: true },
  { icon: 'map-marker-path', title: 'Monitor Map & Evac Route', description: 'View live danger zones on your map and follow the safest evacuation route to your designated shelter.' },
  { icon: 'weather-cloudy', title: 'Track Evac Centers & Weather', description: 'Monitor evacuation center status, check live weather updates, and auto-log your arrival via geofence.' },
  { icon: 'account-group-outline', title: 'Plan for your household', description: 'Add household members and assistance needs to help responders prioritize support during an emergency.' },
];

function IntroTile({ item, index }: { item: IntroCard; index: number }) {
  const [entrance] = useState(() => new Animated.Value(0));
  const useNativeDriver = Platform.OS !== 'web';
  useEffect(() => {
    Animated.timing(entrance, { toValue: 1, duration: 360, delay: index * 75, easing: Easing.out(Easing.cubic), useNativeDriver }).start();
  }, [entrance, index, useNativeDriver]);
  return <Animated.View style={[styles.infoCard, { opacity: entrance, transform: [{ translateY: entrance.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] }]}>
    <View style={[styles.infoIcon, item.accent && styles.infoIconAccent]}>
      <MaterialCommunityIcons name={item.icon} size={21} color={white} />
    </View>
    <View style={styles.infoCopy}>
      <Text style={styles.infoTitle}>{item.title}</Text>
      <Text style={styles.infoDescription}>{item.description}</Text>
    </View>
  </Animated.View>;
}

export default function OnboardingScreen() {
  const { completeOnboarding } = useOnboarding();
  const [step, setStep] = useState(1);
  const [notifications, setNotifications] = useState<PermissionState>('unknown');
  const [location, setLocation] = useState<PermissionState>('unknown');
  const [notificationsCanAskAgain, setNotificationsCanAskAgain] = useState(true);
  const [locationCanAskAgain, setLocationCanAskAgain] = useState(true);
  const [busy, setBusy] = useState(false);
  const [transition] = useState(() => new Animated.Value(1));
  const [logoPulse] = useState(() => new Animated.Value(1));
  const useNativeDriver = Platform.OS !== 'web';
  const [transitionDirection, setTransitionDirection] = useState(1);
  const transitioning = useRef(false);

  useEffect(() => {
    const pulse = Animated.loop(Animated.sequence([
      Animated.timing(logoPulse, { toValue: 1.035, duration: 1500, easing: Easing.inOut(Easing.sin), useNativeDriver }),
      Animated.timing(logoPulse, { toValue: 1, duration: 1500, easing: Easing.inOut(Easing.sin), useNativeDriver }),
    ]));
    pulse.start();
    return () => pulse.stop();
  }, [logoPulse, useNativeDriver]);

  const goToStep = (nextStep: number) => {
    if (transitioning.current || nextStep === step) return;
    transitioning.current = true;
    setTransitionDirection(nextStep > step ? 1 : -1);
    Animated.timing(transition, { toValue: 0, duration: 110, easing: Easing.out(Easing.quad), useNativeDriver }).start(({ finished }) => {
      if (!finished) {
        transitioning.current = false;
        return;
      }
      setStep(nextStep);
      transition.setValue(0);
      Animated.timing(transition, { toValue: 1, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver }).start(({ finished: entered }) => {
        if (entered) transitioning.current = false;
      });
    });
  };

  useEffect(() => {
    if (step !== 4) return;
    let active = true;
    const refreshPermissions = async () => {
      try {
        const [notificationPermission, locationPermission] = await Promise.all([
          loadNotificationsModule().then(async module => module ? module.getPermissionsAsync() : null),
          Location.getForegroundPermissionsAsync(),
        ]);
        if (!active) return;
        setNotifications(notificationPermission ? (notificationPermission.granted ? 'enabled' : 'disabled') : 'unavailable');
        setNotificationsCanAskAgain(notificationPermission?.canAskAgain ?? false);
        setLocation(locationPermission.granted ? 'enabled' : 'disabled');
        setLocationCanAskAgain(locationPermission.canAskAgain);
      } catch {
        if (active) { setNotifications('unavailable'); setLocation('disabled'); }
      }
    };
    void refreshPermissions();
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') void refreshPermissions(); });
    return () => { active = false; subscription.remove(); };
  }, [step]);

  const leaveOnboarding = async (destination: '/(auth)/register' | '/(auth)/login') => {
    await completeOnboarding();
    router.replace(destination);
  };

  const requestNotifications = async () => {
    if (notifications === 'disabled' && !notificationsCanAskAgain) {
      await Linking.openSettings();
      return;
    }
    setBusy(true);
    try {
      const result = await prepareAlertNotifications();
      setNotifications(result.notifications ? (result.granted ? 'enabled' : 'disabled') : 'unavailable');
      setNotificationsCanAskAgain(result.canAskAgain);
    } catch {
      setNotifications('disabled');
    } finally {
      setBusy(false);
    }
  };

  const requestLocation = async () => {
    if (location === 'disabled' && !locationCanAskAgain) {
      await Linking.openSettings();
      return;
    }
    setBusy(true);
    try {
      const current = await Location.getForegroundPermissionsAsync();
      const result = current.granted ? current : await Location.requestForegroundPermissionsAsync();
      setLocation(result.granted ? 'enabled' : 'disabled');
      setLocationCanAskAgain(result.canAskAgain);
    } catch {
      setLocation('disabled');
    } finally {
      setBusy(false);
    }
  };

  const finishSetup = async () => {
    setBusy(true);
    try {
      await leaveOnboarding('/(auth)/register');
    } finally {
      setBusy(false);
    }
  };

  const skip = () => { void leaveOnboarding('/(auth)/login'); };
  const stepLabel = step === 4 ? 'FINAL STEP' : `STEP ${step} OF 4`;

  return <SafeAreaView edges={['top', 'bottom']} style={styles.safeArea}>
    <View style={styles.screen}>
      <View style={styles.topBar}>
        {step === 1
          ? <Text style={[styles.stepLabel, styles.stepLabelLeft]}>{stepLabel}</Text>
          : <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => goToStep(step - 1)} style={styles.navButton}>
            <MaterialCommunityIcons name="arrow-left" size={17} color={white} /><Text style={styles.navText}>Back</Text>
          </Pressable>}
        {step > 1 && step < 4 ? <Text style={styles.stepLabel}>{stepLabel}</Text> : null}
        {step < 4
          ? <Pressable accessibilityRole="button" onPress={skip} style={styles.navButton}><Text style={styles.navText}>Skip</Text></Pressable>
          : <Text style={styles.stepLabel}>FINAL STEP</Text>}
      </View>
      <View style={styles.progressRow}>
        {[1, 2, 3, 4].map(index => <View key={index} style={[styles.progressTrack, index < step && styles.progressDone, index === step && styles.progressActive]} />)}
      </View>

      <Animated.View style={[styles.contentStage, {
        opacity: transition,
        transform: [{ translateX: transition.interpolate({ inputRange: [0, 1], outputRange: [transitionDirection * 18, 0] }) }],
      }]}>
      <ScrollView
        key={step}
        style={styles.contentScroll}
        contentContainerStyle={[styles.content, step === 1 && styles.welcomeContent]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {step === 1 && <View style={styles.welcomeBlock}>
          <Animated.View style={[styles.logoFrame, { transform: [{ scale: logoPulse }] }]}><View style={styles.logoInner}><Image source={require('../assets/sentinel-logo.jpg')} resizeMode="contain" style={styles.logo} /></View></Animated.View>
          <View style={styles.welcomeCopy}>
            <Text accessibilityRole="header" style={styles.welcomeTitle}>Welcome to{'\n'}SENTINEL</Text>
            <Text style={styles.welcomeSubtitle}>Smart Evacuation Notification, Tracking &amp; Integration Emergency Lifeline</Text>
          </View>
        </View>}

        {step === 2 && <View style={styles.sectionBlock}>
          <Text style={styles.eyebrow}>WHY SENTINEL EXISTS</Text>
          <Text accessibilityRole="header" style={styles.heading}>Faster, verified evacuations when water rises</Text>
          <Text style={styles.lead}>SENTINEL supports the MDRRMO by turning live water-level readings into coordinated evacuation alerts and arrival tracking.</Text>
          <View style={styles.cardList}>{purposeCards.map((item, index) => <IntroTile key={item.title} item={item} index={index} />)}</View>
          <View style={styles.responseFlow}>
            <Text style={styles.flowLabel}>ONE CONNECTED RESPONSE</Text>
            <View style={styles.flowRow}>
              <View style={styles.flowStep}><MaterialCommunityIcons name="water-alert-outline" size={18} color={orange} /><Text style={styles.flowText}>Sensor</Text></View>
              <MaterialCommunityIcons name="arrow-right" size={17} color="#AFC1D8" />
              <View style={styles.flowStep}><MaterialCommunityIcons name="shield-account-outline" size={18} color={orange} /><Text style={styles.flowText}>MDRRMO</Text></View>
              <MaterialCommunityIcons name="arrow-right" size={17} color="#AFC1D8" />
              <View style={styles.flowStep}><MaterialCommunityIcons name="account-alert-outline" size={18} color={orange} /><Text style={styles.flowText}>Residents</Text></View>
            </View>
          </View>
        </View>}

        {step === 3 && <View style={styles.sectionBlock}>
          <Text style={styles.eyebrow}>FOR CITIZENS — HOW TO USE</Text>
          <Text accessibilityRole="header" style={styles.heading}>Stay informed, navigate safely, and call for help</Text>
          <Text style={styles.lead}>Keep your profile current so warnings and assistance can be more relevant to your household.</Text>
          <View style={styles.cardList}>{featureCards.map((item, index) => <IntroTile key={item.title} item={item} index={index} />)}</View>
        </View>}

        {step === 4 && <View style={styles.sectionBlock}>
          <Text style={styles.eyebrow}>READY TO ACTIVATE</Text>
          <Text accessibilityRole="header" style={styles.heading}>Enable alerts &amp; geofence check-in</Text>
          <Text style={styles.lead}>Allow SENTINEL to send urgent evacuation notifications and use your location for safety features.</Text>
          <View style={styles.permissionList}>
            <PermissionTile
              icon="bell-ring-outline"
              title="Evacuation Alerts"
              description="Receive instant MDRRMO danger-zone warnings."
              state={notifications}
              actionLabel={notifications === 'disabled' && !notificationsCanAskAgain ? 'OPEN SETTINGS' : undefined}
              onPress={() => void requestNotifications()}
            />
            <PermissionTile
              icon="crosshairs-gps"
              title="Location & Geofence"
              description="Use location while SENTINEL is open for safety map features and arrival check-in."
              state={location}
              actionLabel={location === 'disabled' && !locationCanAskAgain ? 'OPEN SETTINGS' : undefined}
              onPress={() => void requestLocation()}
            />
          </View>
          <View style={styles.privacyNote}>
            <MaterialCommunityIcons name="information-outline" size={17} color={navy} />
            <Text style={styles.privacyText}>{notifications === 'unavailable' ? 'Notification permission is available in the installed SENTINEL app. Expo Go and web previews cannot register for native push alerts.' : 'Location is used for the safety map and arrival check-in while you use SENTINEL. You can change either permission later in phone Settings.'}</Text>
          </View>
        </View>}
      </ScrollView>
      </Animated.View>

      <View style={styles.footer}>
        {step < 4 ? <PrimaryButton
          title={step === 1 ? 'Get Started' : step === 2 ? 'Continue to How It Works' : 'Next: Permissions & Setup'}
          icon="arrow-right"
          onPress={() => goToStep(Math.min(step + 1, 4))}
        /> : <>
          <PrimaryButton title="Continue — Register" icon="arrow-right" onPress={() => void finishSetup()} disabled={busy} />
          <Pressable accessibilityRole="button" onPress={() => void leaveOnboarding('/(auth)/login')} disabled={busy} style={styles.loginButton}>
            <Text style={styles.loginText}>Login</Text>
          </Pressable>
        </>}
        {busy && <View style={styles.busyOverlay} pointerEvents="none"><ActivityIndicator color={navy} /></View>}
      </View>
    </View>
  </SafeAreaView>;
}

function PermissionTile({ icon, title, description, state, onPress, actionLabel }: { icon: keyof typeof MaterialCommunityIcons.glyphMap; title: string; description: string; state: PermissionState; onPress: () => void; actionLabel?: string }) {
  const enabled = state === 'enabled';
  const label = state === 'unknown' ? 'CHECKING' : state === 'unavailable' ? 'UNAVAILABLE' : enabled ? 'ENABLED' : actionLabel ?? 'TAP TO ENABLE';
  return <Pressable accessibilityRole="button" accessibilityLabel={`${title}, ${label}`} onPress={onPress} style={styles.permissionTile}>
    <View style={[styles.permissionIcon, enabled ? styles.permissionIconEnabled : null]}>
      <MaterialCommunityIcons name={icon} size={21} color={enabled ? white : navy} />
    </View>
    <View style={styles.permissionCopy}>
      <Text style={styles.permissionTitle}>{title}</Text>
      <Text style={styles.permissionDescription}>{description}</Text>
    </View>
    <View style={[styles.permissionBadge, enabled && styles.permissionBadgeEnabled]}>
      <Text style={styles.permissionBadgeText}>{label}</Text>
    </View>
  </Pressable>;
}

function PrimaryButton({ title, icon, onPress, disabled = false }: { title: string; icon: keyof typeof MaterialCommunityIcons.glyphMap; onPress: () => void; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed, disabled && styles.disabled]}>
    <Text style={styles.primaryText}>{title}</Text><MaterialCommunityIcons name={icon} size={18} color={navy} />
  </Pressable>;
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: navy },
  screen: { flex: 1, backgroundColor: navy, paddingHorizontal: 15 },
  topBar: { minHeight: 34, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  navButton: { minWidth: 58, minHeight: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', gap: 4 },
  navText: { color: white, fontSize: 13, fontWeight: '700' },
  stepLabel: { color: white, fontSize: 10, fontWeight: '900', letterSpacing: 1 },
  stepLabelLeft: { flex: 1 },
  progressRow: { flexDirection: 'row', gap: 4, marginBottom: 12 },
  progressTrack: { height: 5, borderRadius: 4, flex: 1, backgroundColor: '#51647C' },
  progressDone: { backgroundColor: '#DCE3EE' },
  progressActive: { backgroundColor: orange },
  contentStage: { flex: 1 },
  contentScroll: { flex: 1 },
  content: { flexGrow: 1, paddingVertical: 12 },
  welcomeContent: { justifyContent: 'center' },
  welcomeBlock: { alignItems: 'center', gap: 28 },
  logoFrame: { width: 164, height: 164, borderRadius: 16, backgroundColor: card, padding: 13 },
  logoInner: { flex: 1, backgroundColor: white, borderRadius: 9, alignItems: 'center', justifyContent: 'center', padding: 12 },
  logo: { width: '100%', height: '100%' },
  welcomeCopy: { width: '100%', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 14 },
  welcomeTitle: { color: white, fontWeight: '900', fontSize: 27, lineHeight: 34, textAlign: 'center' },
  welcomeSubtitle: { color: white, fontSize: 13, lineHeight: 20, textAlign: 'center', marginTop: 10 },
  sectionBlock: { paddingTop: 10, gap: 10 },
  eyebrow: { color: '#FF9A78', fontSize: 10, fontWeight: '900', letterSpacing: 1.1 },
  heading: { color: white, fontSize: 24, lineHeight: 30, fontWeight: '900' },
  lead: { color: white, fontSize: 13, lineHeight: 19 },
  cardList: { gap: 10, marginTop: 4 },
  responseFlow: { borderRadius: 12, padding: 12, marginTop: 2, backgroundColor: '#1C395F', gap: 10 },
  flowLabel: { color: '#FFAA89', fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  flowRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  flowStep: { alignItems: 'center', gap: 3 },
  flowText: { color: white, fontSize: 9, fontWeight: '700' },
  infoCard: { minHeight: 88, borderRadius: 12, padding: 13, backgroundColor: card, flexDirection: 'row', alignItems: 'flex-start', gap: 11 },
  infoIcon: { width: 34, height: 34, borderRadius: 7, backgroundColor: navy, alignItems: 'center', justifyContent: 'center' },
  infoIconAccent: { backgroundColor: orange },
  infoCopy: { flex: 1, gap: 4 },
  infoTitle: { color: '#102039', fontSize: 13, fontWeight: '800' },
  infoDescription: { color: '#586A7D', fontSize: 11, lineHeight: 15 },
  permissionList: { gap: 10, marginTop: 4 },
  permissionTile: { minHeight: 86, borderRadius: 12, padding: 12, backgroundColor: card, flexDirection: 'row', alignItems: 'center', gap: 10 },
  permissionIcon: { width: 35, height: 35, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: white },
  permissionIconEnabled: { backgroundColor: orange },
  permissionCopy: { flex: 1, gap: 4 },
  permissionTitle: { color: '#102039', fontSize: 13, fontWeight: '800' },
  permissionDescription: { color: '#586A7D', fontSize: 10, lineHeight: 14 },
  permissionBadge: { backgroundColor: navy, paddingHorizontal: 7, paddingVertical: 5, borderRadius: 4 },
  permissionBadgeEnabled: { backgroundColor: '#08733E' },
  permissionBadgeText: { color: white, fontSize: 8, fontWeight: '900', letterSpacing: 0.3 },
  privacyNote: { minHeight: 64, borderRadius: 11, padding: 12, backgroundColor: card, flexDirection: 'row', gap: 8, alignItems: 'flex-start', marginTop: 2 },
  privacyText: { flex: 1, color: '#243B53', fontSize: 11, lineHeight: 15 },
  footer: { paddingTop: 10, gap: 8 },
  primaryButton: { minHeight: 52, paddingHorizontal: 12, borderRadius: 8, backgroundColor: orange, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  primaryText: { color: '#111B2A', fontSize: 13, fontWeight: '900' },
  pressed: { opacity: 0.82 },
  disabled: { opacity: 0.65 },
  loginButton: { minHeight: 42, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: card },
  loginText: { color: navy, fontSize: 13, fontWeight: '800' },
  busyOverlay: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
});
