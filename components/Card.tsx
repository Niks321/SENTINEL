import { PropsWithChildren } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { useTheme } from '../theme';
export function Card({ children, style }: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) { const { colors, radius, spacing } = useTheme(); return <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.card, padding: spacing.base }, style]}>{children}</View>; }
const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    shadowColor: '#16324F',
    shadowOpacity: 0.04,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
});
