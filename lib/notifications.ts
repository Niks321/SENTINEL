import { isRunningInExpoGo } from 'expo';
import { Platform, Vibration } from 'react-native';

export const ALERT_CHANNEL_ID = 'sentinel-alerts';

type NotificationsModule = typeof import('expo-notifications');
let notificationsModule: Promise<NotificationsModule | null> | null = null;
let handlerConfigured = false;

/**
 * Expo Go does not include the native notification module required by this
 * SDK version, and the web implementation cannot receive native push tokens.
 * Keep the package out of the module graph until a supported native app needs it.
 */
export async function loadNotificationsModule(): Promise<NotificationsModule | null> {
  if (Platform.OS === 'web' || isRunningInExpoGo()) return null;

  notificationsModule ??= import('expo-notifications')
    .then(module => {
      if (!handlerConfigured) {
        module.setNotificationHandler({
          handleNotification: async () => ({
            shouldShowBanner: true,
            shouldShowList: true,
            shouldPlaySound: true,
            shouldSetBadge: true,
          }),
        });
        handlerConfigured = true;
      }
      return module;
    })
    .catch(error => {
      console.warn('Native notifications are unavailable in this app build.', error);
      notificationsModule = null;
      return null;
    });

  return notificationsModule;
}

export async function prepareAlertNotifications() {
  const notifications = await loadNotificationsModule();
  if (!notifications) return { notifications: null, granted: false, canAskAgain: false };

  if (Platform.OS === 'android') {
    await notifications.setNotificationChannelAsync(ALERT_CHANNEL_ID, {
      name: 'Emergency alerts',
      description: 'Critical warnings, evacuation notices, and distress updates from SENTINEL',
      importance: notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 500, 200, 500, 200, 500],
      sound: 'amber_alert.mp3',
      enableVibrate: true,
      enableLights: true,
      lightColor: '#FF6B35',
      bypassDnd: true,
      lockscreenVisibility: notifications.AndroidNotificationVisibility?.PUBLIC,
      ...(notifications.AndroidAudioUsage
        ? {
            audioAttributes: {
              usage: notifications.AndroidAudioUsage.ALARM,
              contentType: notifications.AndroidAudioContentType.SONIFICATION,
            },
          }
        : {}),
    });
  }

  const current = await notifications.getPermissionsAsync();
  if (current.granted) return { notifications, granted: true, canAskAgain: current.canAskAgain };

  try {
    const permission = await notifications.requestPermissionsAsync({
      ios: {
        allowAlert: true,
        allowBadge: true,
        allowSound: true,
        allowCriticalAlerts: true,
      },
    });
    return { notifications, granted: permission.granted, canAskAgain: permission.canAskAgain };
  } catch {
    const fallback = await notifications.requestPermissionsAsync();
    return { notifications, granted: fallback.granted, canAskAgain: fallback.canAskAgain };
  }
}

export async function triggerLocalEmergencyNotification(params: {
  title: string;
  body: string;
  data?: Record<string, unknown>;
}) {
  if (Platform.OS !== 'web') {
    try {
      Vibration.vibrate([0, 450, 200, 450], false);
    } catch {
      // Ignore if vibration is unsupported on this device.
    }
  }
  const { notifications, granted } = await prepareAlertNotifications();
  if (!notifications || !granted) return;

  try {
    await notifications.scheduleNotificationAsync({
      content: {
        title: params.title,
        body: params.body,
        sound: 'amber_alert.mp3',
        priority: notifications.AndroidNotificationPriority.MAX,
        sticky: false,
        autoDismiss: true,
        data: params.data ?? {},
        ...(Platform.OS === 'ios' ? { interruptionLevel: 'critical' as const } : {}),
      },
      trigger: null,
    });
  } catch (error) {
    console.warn('Could not schedule local emergency notification.', error);
  }
}

export async function clearDeliveredEmergencyNotifications() {
  const notifications = await loadNotificationsModule();
  if (!notifications) return;
  try {
    await notifications.dismissAllNotificationsAsync();
  } catch {
    // Ignore if unsupported on this platform/build.
  }
}
