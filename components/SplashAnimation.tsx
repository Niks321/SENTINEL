import { useEffect, useState } from 'react';
import { Animated, Easing, Image, Platform, StyleSheet, View } from 'react-native';

export function SplashAnimation({ ready }: { ready: boolean }) {
  const [done, setDone] = useState(false);
  const [minElapsed, setMinElapsed] = useState(false);
  const [logoScale] = useState(() => new Animated.Value(0.82));
  const [logoOpacity] = useState(() => new Animated.Value(0));
  const [pulseScale] = useState(() => new Animated.Value(0.7));
  const [pulseOpacity] = useState(() => new Animated.Value(0.55));
  const [containerOpacity] = useState(() => new Animated.Value(1));
  const useNativeDriver = Platform.OS !== 'web';

  useEffect(() => {
    const timer = setTimeout(() => setMinElapsed(true), 1550);

    Animated.parallel([
      Animated.spring(logoScale, {
        toValue: 1,
        friction: 6,
        tension: 65,
        useNativeDriver,
      }),
      Animated.timing(logoOpacity, {
        toValue: 1,
        duration: 500,
        easing: Easing.out(Easing.cubic),
        useNativeDriver,
      }),
    ]).start();

    const pulseLoop = Animated.loop(
      Animated.parallel([
        Animated.timing(pulseScale, {
          toValue: 1.55,
          duration: 1200,
          easing: Easing.out(Easing.quad),
          useNativeDriver,
        }),
        Animated.timing(pulseOpacity, {
          toValue: 0,
          duration: 1200,
          easing: Easing.out(Easing.quad),
          useNativeDriver,
        }),
      ]),
    );
    pulseLoop.start();

    return () => {
      clearTimeout(timer);
      pulseLoop.stop();
    };
  }, [logoOpacity, logoScale, pulseOpacity, pulseScale, useNativeDriver]);

  useEffect(() => {
    if (!ready || !minElapsed || done) return;
    Animated.timing(containerOpacity, {
      toValue: 0,
      duration: 400,
      easing: Easing.out(Easing.ease),
      useNativeDriver,
    }).start(({ finished }) => {
      if (finished) setDone(true);
    });
  }, [ready, minElapsed, done, containerOpacity, useNativeDriver]);

  if (done) return null;

  return (
    <Animated.View
      pointerEvents={ready && minElapsed ? 'none' : 'auto'}
      style={[styles.overlay, { opacity: containerOpacity }]}
    >
      <View style={styles.center}>
        <Animated.View
          style={[
            styles.pulseRing,
            {
              opacity: pulseOpacity,
              transform: [{ scale: pulseScale }],
            },
          ]}
        />
        <Animated.View
          style={[
            styles.logoWrap,
            {
              opacity: logoOpacity,
              transform: [{ scale: logoScale }],
            },
          ]}
        >
          <Image
            source={require('../assets/sentinel-logo.jpg')}
            style={styles.logo}
            resizeMode="contain"
            accessibilityLabel="SENTINEL Emergency Lifeline Response"
          />
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 9999,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    width: 280,
    height: 280,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pulseRing: {
    position: 'absolute',
    width: 190,
    height: 190,
    borderRadius: 95,
    borderWidth: 3,
    borderColor: '#FF6B35',
    backgroundColor: '#FF6B3514',
  },
  logoWrap: {
    width: 240,
    height: 240,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: {
    width: 230,
    height: 230,
  },
});
