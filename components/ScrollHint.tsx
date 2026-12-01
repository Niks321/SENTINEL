import { useCallback } from 'react';
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent } from 'react-native';

export function useScrollHint() {
  const onLayout = useCallback((_event: LayoutChangeEvent) => undefined, []);
  const onContentSizeChange = useCallback((_width: number, _height: number) => undefined, []);
  const onScroll = useCallback((_event: NativeSyntheticEvent<NativeScrollEvent>) => undefined, []);

  return { visible: false, onLayout, onContentSizeChange, onScroll, scrollEventThrottle: 100 as const };
}

export function ScrollHint(_props: { visible?: boolean }) {
  return null;
}
