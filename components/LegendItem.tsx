import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme';
export function LegendItem({ label, color, circle }: { label: string; color: string; circle?: boolean }) { const { colors } = useTheme(); return <View style={styles.row}><View style={{ width: 10, height: 10, borderRadius: circle ? 5 : 2, backgroundColor: color }} /><Text style={{ color: colors.text, fontSize: 12 }}>{label}</Text></View>; }
const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: 7, marginVertical: 4 } });
