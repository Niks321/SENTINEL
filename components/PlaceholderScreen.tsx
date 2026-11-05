import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from './Button';
import { Card } from './Card';
import { IconTile } from './IconTile';
import { ScreenHeader } from './ScreenHeader';
import { useTheme } from '../theme';

type Props = {
  title: string;
  subtitle: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  noticeTitle: string;
  message: string;
  actionTitle: string;
  onAction: () => void;
  actionVariant?: 'primary' | 'secondary' | 'danger' | 'outline';
};

export function PlaceholderScreen({ title, subtitle, icon, noticeTitle, message, actionTitle, onAction, actionVariant = 'primary' }: Props) {
  const { colors, spacing, typography } = useTheme();
  return <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
    <ScrollView contentContainerStyle={[styles.content, { padding: spacing.base }]}>
      <ScreenHeader title={title} subtitle={subtitle} />
      <View style={styles.center}>
        <Card style={[styles.card, { paddingVertical: spacing.xl, paddingHorizontal: spacing.lg }]}>
          <IconTile name={icon} color={colors.muted} backgroundColor={colors.surfaceAlt} size={56} iconSize={30} />
          <Text style={{ color: colors.text, fontSize: typography.section, fontWeight: '600', textAlign: 'center', marginTop: spacing.base }}>{noticeTitle}</Text>
          <Text style={{ color: colors.muted, fontSize: typography.body, lineHeight: 20, textAlign: 'center', marginTop: spacing.xs }}>{message}</Text>
        </Card>
        <Button title={actionTitle} variant={actionVariant} onPress={onAction} style={{ marginTop: spacing.base }} />
      </View>
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  content: { flexGrow: 1 },
  center: { flex: 1, justifyContent: 'center' },
  card: { alignItems: 'center' },
});
