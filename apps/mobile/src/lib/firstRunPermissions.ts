import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { setPushNotificationsEnabledPreference } from './pushNotifications';

const FIRST_RUN_PERMISSIONS_KEY = 'yt_first_run_permissions_requested_v1';
let requestInFlight: Promise<void> | null = null;

async function requestFirstRunPermissionsOnce(): Promise<void> {
  if (await SecureStore.getItemAsync(FIRST_RUN_PERMISSIONS_KEY) === 'true') return;

  try {
    let permission = await Location.getForegroundPermissionsAsync();
    if (!permission.granted && permission.canAskAgain) {
      permission = await Location.requestForegroundPermissionsAsync();
    }
  } catch {
    // The location feature will offer its own permission retry when it is used.
  }

  let notificationsGranted = false;
  try {
    let permission = await Notifications.getPermissionsAsync();
    if (!permission.granted && permission.canAskAgain) {
      permission = await Notifications.requestPermissionsAsync();
    }
    notificationsGranted = permission.granted;
  } catch {
    // Push settings can retry permission and registration later.
  }

  await setPushNotificationsEnabledPreference(notificationsGranted).catch(() => {});
  await SecureStore.setItemAsync(FIRST_RUN_PERMISSIONS_KEY, 'true').catch(() => {});
}

export function requestFirstRunPermissions(): Promise<void> {
  if (!requestInFlight) {
    requestInFlight = requestFirstRunPermissionsOnce().finally(() => {
      requestInFlight = null;
    });
  }
  return requestInFlight;
}
