import { useMemo, useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Card } from '../../components/Card';
import { DistressSignalButton } from '../../components/DistressSignalButton';
import { IconTile } from '../../components/IconTile';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SectionTitle } from '../../components/SectionTitle';
import { getLocalHotlineDirectory, LocalHotline } from '../../data/localHotlines';
import { useDeviceLocation } from '../../hooks/useDeviceLocation';
import { useTheme } from '../../theme';

type Hotline = { name: string; number: string; displayNumber: string; icon: keyof typeof MaterialCommunityIcons.glyphMap; note?: string };
type HotlineGroup = { id: string; title: string; icon: keyof typeof MaterialCommunityIcons.glyphMap; items: Hotline[] };

const nationalHotline: Hotline = { name: 'Unified Emergency Hotline', number: '911', displayNumber: '911', icon: 'phone-alert', note: 'Police, fire, medical, and rescue' };
const PNPHotline: Hotline = { name: 'Philippine National Police', number: '117', displayNumber: '117', icon: 'police-badge' };
const redCrossHotline: Hotline = { name: 'Philippine Red Cross', number: '143', displayNumber: '143', icon: 'medical-bag' };

function toHotline(contact: LocalHotline): Hotline {
  const icon = contact.group === 'police' ? 'police-badge' : contact.group === 'fire' ? 'fire-truck' : contact.group === 'medical' ? 'medical-bag' : 'lifebuoy';
  return { name: contact.name, number: contact.dialNumber, displayNumber: contact.displayNumber, icon, note: contact.note };
}

export default function CommunicationScreen() {
  const { colors, spacing } = useTheme();
  const { municipalityName } = useDeviceLocation();
  const [expanded, setExpanded] = useState('emergency');
  const directory = getLocalHotlineDirectory(municipalityName);

  const groups = useMemo<HotlineGroup[]>(() => {
    const contacts = directory?.contacts ?? [];
    const byGroup = (group: LocalHotline['group']) => contacts.filter(contact => contact.group === group).map(toHotline);
    return [
      { id: 'emergency', title: 'Immediate emergency', icon: 'phone-alert', items: [nationalHotline] },
      { id: 'police', title: directory ? `${directory.municipality} Police` : 'Police', icon: 'police-badge', items: byGroup('police').length ? byGroup('police') : [PNPHotline] },
      { id: 'fire', title: directory ? `${directory.municipality} Fire & Rescue` : 'Fire & rescue', icon: 'fire-truck', items: byGroup('fire').length ? byGroup('fire') : [{ ...nationalHotline, name: 'Fire emergency', icon: 'fire-truck' }] },
      { id: 'disaster', title: directory ? `${directory.municipality} MDRRMO` : 'Disaster response', icon: 'lifebuoy', items: byGroup('disaster').length ? byGroup('disaster') : [{ ...nationalHotline, name: 'Emergency response', icon: 'lifebuoy' }] },
      { id: 'medical', title: directory ? `${directory.municipality} Medical` : 'Medical & relief', icon: 'medical-bag', items: [...byGroup('medical'), ...(!byGroup('medical').length ? [redCrossHotline] : [])] },
    ];
  }, [directory]);

  const call = async (number: string) => {
    try { await Linking.openURL(`tel:${number}`); }
    catch { Alert.alert('Unable to open phone', `Please dial ${number} directly.`); }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView contentContainerStyle={[styles.scrollContent, { paddingHorizontal: spacing.base, paddingTop: spacing.md }]}>
        <View style={styles.pageContainer}>
          <ScreenHeader
            title="Emergency help"
            subtitle={directory ? `${directory.municipality} hotline directory` : 'Verified emergency hotlines'}
          />

          <SectionTitle title="Send SOS" subtitle="Share your GPS coordinates with responders" />
          <Card style={{ borderColor: colors.secondary, borderWidth: 1.5, marginBottom: 4 }}>
            <DistressSignalButton />
          </Card>

          <SectionTitle title="Hotline directory" subtitle="Tap Call to dial directly" />
          {groups.map(group => {
            const isOpen = expanded === group.id;
            return (
              <Card key={group.id} style={styles.groupCard}>
                <Pressable accessibilityRole="button" accessibilityState={{ expanded: isOpen }} onPress={() => setExpanded(isOpen ? '' : group.id)} style={styles.groupHeader}>
                  <IconTile
                    name={group.icon}
                    color={group.id === 'emergency' ? colors.danger : colors.primary}
                    backgroundColor={group.id === 'emergency' ? colors.dangerSurface : colors.blueSurface}
                  />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[styles.groupTitle, { color: colors.text }]}>{group.title}</Text>
                    <Text style={[styles.groupMeta, { color: colors.muted }]}>
                      {group.items.length === 1 ? group.items[0].displayNumber : `${group.items.length} contacts`}
                    </Text>
                  </View>
                  <MaterialCommunityIcons name={isOpen ? 'chevron-up' : 'chevron-down'} size={22} color={colors.muted} />
                </Pressable>
                {isOpen ? (
                  <View style={[styles.groupContent, { borderTopColor: colors.border }]}>
                    {group.items.map((item, itemIndex) => (
                      <View key={`${item.number}-${itemIndex}`} style={[styles.hotlineRow, itemIndex > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={[styles.contactName, { color: colors.text }]}>{item.name}</Text>
                          {item.note ? <Text style={[styles.noteText, { color: colors.muted }]}>{item.note}</Text> : null}
                          <Text style={[styles.number, { color: colors.primary }]}>{item.displayNumber}</Text>
                        </View>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Call ${item.name} at ${item.displayNumber}`}
                          onPress={() => { void call(item.number); }}
                          style={[styles.callButton, { borderColor: colors.primary, backgroundColor: colors.navy }]}
                        >
                          <MaterialCommunityIcons name="phone" size={16} color="#FFFFFF" />
                          <Text style={styles.callButtonText}>Call</Text>
                        </Pressable>
                      </View>
                    ))}
                  </View>
                ) : null}
              </Card>
            );
          })}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  scrollContent: { paddingBottom: 32 },
  pageContainer: { width: '100%', maxWidth: 880, alignSelf: 'center' },
  groupCard: { paddingHorizontal: 14, paddingVertical: 0, marginBottom: 10 },
  groupHeader: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: 12 },
  groupTitle: { fontSize: 15, fontWeight: '700' },
  groupMeta: { fontSize: 12, marginTop: 2 },
  groupContent: { borderTopWidth: 1 },
  hotlineRow: { minHeight: 74, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 10 },
  contactName: { fontSize: 14, fontWeight: '700' },
  noteText: { fontSize: 11, marginTop: 2 },
  number: { fontSize: 16, fontWeight: '800', marginTop: 4 },
  callButton: { minHeight: 42, minWidth: 78, borderRadius: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  callButtonText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
});
