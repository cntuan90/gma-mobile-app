import { ANDROID_PUSH_CHANNEL_ID } from "@/constants/pushNotificationChannel";
import { ensureAndroidNotificationChannel } from "@/services/ensureAndroidNotificationChannel";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

let configured = false;

/**
 * @summary Enables OS banners when FCM arrives while the app is open (not Alert dialogs).
 */
export async function configureForegroundPushDisplay(): Promise<void> {
  if (configured) return;
  configured = true;

  await ensureAndroidNotificationChannel();

  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });

  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync(ANDROID_PUSH_CHANNEL_ID, {
      name: "GMA Connect",
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 200, 200, 200],
      enableVibrate: true,
      showBadge: true,
    });
  }
}

/**
 * @summary Shows a local heads-up banner while the app is in the foreground.
 */
export async function showForegroundPushBanner(params: {
  title: string;
  body: string;
  data?: Record<string, string>;
}): Promise<void> {
  await configureForegroundPushDisplay();

  const title = params.title.trim() || "Notification";
  const body = params.body.trim();

  await Notifications.scheduleNotificationAsync({
    content: {
      title,
      body: body || title,
      data: params.data ?? {},
      sound: true,
      ...(Platform.OS === "android"
        ? { channelId: ANDROID_PUSH_CHANNEL_ID }
        : {}),
    },
    trigger: null,
  });
}
