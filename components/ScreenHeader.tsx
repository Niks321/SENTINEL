import { StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../theme';

export function ScreenHeader({
  title,
  subtitle,
  right,
  eyebrow = 'CITIZEN SERVICES',
}: {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
  eyebrow?: string;
}) {
  const { colors, typography } = useTheme();
  return (
    <View style={[styles.wrapper, { backgroundColor: colors.navy }]}>
      <View style={styles.topline}>
        <View style={styles.brand}>
          <View style={[styles.brandMark, { backgroundColor: colors.secondary }]}>
            <MaterialCommunityIcons name="shield-check" size={16} color={colors.navy} />
          </View>
          <Text numberOfLines={1} style={styles.kicker}>
            {`SENTINEL · ${eyebrow}`}
          </Text>
        </View>
        {right ? <View style={styles.rightSlot}>{right}</View> : null}
      </View>
      <Text style={[styles.title, { fontSize: typography.title }]}>{title}</Text>
      {subtitle ? (
        <Text style={[styles.subtitle, { fontSize: typography.body }]}>{subtitle}</Text>
      ) : null}
      <View style={[styles.accentBar, { backgroundColor: colors.secondary }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    borderRadius: 20,
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 18,
    marginBottom: 16,
    overflow: 'hidden',
  },
  topline: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 12,
  },
  brand: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  brandMark: {
    width: 28,
    height: 28,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kicker: {
    flex: 1,
    color: '#D6E0E8',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.1,
  },
  rightSlot: {
    flexShrink: 0,
  },
  title: {
    color: '#FFFFFF',
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  subtitle: {
    color: '#CFD9E2',
    lineHeight: 20,
    marginTop: 4,
  },
  accentBar: {
    height: 3,
    width: 48,
    borderRadius: 2,
    marginTop: 14,
  },
});
