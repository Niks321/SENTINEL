import { useState } from 'react';
import { StyleSheet, Text, TextInput, TextInputProps, View } from 'react-native';
import { useTheme } from '../theme';
type Props = TextInputProps & { label: string; error?: string; secureToggle?: boolean };
export function TextField({ label, error, secureToggle, secureTextEntry, style, ...props }: Props) {
  const { colors, spacing, radius, typography } = useTheme(); const [shown, setShown] = useState(false);
  return <View style={{ marginBottom: spacing.base }}><Text style={[styles.label, { color: colors.text, fontSize: typography.body }]}>{label}</Text><View style={[styles.inputWrap, { borderColor: error ? colors.danger : colors.border, backgroundColor: colors.surface, borderRadius: radius.button }]}><TextInput {...props} secureTextEntry={secureToggle ? !shown : secureTextEntry} placeholderTextColor={colors.muted} style={[styles.input, { color: colors.text, fontSize: typography.body }, style]} />{secureToggle && <Text onPress={() => setShown(!shown)} accessibilityRole="button" style={[styles.toggle, { color: colors.primary, fontSize: typography.caption }]}>{shown ? 'Hide' : 'Show'}</Text>}</View>{error ? <Text style={[styles.error, { color: colors.danger, fontSize: typography.caption }]}>{error}</Text> : null}</View>;
}
const styles = StyleSheet.create({ label: { fontWeight: '700', marginBottom: 8 }, inputWrap: { minHeight: 58, borderWidth: 1.5, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 15 }, input: { flex: 1, minHeight: 56, paddingVertical: 11 }, toggle: { fontWeight: '700', padding: 8 }, error: { marginTop: 5 } });
