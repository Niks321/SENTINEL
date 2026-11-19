import { StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../theme';
export function ScreenHeader({ title, subtitle, right, eyebrow = 'CITIZEN SERVICES' }: { title: string; subtitle?: string; right?: React.ReactNode; eyebrow?: string }) {
  const { colors, spacing, typography } = useTheme();
  return <View style={[styles.wrapper, { backgroundColor: colors.navy, marginBottom: spacing.lg }]}>
    <View style={styles.topline}>
      <View style={styles.brand}>
        <View style={[styles.brandMark, { backgroundColor: colors.secondary }]}><MaterialCommunityIcons name="shield-check" size={15} color={colors.navy} /></View>
        <Text style={styles.kicker}>{`SENTINEL  /  ${eyebrow}`}</Text>
      </View>
      {right}
    </View>
    <Text style={[styles.title, { fontSize: typography.title }]}>{title}</Text>
    {subtitle ? <Text style={[styles.subtitle, { fontSize: typography.body }]}>{subtitle}</Text> : null}
    <View style={styles.accentLine} />
  </View>;
}
const styles = StyleSheet.create({
  wrapper: { marginHorizontal: -16, marginTop: -12, paddingHorizontal: 20, paddingTop: 18, paddingBottom: 22, borderBottomLeftRadius: 25, borderBottomRightRadius: 25, overflow: 'hidden' },
  topline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 36, marginBottom: 17 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  brandMark: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  kicker: { color: '#D6E0E8', fontSize: 9, fontWeight: '900', letterSpacing: 1.05 },
  title: { color: '#FFFFFF', fontWeight: '800', letterSpacing: -0.8 },
  subtitle: { color: '#CFD9E2', lineHeight: 20, marginTop: 6 },
  accentLine: { position: 'absolute', height: 4, width: 74, right: 20, bottom: 0, backgroundColor: '#FF6B35', borderTopLeftRadius: 4, borderTopRightRadius: 4 },
});
