import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme';
export function StatusChip({ label, tone = 'primary' }: { label: string; tone?: 'primary' | 'success' | 'danger' | 'secondary' }) { const { colors } = useTheme(); const color = colors[tone]; return <View style={[styles.wrap, { backgroundColor: tone === 'success' ? colors.successSurface : tone === 'danger' ? colors.dangerSurface : tone === 'secondary' ? colors.secondarySurface : colors.blueSurface }]}><Text style={{ color, fontSize: 12, fontWeight: '600' }}>{label}</Text></View>; }
const styles = StyleSheet.create({ wrap: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, alignSelf: 'flex-start' } });
