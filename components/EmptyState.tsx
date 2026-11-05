import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../theme';
export function EmptyState({ title, message, icon, style }: { title: string; message: string; icon?: keyof typeof MaterialCommunityIcons.glyphMap; style?: StyleProp<ViewStyle> }) {
  const { colors, spacing, typography } = useTheme();
  return <View style={[styles.wrap, { padding: spacing.lg, gap: spacing.sm }, style]}>
    {icon ? <MaterialCommunityIcons name={icon} size={24} color={colors.muted} /> : null}
    <Text style={[styles.title, { color: colors.text, fontSize: typography.section }]}>{title}</Text>
    <Text style={{ color: colors.muted, fontSize: typography.caption, textAlign: 'center', lineHeight: 18 }}>{message}</Text>
  </View>;
}
const styles = StyleSheet.create({ wrap: { alignItems: 'center', justifyContent: 'center' }, title: { fontWeight: '600', textAlign: 'center' } });
