import { Pressable, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { NO_SUPPORT_NEEDS, SUPPORT_NEED_OPTIONS, toggleSupportNeed } from '../data/supportNeeds';
import { useTheme } from '../theme';

export function SupportNeedsOptions({ value, onChange }: { value: string[]; onChange: (value: string[]) => void }) {
  const { colors, spacing, radius, typography } = useTheme();
  return <View style={{ gap: spacing.xs }}>
    {SUPPORT_NEED_OPTIONS.map(option => {
      const selected = value.includes(option);
      return <Pressable
        key={option}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: selected }}
        onPress={() => onChange(toggleSupportNeed(value, option))}
        style={{ minHeight: 48, borderWidth: 1, borderRadius: radius.button, paddingHorizontal: spacing.sm, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderColor: selected ? colors.primary : colors.border, backgroundColor: selected ? colors.blueSurface : colors.surface }}
      >
        <MaterialCommunityIcons name={selected ? 'checkbox-marked' : 'checkbox-blank-outline'} size={20} color={selected ? colors.primary : colors.muted} />
        <Text style={{ flex: 1, color: colors.text, fontSize: typography.caption, fontWeight: '600' }}>{option === NO_SUPPORT_NEEDS ? 'No additional assistance needs' : option}</Text>
      </Pressable>;
    })}
  </View>;
}
