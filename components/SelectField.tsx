import { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../theme';
import { authPalette } from './AuthScreenLayout';

export type SelectOption = { label: string; value: string };

type Props = {
  label: string;
  placeholder: string;
  value: string;
  options: SelectOption[];
  onSelect: (value: string) => void;
  disabled?: boolean;
  loading?: boolean;
  hint?: string;
  error?: string;
  searchable?: boolean;
  variant?: 'default' | 'auth';
};

export function SelectField({ label, placeholder, value, options, onSelect, disabled, loading, hint, error, searchable = false, variant = 'default' }: Props) {
  const { colors, spacing, radius, typography } = useTheme();
  const isAuth = variant === 'auth';
  const [visible, setVisible] = useState(false);
  const [query, setQuery] = useState('');
  const selected = options.find(option => option.value === value);
  const filtered = useMemo(() => {
    const search = query.trim().toLocaleLowerCase();
    return search ? options.filter(option => option.label.toLocaleLowerCase().includes(search)) : options;
  }, [options, query]);

  const close = () => {
    setVisible(false);
    setQuery('');
  };

  return <View style={{ marginBottom: spacing.base }}>
    <Text style={[styles.label, { color: isAuth ? authPalette.navy : colors.text, fontSize: typography.body }]}>{label}</Text>
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled, expanded: visible }}
      disabled={disabled}
      onPress={() => setVisible(true)}
      style={({ pressed }) => [styles.trigger, { borderColor: error ? colors.danger : visible && isAuth ? authPalette.orange : isAuth ? authPalette.border : colors.border, backgroundColor: isAuth ? '#F8F9FC' : colors.surface, borderRadius: isAuth ? 12 : radius.button, opacity: disabled ? 0.55 : pressed ? 0.8 : 1 }]}
    >
      <Text numberOfLines={1} style={[styles.value, { color: selected ? (isAuth ? authPalette.navy : colors.text) : colors.muted, fontSize: typography.body }]}>{selected?.label ?? placeholder}</Text>
      {loading ? <ActivityIndicator size="small" color={colors.primary} /> : <MaterialCommunityIcons name="chevron-down" size={22} color={colors.muted} />}
    </Pressable>
    {error ? <Text accessibilityRole="alert" style={[styles.error, { color: colors.danger, fontSize: typography.caption }]}>{error}</Text> : null}
    {hint ? <Text style={[styles.hint, { color: colors.muted, fontSize: typography.caption }]}>{hint}</Text> : null}

    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <View style={styles.backdrop}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close selector" onPress={close} style={StyleSheet.absoluteFill} />
        <View style={[styles.sheet, { backgroundColor: colors.surface }]}>
          <View style={[styles.sheetHeader, { borderBottomColor: colors.border }]}>
          <Text style={[styles.sheetTitle, { color: colors.text, fontSize: typography.section }]}>{label}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close selector" onPress={close} style={styles.closeButton}>
              <MaterialCommunityIcons name="close" size={22} color={colors.text} />
            </Pressable>
          </View>
          {searchable ? <View style={[styles.searchWrap, { borderColor: colors.border, backgroundColor: colors.background, borderRadius: radius.button }]}>
            <MaterialCommunityIcons name="magnify" size={19} color={colors.muted} />
            <TextInput value={query} onChangeText={setQuery} placeholder={`Search ${label.toLowerCase()}`} placeholderTextColor={colors.muted} style={[styles.search, { color: colors.text, fontSize: typography.body }]} autoCorrect={false} />
          </View> : null}
          <FlatList
            data={filtered}
            keyExtractor={item => item.value}
            style={styles.optionsList}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={<Text style={[styles.empty, { color: colors.muted, fontSize: typography.caption }]}>{loading ? 'Loading…' : hint ?? 'No options available.'}</Text>}
            renderItem={({ item }) => {
              const isSelected = item.value === value;
              return <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                onPress={() => { onSelect(item.value); close(); }}
                style={({ pressed }) => [styles.option, { borderBottomColor: colors.border, backgroundColor: isSelected ? colors.blueSurface : colors.surface, opacity: pressed ? 0.75 : 1 }]}
              >
                <Text style={{ color: isSelected ? colors.primary : colors.text, fontSize: typography.body }}>{item.label}</Text>
                {isSelected ? <MaterialCommunityIcons name="check" size={20} color={colors.primary} /> : null}
              </Pressable>;
            }}
          />
        </View>
      </View>
    </Modal>
  </View>;
}

const styles = StyleSheet.create({
  label: { fontWeight: '600', marginBottom: 6 },
  trigger: { minHeight: 50, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, gap: 10 },
  value: { flex: 1 },
  hint: { lineHeight: 17, marginTop: 5 },
  error: { lineHeight: 17, marginTop: 4 },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.38)' },
  sheet: { height: '72%', maxHeight: '82%', borderTopLeftRadius: 16, borderTopRightRadius: 16, paddingBottom: 12 },
  sheetHeader: { minHeight: 58, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth },
  sheetTitle: { fontWeight: '600' },
  closeButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  searchWrap: { minHeight: 46, borderWidth: 1, borderRadius: 10, margin: 16, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
  search: { flex: 1, minHeight: 44 },
  optionsList: { flex: 1 },
  option: { minHeight: 52, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth },
  empty: { textAlign: 'center', paddingHorizontal: 20, paddingVertical: 24 },
});
