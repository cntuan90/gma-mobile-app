import { ANDROID_PUSH_CHANNEL_ID } from "@/constants/pushNotificationChannel";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

let ensured = false;

/**
 * Creates/updates the FCM channel so out-of-app pushes can show heads-up banners.
 * Must match Cloud Functions `ANDROID_PUSH_CHANNEL_ID` (`gma-default`).
 */
export async function ensureAndroidNotificationChannel(): Promise<void> {
  if (ensured || Platform.OS !== "android") return;
  ensured = true;

  await Notifications.setNotificationChannelAsync(ANDROID_PUSH_CHANNEL_ID, {
    name: "GMA Connect",
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 200, 200, 200],
    enableVibrate: true,
    showBadge: true,
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    bypassDnd: false,
  });
}
