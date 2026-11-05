import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme';
export function ListRow({ title, subtitle, icon, trailing, onPress }: { title: string; subtitle?: string; icon?: React.ReactNode; trailing?: React.ReactNode; onPress?: () => void }) { const { colors } = useTheme(); return <Pressable onPress={onPress} disabled={!onPress} style={styles.row}>{icon}<View style={{ flex: 1 }}><Text style={{ color: colors.text, fontSize: 14, fontWeight: '600' }}>{title}</Text>{subtitle ? <Text style={{ color: colors.muted, fontSize: 12, marginTop: 4 }}>{subtitle}</Text> : null}</View>{trailing}</Pressable>; }
const styles = StyleSheet.create({ row: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 } });
