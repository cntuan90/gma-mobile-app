/**
 * FcmBootstrap.tsx
 * Registers FCM, shows foreground OS banners (not Alert), and handles notification taps.
 */
import { useAuth } from "@/hooks/useAuth";
import { useUserNotificationSettings } from "@/hooks/useUserNotificationSettings";
import {
  registerUserFcmToken,
  unregisterUserFcmToken,
} from "@/services/fcmService";
import {
  configureForegroundPushDisplay,
  showForegroundPushBanner,
} from "@/services/foregroundPushDisplay";
import {
  isMessagingPermissionGranted,
  promptMessagingPermissionOnce,
} from "@/services/notificationPermission";
import { parseNotificationKind } from "@/types/notificationKinds";
import { isNotificationKindEnabled } from "@/types/notificationSettings";
import { navigateFromNotificationData } from "@/utils/notificationNavigation.ts";
import {
  getMessaging,
  onTokenRefresh,
  onNotificationOpenedApp,
  getInitialNotification,
  onMessage,
} from "@react-native-firebase/messaging";
import * as Notifications from "expo-notifications";
import { useEffect, useRef } from "react";

function pushText(value: unknown, fallback: string): string {
  if (typeof value === "string") return value;
  if (value == null || value === "") return fallback;
  return String(value);
}

function dataRecord(
  raw: Record<string, unknown> | undefined,
): Record<string, string> | undefined {
  if (!raw) return undefined;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (v != null && v !== "") out[k] = String(v);
  }
  return Object.keys(out).length ? out : undefined;
}

export function FcmBootstrap() {
  const { user, isProfileValidated } = useAuth();
  const { settings: notifSettings, loading: notifLoading } =
    useUserNotificationSettings();

  const prefsRef = useRef(notifSettings);
  prefsRef.current = notifSettings;

  const pushOn =
    !notifLoading && notifSettings.pushNotification === true;
  const pushOnRef = useRef(pushOn);
  pushOnRef.current = pushOn;

  // Track the last user we registered tokens for so we can clean up on logout
  // or account switching. This prevents a device token from remaining attached
  // to an admin/partner account and showing those pushes while logged into a
  // different (e.g. general) account.
  const lastUidRef = useRef<string | null>(null);

  useEffect(() => {
    void configureForegroundPushDisplay();
  }, []);

  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener(
      (response) => {
        const raw = response.notification.request.content.data as
          | Record<string, unknown>
          | undefined;
        navigateFromNotificationData(dataRecord(raw));
      },
    );
    return () => sub.remove();
  }, []);

  useEffect(() => {
    const uid = user?.uid;
    const ready = !!uid && !!user.emailVerified && isProfileValidated === true;
    if (!ready) return;

    void (async () => {
      try {
        if (await isMessagingPermissionGranted()) return;

        const granted = await promptMessagingPermissionOnce(uid);
        if (granted && pushOnRef.current) {
          await registerUserFcmToken(uid);
        }
      } catch (e) {
        console.warn("[FCM] permission prompt failed:", e);
      }
    })();
  }, [user?.uid, user?.emailVerified, isProfileValidated]);

  useEffect(() => {
    const uid = user?.uid;
    const ready = !!uid && !!user.emailVerified && isProfileValidated === true;

    if (!ready || notifLoading) return;

    void (async () => {
      try {
        // If the signed-in user changed, detach the device token from the previous user.
        if (lastUidRef.current && lastUidRef.current !== uid) {
          await unregisterUserFcmToken(lastUidRef.current);
        }

        if (pushOn) {
          await registerUserFcmToken(uid);
          lastUidRef.current = uid;
        } else {
          await unregisterUserFcmToken(uid);
          if (lastUidRef.current === uid) lastUidRef.current = null;
        }
      } catch (e) {
        console.warn("[FCM] register/unregister failed:", e);
      }
    })();

    const messaging = getMessaging();

    const unsubRefresh = onTokenRefresh(messaging, async () => {
      if (!uid || !pushOnRef.current) return;
      try {
        await registerUserFcmToken(uid);
      } catch (e) {
        console.warn("[FCM] onTokenRefresh save failed:", e);
      }
    });

    return () => {
      unsubRefresh();
    };
  }, [
    user?.uid,
    user?.emailVerified,
    isProfileValidated,
    notifLoading,
    pushOn,
  ]);

  useEffect(() => {
    // Cleanup on logout/unmount: best-effort detach token from previous user doc.
    if (user?.uid) return;
    if (!lastUidRef.current) return;
    const prev = lastUidRef.current;
    lastUidRef.current = null;
    void unregisterUserFcmToken(prev);
  }, [user?.uid]);

  useEffect(() => {
    const messaging = getMessaging();
    const unsubOpen = onNotificationOpenedApp(messaging, (remoteMessage) => {
      navigateFromNotificationData(
        remoteMessage?.data as Record<string, string> | undefined,
      );
    });

    void getInitialNotification(getMessaging()).then((remoteMessage) => {
      if (remoteMessage?.data) {
        setTimeout(() => {
          navigateFromNotificationData(
            remoteMessage.data as Record<string, string>,
          );
        }, 0);
      }
    });

    return () => {
      unsubOpen();
    };
  }, []);

  useEffect(() => {
    const messaging = getMessaging();
    const unsub = onMessage(messaging, async (remoteMessage) => {
      if (!prefsRef.current.pushNotification) return;

      const title = pushText(
        remoteMessage.notification?.title ?? remoteMessage.data?.title,
        "Notification",
      );
      const body = pushText(
        remoteMessage.notification?.body ?? remoteMessage.data?.body,
        "",
      );

      const data = remoteMessage.data as Record<string, string> | undefined;
      const kindStr = data?.kind ?? "";
      const kind = data ? parseNotificationKind(data.kind) : null;

      if (kindStr && !isNotificationKindEnabled(kindStr, prefsRef.current)) {
        return;
      }

      if (!body && !title) return;

      try {
        await showForegroundPushBanner({
          title,
          body: body || title,
          data: {
            ...(data ?? {}),
            kind: kindStr || kind || "",
          },
        });
      } catch (e) {
        console.warn("[FCM] foreground banner failed:", e);
      }
    });

    return () => unsub();
  }, []);

  return null;
}
