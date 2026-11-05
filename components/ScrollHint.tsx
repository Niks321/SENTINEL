import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, Text, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../theme';

export function useScrollHint() {
  const viewport = useRef(0);
  const content = useRef(0);
  const offset = useRef(0);
  const wasVisible = useRef(false);
  const [visible, setVisible] = useState(false);

  const evaluate = useCallback(() => {
    const next = content.current > viewport.current + 24 && offset.current < content.current - viewport.current - 20;
    if (next !== wasVisible.current) {
      wasVisible.current = next;
      setVisible(next);
    }
  }, []);
  const onLayout = useCallback((event: LayoutChangeEvent) => { viewport.current = event.nativeEvent.layout.height; evaluate(); }, [evaluate]);
  const onContentSizeChange = useCallback((_width: number, height: number) => { content.current = height; evaluate(); }, [evaluate]);
  const onScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => { offset.current = event.nativeEvent.contentOffset.y; evaluate(); }, [evaluate]);

  return { visible, onLayout, onContentSizeChange, onScroll, scrollEventThrottle: 100 as const };
}

export function ScrollHint({ visible }: { visible: boolean }) {
  const { colors } = useTheme();
  const [bounce] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!visible) { bounce.stopAnimation(); bounce.setValue(0); return; }
    const animation = Animated.loop(Animated.sequence([
      Animated.timing(bounce, { toValue: 5, duration: 450, easing: Easing.inOut(Easing.ease), useNativeDriver: Platform.OS !== 'web', isInteraction: false }),
      Animated.timing(bounce, { toValue: 0, duration: 450, easing: Easing.inOut(Easing.ease), useNativeDriver: Platform.OS !== 'web', isInteraction: false }),
    ]));
    animation.start();
    return () => animation.stop();
  }, [bounce, visible]);

  if (!visible) return null;
  return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.wrap, { backgroundColor: colors.surface, borderColor: colors.border }]}>
    <Text style={[styles.label, { color: colors.muted }]}>Scroll for more</Text>
    <Animated.View style={{ transform: [{ translateY: bounce }] }}><MaterialCommunityIcons name="chevron-down" size={17} color={colors.primary} /></Animated.View>
  </View>;
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', bottom: 7, alignSelf: 'center', minHeight: 34, paddingHorizontal: 12, borderRadius: 18, borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 4 },
  label: { fontSize: 11, fontWeight: '600' },
});
