import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme';
export function SectionTitle({ title, subtitle, action }: { title: string; subtitle?: string; action?: React.ReactNode }) { const { colors, typography } = useTheme(); return <View style={[styles.row]}><View style={styles.copy}><View style={styles.headingRow}><View style={[styles.accent, { backgroundColor: colors.secondary }]} /><Text style={[styles.title, { color: colors.text, fontSize: typography.section }]}>{title}</Text></View>{subtitle ? <Text style={[styles.subtitle, { color: colors.muted, fontSize: typography.caption }]}>{subtitle}</Text> : null}</View>{action}</View>; }
const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, marginTop: 22 },
  copy: { flex: 1, gap: 4 },
  headingRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  accent: { width: 4, height: 18, borderRadius: 2 },
  title: { fontWeight: '800', letterSpacing: -0.3 },
  subtitle: { lineHeight: 18, marginTop: 1, paddingLeft: 13 },
});
