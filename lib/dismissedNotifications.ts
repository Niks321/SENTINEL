import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = 'sentinel.dismissedNotifications.v1';

let memoryCache: Set<string> = new Set();
let loaded = false;
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach(listener => listener());
}

export async function loadDismissedNotificationIds(): Promise<Set<string>> {
  if (loaded) return memoryCache;
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        memoryCache = new Set(parsed.filter((item): item is string => typeof item === 'string'));
      }
    }
  } catch {
    // Ignore storage read errors; keep in-memory cache.
  }
  loaded = true;
  return memoryCache;
}

export function getDismissedNotificationIdsSnapshot(): Set<string> {
  return memoryCache;
}

export async function dismissNotificationId(id: string): Promise<void> {
  if (!id) return;
  await loadDismissedNotificationIds();
  if (memoryCache.has(id)) return;
  const next = new Set(memoryCache);
  next.add(id);
  // Keep storage bounded to the 100 most recent dismissed IDs.
  const trimmed = [...next].slice(-100);
  memoryCache = new Set(trimmed);
  notify();
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage write errors; memoryCache still holds the dismissal.
  }
}

export function subscribeDismissedNotifications(listener: () => void): () => void {
  listeners.add(listener);
  void loadDismissedNotificationIds().then(() => listener());
  return () => {
    listeners.delete(listener);
  };
}
