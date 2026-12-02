import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

const ONBOARDING_KEY = 'sentinel.onboarding.completed.v3';

type OnboardingValue = {
  completed: boolean;
  loading: boolean;
  completeOnboarding: () => Promise<void>;
};

const OnboardingContext = createContext<OnboardingValue>({
  completed: false,
  loading: true,
  completeOnboarding: async () => undefined,
});

export function OnboardingProvider({ children }: { children: ReactNode }) {
  const [completed, setCompleted] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(ONBOARDING_KEY)
      .then(value => {
        if (active) setCompleted(value === 'yes');
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const completeOnboarding = useCallback(async () => {
    await AsyncStorage.setItem(ONBOARDING_KEY, 'yes').catch(() => undefined);
    setCompleted(true);
  }, []);

  const value = useMemo(() => ({ completed, loading, completeOnboarding }), [completed, loading, completeOnboarding]);
  return <OnboardingContext.Provider value={value}>{children}</OnboardingContext.Provider>;
}

export function useOnboarding() {
  return useContext(OnboardingContext);
}
