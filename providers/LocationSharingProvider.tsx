import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { AppState, type AppStateStatus } from 'react-native';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { endLiveLocation, publishLiveLocation } from '../lib/liveLocationService';
import { useAuth } from './AuthProvider';

type Value = { enabled: boolean; ready: boolean; enable: () => Promise<void>; disable: () => Promise<void> };
const Context = createContext<Value>({ enabled: false, ready: false, enable: async () => undefined, disable: async () => undefined });

export function LocationSharingProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [enabled, setEnabled] = useState(false);
  const [ready, setReady] = useState(false);
  const subscription = useRef<Location.LocationSubscription | null>(null);
  const enabledUser = useRef<string | null>(null);
  const key = user ? `sentinel-location-sharing:${user.uid}` : '';

  useEffect(() => {
    let active = true;
    setEnabled(false);
    setReady(!user);
    if (user) void AsyncStorage.getItem(key).then(value => {
      if (!active) return;
      setEnabled(value === 'enabled');
      setReady(true);
    }).catch(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, [key, user]);

  const disable = useCallback(async () => {
    if (user) await AsyncStorage.removeItem(key).catch(() => undefined);
    subscription.current?.remove();
    subscription.current = null;
    enabledUser.current = null;
    if (user) await endLiveLocation(user.uid).catch(() => undefined);
    setEnabled(false);
  }, [key, user]);

  const enable = useCallback(async () => {
    if (!user) throw new Error('Sign in to enable location sharing.');
    const permission = await Location.requestForegroundPermissionsAsync();
    if (!permission.granted) throw new Error('Allow location while using SENTINEL to share your live position with responders.');
    await AsyncStorage.setItem(key, 'enabled');
    setEnabled(true);
  }, [key, user]);

  useEffect(() => {
    if (!user || !enabled || !ready || !key) return;
    let active = true;
    let stateSubscription: ReturnType<typeof AppState.addEventListener> | null = null;

    const stop = () => {
      subscription.current?.remove();
      subscription.current = null;
      enabledUser.current = null;
      if (user) void endLiveLocation(user.uid).catch(() => undefined);
    };
    const start = async () => {
      if (!active || AppState.currentState !== 'active' || enabledUser.current === user.uid) return;
      const permission = await Location.getForegroundPermissionsAsync();
      if (!permission.granted) return;
      try {
        const first = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        if (!active || AppState.currentState !== 'active') return;
        await publishLiveLocation(user.uid, { ...first.coords, accuracy: first.coords.accuracy });
        const watch = await Location.watchPositionAsync({ accuracy: Location.Accuracy.Balanced, timeInterval: 10000, distanceInterval: 25 }, point => {
          void publishLiveLocation(user.uid, { ...point.coords, accuracy: point.coords.accuracy }).catch(() => undefined);
        });
        if (!active) { watch.remove(); return; }
        subscription.current = watch;
        enabledUser.current = user.uid;
      } catch { /* Keep sharing enabled; the profile shows that sharing needs permission or GPS. */ }
    };

    void start();
    stateSubscription = AppState.addEventListener('change', (state: AppStateStatus) => {
      if (state === 'active') void start();
      else stop();
    });
    return () => { active = false; stateSubscription?.remove(); stop(); };
  }, [enabled, key, ready, user]);

  const value = useMemo(() => ({ enabled, ready, enable, disable }), [enabled, ready, enable, disable]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useLocationSharing() { return useContext(Context); }
