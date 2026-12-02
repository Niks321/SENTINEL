import { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../theme';
import { toggleSupportNeed } from '../data/supportNeeds';
import type { SelectOption } from './SelectField';
import { authPalette } from './AuthScreenLayout';

type Props = {
  label: string;
  placeholder: string;
  value: string[];
  options: SelectOption[];
  onChange: (value: string[]) => void;
  hint?: string;
  variant?: 'default' | 'auth';
};

export function MultiSelectField({ label, placeholder, value, options, onChange, hint, variant = 'default' }: Props) {
  const { colors, spacing, radius, typography } = useTheme();
  const isAuth = variant === 'auth';
  const [visible, setVisible] = useState(false);
  const selectedLabels = useMemo(() => options.filter(option => value.includes(option.value)).map(option => option.label), [options, value]);
  const summary = selectedLabels.length > 2
    ? `${selectedLabels.slice(0, 2).join(', ')} +${selectedLabels.length - 2}`
    : selectedLabels.join(', ');

  return <View style={{ marginBottom: spacing.base }}>
    <Text style={[styles.label, { color: isAuth ? authPalette.navy : colors.text, fontSize: typography.body }]}>{label}</Text>
    {hint ? <Text style={[styles.fieldHint, { color: colors.muted, fontSize: typography.caption }]}>{hint}</Text> : null}
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded: visible }}
      onPress={() => setVisible(true)}
      style={({ pressed }) => [styles.trigger, { borderColor: visible && isAuth ? authPalette.orange : isAuth ? authPalette.border : colors.border, backgroundColor: isAuth ? '#F8F9FC' : colors.surface, borderRadius: isAuth ? 12 : radius.button, opacity: pressed ? 0.82 : 1 }]}
    >
      <Text numberOfLines={2} style={[styles.value, { color: summary ? (isAuth ? authPalette.navy : colors.text) : colors.muted, fontSize: typography.body }]}>{summary || placeholder}</Text>
      <MaterialCommunityIcons name="chevron-down" size={22} color={colors.muted} />
    </Pressable>

    <Modal visible={visible} transparent animationType="slide" onRequestClose={() => setVisible(false)}>
      <View style={styles.backdrop}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close selector" onPress={() => setVisible(false)} style={StyleSheet.absoluteFill} />
        <View style={[styles.sheet, { backgroundColor: colors.surface }]}>
          <View style={[styles.sheetHeader, { borderBottomColor: colors.border }]}>
            <View>
              <Text style={[styles.sheetTitle, { color: colors.text, fontSize: typography.section }]}>{label}</Text>
              <Text style={[styles.sheetHint, { color: colors.muted, fontSize: typography.caption }]}>Choose all that apply</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Done" onPress={() => setVisible(false)} style={styles.doneButton}>
              <Text style={{ color: colors.primary, fontWeight: '800' }}>Done</Text>
            </Pressable>
          </View>
          <FlatList
            data={options}
            keyExtractor={item => item.value}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => {
              const selected = value.includes(item.value);
              return <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: selected }}
                onPress={() => onChange(toggleSupportNeed(value, item.value))}
                style={({ pressed }) => [styles.option, { borderBottomColor: colors.border, backgroundColor: selected ? colors.blueSurface : colors.surface, opacity: pressed ? 0.8 : 1 }]}
              >
                <Text style={[styles.optionText, { color: selected ? colors.primary : colors.text, fontSize: typography.body }]}>{item.label}</Text>
                <MaterialCommunityIcons name={selected ? 'checkbox-marked' : 'checkbox-blank-outline'} size={22} color={selected ? colors.primary : colors.muted} />
              </Pressable>;
            }}
          />
        </View>
      </View>
    </Modal>
  </View>;
}

const styles = StyleSheet.create({
  label: { fontWeight: '700', marginBottom: 8 },
  fieldHint: { lineHeight: 17, marginTop: -3, marginBottom: 9 },
  trigger: { minHeight: 58, borderWidth: 1.5, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 15, gap: 10 },
  value: { flex: 1, lineHeight: 19 },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(9, 24, 42, 0.52)' },
  sheet: { height: '72%', maxHeight: '84%', borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingBottom: 12 },
  sheetHeader: { minHeight: 72, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth },
  sheetTitle: { fontWeight: '800' },
  sheetHint: { marginTop: 3 },
  doneButton: { minWidth: 54, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  option: { minHeight: 58, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth, gap: 12 },
  optionText: { flex: 1, fontWeight: '600' },
});
