import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  getMessaging,
  hasPermission,
  requestPermission,
} from "@react-native-firebase/messaging";
import { Linking, PermissionsAndroid, Platform } from "react-native";

/** Android package from app.json — used for notification settings intent. */
export const ANDROID_APP_PACKAGE = "com.gma.grow";

/** Android 13+ (API 33) requires runtime POST_NOTIFICATIONS (see Android developer docs). */
const ANDROID_NOTIFICATION_PERMISSION_API = 33;

/**
 * @summary Per-user flag: we already showed the one-time OS notification prompt on this device.
 */
export function notificationOsPromptStorageKey(uid: string): string {
  return `notif_os_prompt_asked_${uid}`;
}

function needsAndroidNotificationRuntimePermission(): boolean {
  return (
    Platform.OS === "android" &&
    Platform.Version >= ANDROID_NOTIFICATION_PERMISSION_API
  );
}

/**
 * @summary Whether OS notification permission is granted for push on this device.
 */
export async function isMessagingPermissionGranted(): Promise<boolean> {
  if (needsAndroidNotificationRuntimePermission()) {
    try {
      return await PermissionsAndroid.check(
        PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
      );
    } catch (e) {
      console.warn("[notifications] POST_NOTIFICATIONS check failed:", e);
      return false;
    }
  }

  if (Platform.OS === "android") {
    return true;
  }

  const status = await hasPermission(getMessaging());
  return status > 0;
}

/**
 * @summary Shows the system notification permission dialog when available.
 * Android 33+: PermissionsAndroid (RN Firebase requestPermission is a no-op on Android).
 * iOS: Firebase messaging requestPermission.
 * @Returns {boolean} True if permission is granted after the request.
 */
export async function requestMessagingPermission(): Promise<boolean> {
  if (needsAndroidNotificationRuntimePermission()) {
    try {
      const result = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
      );
      return result === PermissionsAndroid.RESULTS.GRANTED;
    } catch (e) {
      console.warn("[notifications] POST_NOTIFICATIONS request failed:", e);
      return false;
    }
  }

  if (Platform.OS === "android") {
    return true;
  }

  await requestPermission(getMessaging());
  return isMessagingPermissionGranted();
}

/**
 * @summary One-time OS prompt after onboarding / first use on this device (same pattern as location).
 * @Returns {boolean} True if notifications are allowed after the prompt.
 */
export async function promptMessagingPermissionOnce(uid: string): Promise<boolean> {
  if (await isMessagingPermissionGranted()) return true;

  const key = notificationOsPromptStorageKey(uid);
  if ((await AsyncStorage.getItem(key)) === "1") return false;

  const granted = await requestMessagingPermission();
  await AsyncStorage.setItem(key, "1");
  return granted;
}

/**
 * @summary Opens the OS screen where the user can enable app notifications.
 */
export function openAppNotificationSettings(): void {
  if (Platform.OS === "android") {
    try {
      Linking.sendIntent("android.settings.APP_NOTIFICATION_SETTINGS", [
        {
          key: "android.provider.extra.APP_PACKAGE",
          value: ANDROID_APP_PACKAGE,
        },
      ]);
    } catch (e) {
      console.warn("[notifications] APP_NOTIFICATION_SETTINGS failed:", e);
      void Linking.openSettings();
    }
    return;
  }
  void Linking.openSettings();
}
