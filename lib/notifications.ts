import { isRunningInExpoGo } from 'expo';
import { Platform } from 'react-native';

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
  if (!notifications) return { notifications: null, granted: false };

  if (Platform.OS === 'android') {
    await notifications.setNotificationChannelAsync(ALERT_CHANNEL_ID, {
      name: 'Emergency alerts',
      description: 'Warnings and announcements from SENTINEL responders',
      importance: notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 300, 150, 300],
      sound: 'amber_alert.mp3',
      enableVibrate: true,
    });
  }

  const current = await notifications.getPermissionsAsync();
  const permission = current.granted ? current : await notifications.requestPermissionsAsync();
  return { notifications, granted: permission.granted };
}
