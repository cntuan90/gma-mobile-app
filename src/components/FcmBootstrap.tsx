/**
 * FcmBootstrap.tsx
 * Registers Android FCM after auth + profile gate, handles opens and foreground alerts.
 */
import { useAuth } from "@/hooks/useAuth";
import { useUserNotificationSettings } from "@/hooks/useUserNotificationSettings";
import {
  registerUserFcmToken,
  unregisterUserFcmToken,
} from "@/services/fcmService";
import {
  isMessagingPermissionGranted,
  promptMessagingPermissionOnce,
} from "@/services/notificationPermission";
import {
  parseNotificationKind,
  type NotificationKind,
} from "@/types/notificationKinds";
import { isNotificationKindEnabled } from "@/types/notificationSettings";
import {
  getMessaging,
  onTokenRefresh,
  onNotificationOpenedApp,
  getInitialNotification,
  onMessage,
} from "@react-native-firebase/messaging";
import { router } from "expo-router";
import { useEffect, useRef } from "react";
import { Alert } from "react-native";

/**
 * @summary Coerces FCM title/body fields to a display string with a fallback.
 * @param value - Raw notification title or body from FCM.
 * @param fallback - Default when value is empty or not a string.
 * @throws {never} Pure coercion does not throw.
 * @Returns {string} Non-empty label for `Alert.alert`.
 */
function alertText(value: unknown, fallback: string): string {
  if (typeof value === "string") return value;
  if (value == null || value === "") return fallback;
  return String(value);
}

/** Kinds that deep-link to event details when `eventId` is present. */
const KINDS_NAVIGATE_TO_EVENT: ReadonlySet<NotificationKind> = new Set([
  "event_cancelled",
  "event_date_changed",
  "event_recommended",
  "event_reminder_2days",
  "event_reminder_1day",
  "event_details_changed",
]);

/** Kinds that deep-link to booked-events (booking/subscription confirmations). */
const KINDS_NAVIGATE_TO_BOOKINGS: ReadonlySet<NotificationKind> = new Set([
  "event_booking_confirmed",

]);

/** Kinds that deep-link to payment history. */
const KINDS_NAVIGATE_TO_PAYMENT_HISTORY: ReadonlySet<NotificationKind> = new Set([
  "subscription_confirmed",
  "subscription_cancelled",
]);

/** Foreground Alert shows Dismiss + View Event button. */
const KINDS_ALERT_WITH_VIEW_EVENT: ReadonlySet<NotificationKind> = new Set([
  "event_cancelled",
  "event_date_changed",
  "event_recommended",
  "event_reminder_2days",
  "event_reminder_1day",
  "event_details_changed",
]);

/** Foreground Alert shows Dismiss + View Bookings button. */
const KINDS_ALERT_WITH_VIEW_BOOKINGS: ReadonlySet<NotificationKind> = new Set([
  "event_booking_confirmed",
]);

/** Foreground Alert shows Dismiss + View membership / payments. */
const KINDS_ALERT_WITH_VIEW_MEMBERSHIP: ReadonlySet<NotificationKind> = new Set([
  "subscription_confirmed",
  "subscription_cancelled",
]);

/**
 * @summary Routes the user from a push `data` payload to the matching in-app screen.
 * @param data - FCM data map (`kind`, optional `eventId`, etc.).
 * @throws {never} Unknown kinds are ignored without navigation.
 * @Returns {void}
 */
function navigateFromPushData(data: Record<string, string> | undefined) {
  if (!data) return;
  const kind = parseNotificationKind(data.kind);
  const eventId = typeof data.eventId === "string" ? data.eventId : undefined;

  if (kind && eventId && KINDS_NAVIGATE_TO_EVENT.has(kind)) {
    router.push({
      pathname: "/event/event-details",
      params: { id: eventId },
    } as any);
    return;
  }

  if (kind && KINDS_NAVIGATE_TO_BOOKINGS.has(kind)) {
    router.push("/(profile)/booked-events" as any);
  }

  // NOTE: We currently don't have any notification that deep-links to a single payment history, 
  // but will include this after payment is done
  if (kind && KINDS_NAVIGATE_TO_PAYMENT_HISTORY.has(kind)) {
    router.push("/(profile)/membership" as any);
  }
}

/**
 * @summary Wires FCM token registration, permission preprompt, and message routing for Android.
 * @throws {never} Side effects log warnings; component does not throw to the tree.
 * @Returns {null} Non-rendering side-effect component.
 */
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

  // ── Effect 1: One-time OS permission (like location requestForegroundPermissionsAsync) ──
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

  // ── Effect 2: Token registration ─────────────────────────────────────────
  useEffect(() => {
    const uid = user?.uid;
    const ready = !!uid && !!user.emailVerified && isProfileValidated === true;

    if (!ready || notifLoading) return;

    void (async () => {
      try {
        if (pushOn) {
          await registerUserFcmToken(uid);
        } else {
          await unregisterUserFcmToken(uid);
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
    const messaging = getMessaging();
    const unsubOpen = onNotificationOpenedApp(messaging, (remoteMessage) => {
      navigateFromPushData(
        remoteMessage?.data as Record<string, string> | undefined,
      );
    });

    void getInitialNotification(getMessaging())
      .then((remoteMessage) => {
        if (remoteMessage?.data) {
          setTimeout(() => {
            navigateFromPushData(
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

      const title = alertText(
        remoteMessage.notification?.title ?? remoteMessage.data?.title,
        "Notification",
      );
      const body = alertText(
        remoteMessage.notification?.body ?? remoteMessage.data?.body,
        "",
      );

      const data = remoteMessage.data as Record<string, string> | undefined;
      const kind = data ? parseNotificationKind(data.kind) : null;
      const kindStr = data?.kind ?? "";

      if (
        kindStr &&
        !isNotificationKindEnabled(kindStr, prefsRef.current)
      ) {
        return;
      }

      const eventId = data?.eventId;
      const open = () => navigateFromPushData(data);

      if (kind && eventId && KINDS_ALERT_WITH_VIEW_EVENT.has(kind)) {
        Alert.alert(title, body, [
          { text: "Dismiss", style: "cancel" },
          { text: "View event", onPress: open },
        ]);
        return;
      }

      if (kind && KINDS_ALERT_WITH_VIEW_BOOKINGS.has(kind)) {
        Alert.alert(title, body, [
          { text: "Dismiss", style: "cancel" },
          { text: "View bookings", onPress: open },
        ]);
        return;
      }

      if (kind && KINDS_ALERT_WITH_VIEW_MEMBERSHIP.has(kind)) {
        Alert.alert(title, body, [
          { text: "Dismiss", style: "cancel" },
          { text: "View membership", onPress: open },
        ]);
        return;
      }

      if (body) {
        Alert.alert(title, body);
      }
    });

    return () => unsub();
  }, []);

  return null;
}
