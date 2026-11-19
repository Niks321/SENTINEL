import { ActivityIndicator, Pressable, StyleProp, StyleSheet, Text, ViewStyle } from 'react-native';
import { useTheme } from '../theme';
type Props = { title: string; onPress?: () => void; variant?: 'primary' | 'secondary' | 'danger' | 'outline'; disabled?: boolean; loading?: boolean; style?: StyleProp<ViewStyle>; icon?: React.ReactNode };
export function Button({ title, onPress, variant = 'primary', disabled, loading, style, icon }: Props) {
  const { colors, radius, spacing, typography } = useTheme();
  const bg = variant === 'primary' ? colors.primary : variant === 'secondary' ? colors.secondary : variant === 'danger' ? colors.danger : 'transparent';
  const fg = variant === 'outline' ? colors.primary : variant === 'secondary' || variant === 'danger' ? colors.navy : colors.onPrimary;
  return <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled || loading} style={({ pressed }) => [styles.button, { backgroundColor: bg, borderColor: variant === 'outline' ? colors.primary : bg, borderRadius: radius.button, paddingHorizontal: spacing.base, opacity: disabled ? 0.55 : pressed ? 0.82 : 1 }, style]}>
    {loading ? <ActivityIndicator color={fg} /> : <>{icon}{!!icon && <Text style={styles.gap} /> }<Text style={[styles.text, { color: fg, fontSize: typography.body }]}>{title}</Text></>}
  </Pressable>;
}
const styles = StyleSheet.create({ button: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderWidth: 1, shadowColor: '#16324F', shadowOpacity: 0.12, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 2 }, text: { fontWeight: '700', letterSpacing: 0.1 }, gap: { width: 8 } });
