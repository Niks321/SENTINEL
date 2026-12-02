import type { ReactNode } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';

export const authPalette = {
  navy: '#10294A',
  surface: '#E5E7F0',
  orange: '#FF6B18',
  white: '#FFFFFF',
  muted: '#5C6F86',
  border: '#C9D1E0',
};

export function AuthScreenLayout({
  title,
  subtitle,
  children,
  footer,
  onBack,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
  onBack?: () => void;
}) {
  return <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
    <KeyboardAvoidingView style={styles.keyboard} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.content}>
          {onBack ? <Pressable accessibilityRole="button" accessibilityLabel="Back to login" onPress={onBack} style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}>
            <MaterialCommunityIcons name="arrow-left" size={18} color={authPalette.white} />
            <Text style={styles.backText}>Back</Text>
          </Pressable> : null}

          <View style={styles.brandHeader}>
            <Image source={require('../assets/sentinel-mark.png')} resizeMode="contain" style={styles.logo} />
            <View style={styles.brandCopy}>
              <Text style={styles.wordmark}>SENTINEL</Text>
              <Text style={styles.brandCaption}>EMERGENCY LIFELINE RESPONSE</Text>
            </View>
          </View>

          <View style={styles.card}>
            <Text accessibilityRole="header" style={styles.title}>{title}</Text>
            <Text style={styles.subtitle}>{subtitle}</Text>
            <View style={styles.formContent}>{children}</View>
          </View>

          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: authPalette.navy },
  keyboard: { flex: 1 },
  scrollContent: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 18, paddingVertical: 24 },
  content: { width: '100%', maxWidth: 480, gap: 17 },
  backButton: { minHeight: 38, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 4 },
  backText: { color: authPalette.white, fontSize: 13, fontWeight: '700' },
  brandHeader: { minHeight: 64, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 },
  logo: { width: 58, height: 58 },
  brandCopy: { gap: 3 },
  wordmark: { color: authPalette.white, fontSize: 21, fontWeight: '900', letterSpacing: 1.6 },
  brandCaption: { color: '#CFD9E7', fontSize: 9, fontWeight: '800', letterSpacing: 1.1 },
  card: { backgroundColor: authPalette.surface, borderRadius: 22, borderWidth: 1, borderColor: '#F5F6FA', padding: 20, shadowColor: '#06182B', shadowOpacity: 0.22, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 5 },
  title: { color: authPalette.navy, fontSize: 25, lineHeight: 31, fontWeight: '900', letterSpacing: -0.5 },
  subtitle: { color: '#4E6279', fontSize: 13, lineHeight: 19, marginTop: 5 },
  formContent: { marginTop: 20 },
  footer: { alignItems: 'center', gap: 12 },
  pressed: { opacity: 0.75 },
});
