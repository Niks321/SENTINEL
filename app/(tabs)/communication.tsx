import { useMemo, useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Card } from '../../components/Card';
import { DistressSignalButton } from '../../components/DistressSignalButton';
import { IconTile } from '../../components/IconTile';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SectionTitle } from '../../components/SectionTitle';
import { ScrollHint, useScrollHint } from '../../components/ScrollHint';
import { getLocalHotlineDirectory, LocalHotline } from '../../data/localHotlines';
import { useDeviceLocation } from '../../hooks/useDeviceLocation';
import { useTheme } from '../../theme';

type Hotline = { name: string; number: string; displayNumber: string; icon: keyof typeof MaterialCommunityIcons.glyphMap; note?: string };
type HotlineGroup = { id: string; title: string; icon: keyof typeof MaterialCommunityIcons.glyphMap; items: Hotline[] };

const nationalHotline: Hotline = { name: 'Unified Emergency Hotline', number: '911', displayNumber: '911', icon: 'phone-alert', note: 'Police, fire, medical, and rescue response' };
const PNPHotline: Hotline = { name: 'Philippine National Police', number: '117', displayNumber: '117', icon: 'police-badge', note: 'National police emergency hotline' };
const redCrossHotline: Hotline = { name: 'Philippine Red Cross', number: '143', displayNumber: '143', icon: 'medical-bag', note: 'National Red Cross hotline' };

function toHotline(contact: LocalHotline): Hotline {
  const icon = contact.group === 'police' ? 'police-badge' : contact.group === 'fire' ? 'fire-truck' : contact.group === 'medical' ? 'medical-bag' : 'lifebuoy';
  return { name: contact.name, number: contact.dialNumber, displayNumber: contact.displayNumber, icon, note: contact.note };
}

export default function CommunicationScreen() {
  const { colors, spacing } = useTheme();
  const scrollHint = useScrollHint();
  const { municipalityName, state } = useDeviceLocation();
  const [expanded, setExpanded] = useState('emergency');
  const directory = getLocalHotlineDirectory(municipalityName);

  const groups = useMemo<HotlineGroup[]>(() => {
    const contacts = directory?.contacts ?? [];
    const byGroup = (group: LocalHotline['group']) => contacts.filter(contact => contact.group === group).map(toHotline);
    return [
      { id: 'emergency', title: 'Immediate emergency', icon: 'phone-alert', items: [nationalHotline] },
      { id: 'police', title: directory ? `Local ${directory.municipality} police` : 'Police', icon: 'police-badge', items: byGroup('police').length ? byGroup('police') : [PNPHotline] },
      { id: 'fire', title: directory ? `Local ${directory.municipality} fire and rescue` : 'Fire and rescue', icon: 'fire-truck', items: byGroup('fire').length ? byGroup('fire') : [{ ...nationalHotline, name: 'Fire emergency', icon: 'fire-truck', note: 'Call 911 for immediate fire response' }] },
      { id: 'disaster', title: directory ? `Local ${directory.municipality} disaster response` : 'Local disaster response', icon: 'lifebuoy', items: byGroup('disaster').length ? byGroup('disaster') : [{ ...nationalHotline, name: 'Emergency response', icon: 'lifebuoy', note: 'No verified direct local number found. Call 911.' }] },
      { id: 'medical', title: directory ? `Local ${directory.municipality} medical help` : 'Medical and relief', icon: 'medical-bag', items: [...byGroup('medical'), ...(!byGroup('medical').length ? [redCrossHotline] : [])] },
    ];
  }, [directory]);

  const call = async (number: string) => {
    try { await Linking.openURL(`tel:${number}`); }
    catch { Alert.alert('Unable to open phone', `Please dial ${number} directly.`); }
  };
  const openUrl = async (url: string) => {
    try { await Linking.openURL(url); }
    catch { Alert.alert('Unable to open website', 'Check your internet connection and try again.'); }
  };
  const title = directory ? `Local ${directory.municipality} hotline directory` : municipalityName ? `Emergency hotlines near ${municipalityName}` : 'Emergency hotlines';

  return <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
    <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.base, paddingTop: spacing.md, paddingBottom: 48 }} onLayout={scrollHint.onLayout} onContentSizeChange={scrollHint.onContentSizeChange} onScroll={scrollHint.onScroll} scrollEventThrottle={scrollHint.scrollEventThrottle}>
      <ScreenHeader title="Emergency help" subtitle={title} />
      <View style={[styles.locationStatus, { backgroundColor: colors.blueSurface }]}><MaterialCommunityIcons name="map-marker-outline" size={17} color={colors.primary} /><Text style={{ color: colors.text, fontSize: 12, flex: 1 }}>{directory ? `Showing published contacts for ${directory.municipality}.` : municipalityName ? `No verified local directory is available for ${municipalityName}. National hotlines are shown.` : state === 'loading' ? 'Finding your municipality for local contacts…' : 'Allow location access to find your municipality. National hotlines are shown.'}</Text></View>
      <SectionTitle title="Emergency distress" />
      <DistressSignalButton />
      {groups.map((group, index) => {
        const isOpen = expanded === group.id;
        return <Card key={group.id} style={[styles.groupCard, index === 0 && styles.firstGroup]}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: isOpen }} onPress={() => setExpanded(isOpen ? '' : group.id)} style={styles.groupHeader}>
            <IconTile name={group.icon} color={group.id === 'emergency' ? colors.danger : colors.primary} backgroundColor={group.id === 'emergency' ? colors.dangerSurface : colors.blueSurface} />
            <View style={{ flex: 1 }}><Text style={[styles.groupTitle, { color: colors.text }]}>{group.title}</Text><Text style={{ color: colors.muted, fontSize: 11, marginTop: 3 }}>{group.items.length === 1 ? group.items[0].name : `${group.items.length} published contacts`}</Text></View>
            <MaterialCommunityIcons name={isOpen ? 'chevron-up' : 'chevron-down'} size={22} color={colors.muted} />
          </Pressable>
          {isOpen && <View style={[styles.groupContent, { borderTopColor: colors.border }]}>{group.items.map((item, itemIndex) => <View key={`${item.number}-${itemIndex}`} style={[styles.hotlineRow, itemIndex > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}>
            <View style={{ flex: 1 }}><Text style={[styles.contactName, { color: colors.text }]}>{item.name}</Text>{item.note && <Text style={{ color: colors.muted, fontSize: 11, marginTop: 3 }}>{item.note}</Text>}<Text style={[styles.number, { color: colors.primary }]}>{item.displayNumber}</Text></View>
            <Pressable accessibilityRole="button" accessibilityLabel={`Call ${item.name} at ${item.displayNumber}`} onPress={() => void call(item.number)} style={[styles.callButton, { borderColor: colors.primary, backgroundColor: colors.surface }]}><MaterialCommunityIcons name="phone" size={17} color={colors.primary} /><Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700' }}>Call</Text></Pressable>
          </View>)}</View>}
        </Card>;
      })}

      <Card style={styles.disclaimer}><MaterialCommunityIcons name="information-outline" size={18} color={colors.secondary} /><Text style={[styles.disclaimerText, { color: colors.muted }]}>{directory ? `Local contact details are sourced from the ${directory.municipality} government directory. If a direct service number is not listed, call 911.` : 'Local direct numbers are shown only when a government directory can be verified. For immediate danger, call 911.'} SENTINEL cannot dispatch responders.</Text></Card>
      <Pressable accessibilityRole="link" onPress={() => void openUrl('https://ehotlines.e.gov.ph/')} style={[styles.directoryLink, { borderColor: colors.border }]}><MaterialCommunityIcons name="open-in-new" size={17} color={colors.primary} /><Text style={{ color: colors.primary, fontSize: 13, fontWeight: '700' }}>Open Philippine Emergency Hotlines</Text></Pressable>
      {directory && <Pressable accessibilityRole="link" onPress={() => void openUrl(directory.sourceUrl)} style={[styles.directoryLink, { borderColor: colors.border }]}><MaterialCommunityIcons name="city-variant-outline" size={17} color={colors.primary} /><Text style={{ color: colors.primary, fontSize: 13, fontWeight: '700' }}>{directory.municipality} official contact source</Text></Pressable>}
      <Text style={[styles.footer, { color: colors.muted }]}>Use 911 for immediate danger or when a local service cannot be reached.</Text>
    </ScrollView>
    <ScrollHint visible={scrollHint.visible} />
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  locationStatus: { minHeight: 44, borderRadius: 10, paddingHorizontal: 11, marginBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 8 },
  firstGroup: { marginTop: 2 }, groupCard: { paddingHorizontal: 13, paddingVertical: 0, marginBottom: 10 }, groupHeader: { minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: 11 }, groupTitle: { fontSize: 15, fontWeight: '700' },
  groupContent: { borderTopWidth: 1, paddingLeft: 4 }, hotlineRow: { minHeight: 83, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 8 }, contactName: { fontSize: 14, fontWeight: '600' }, number: { fontSize: 16, fontWeight: '700', marginTop: 6 }, callButton: { minHeight: 48, minWidth: 76, borderWidth: 1, borderRadius: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  disclaimer: { marginTop: 8, flexDirection: 'row', alignItems: 'flex-start', gap: 9 }, disclaimerText: { flex: 1, fontSize: 11, lineHeight: 16 }, directoryLink: { minHeight: 50, borderWidth: 1, borderRadius: 10, marginTop: 10, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', gap: 9 }, footer: { textAlign: 'center', fontSize: 11, lineHeight: 17, marginTop: 16, marginHorizontal: 8 },
});
