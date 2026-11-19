import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../theme';

export function BackButton({ label = 'Back', onPress }: { label?: string; onPress?: () => void }) {
  const { colors } = useTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={`Go back${label === 'Back' ? '' : ` to ${label}`}`} onPress={onPress ?? (() => router.back())} style={({ pressed }) => [styles.button, { opacity: pressed ? 0.72 : 1 }]}>
    <View style={[styles.icon, { backgroundColor: colors.secondarySurface }]}><MaterialCommunityIcons name="arrow-left" size={17} color={colors.secondary} /></View>
    <Text style={[styles.label, { color: colors.primary }]}>{label}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  button: { minHeight: 40, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 9, paddingRight: 13, marginBottom: 10 },
  icon: { width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 12, fontWeight: '800' },
});
