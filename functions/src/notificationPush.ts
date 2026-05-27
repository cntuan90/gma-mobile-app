import {getFirestore, Timestamp} from "firebase-admin/firestore";
import {getMessaging} from "firebase-admin/messaging";
import * as logger from "firebase-functions/logger";
import {ANDROID_PUSH_CHANNEL_ID} from "./androidPushChannel.js";

/** Kinds delivered to member (general) app users. */
const MEMBER_KINDS = new Set([
  "event_cancelled",
  "event_edited",
  "event_booking_confirmed",
  "subscription_confirmed",
  "subscription_cancelled",
  "event_reminder_2days",
  "event_reminder_1day",
  "event_date_changed",
  "event_details_changed",
]);

type MemberSettings = {
  pushNotification: boolean;
  productUpdate: boolean;
  paymentReminder: boolean;
  upcomingEventReminders: boolean;
};

type NotificationQueueDoc = {
  kind: string;
  title: string;
  body: string;
  targetUserIds: string[];
  data?: Record<string, string>;
  status?: string;
  createdAt?: Timestamp;
};

const DEFAULT_MEMBER_SETTINGS: MemberSettings = {
  pushNotification: true,
  productUpdate: true,
  paymentReminder: true,
  upcomingEventReminders: true,
};

/**
 * @summary Whether a member push kind is allowed by the user's notification toggles.
 * @param kind - Notification kind from the queue payload.
 * @param settings - Parsed `users/{uid}.notificationSettings` for a general user.
 * @throws {never} Pure check does not throw.
 * @Returns {boolean} True when the kind may be delivered (master `pushNotification` must be on).
 */
function memberKindAllowed(
  kind: string,
  settings: MemberSettings,
): boolean {
  if (!settings.pushNotification) return false;

  switch (kind) {
  case "event_booking_confirmed":
    return settings.pushNotification;
  case "event_recommended":
    return false;
  case "event_reminder_2days":
  case "event_reminder_1day":
    return settings.upcomingEventReminders;
  case "event_edited":
  case "event_date_changed":
  case "event_details_changed":
    return settings.productUpdate;
  case "subscription_confirmed":
  case "subscription_cancelled":
    return settings.paymentReminder;
  case "event_cancelled":
    return true;
  default:
    return false;
  }
}

/**
 * @summary Normalizes raw Firestore notification settings into member toggles with defaults.
 * @param raw - `users/{uid}.notificationSettings` field value.
 * @throws {never} Pure parsing does not throw.
 * @Returns {MemberSettings} Merged settings used for push eligibility checks.
 */
function readMemberSettings(raw: unknown): MemberSettings {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return {...DEFAULT_MEMBER_SETTINGS};
  }
  const o = raw as Record<string, unknown>;
  const d = DEFAULT_MEMBER_SETTINGS;
  const bool = (key: keyof MemberSettings, fallback: boolean): boolean =>
    typeof o[key] === "boolean" ? (o[key] as boolean) : fallback;

  return {
    pushNotification: bool("pushNotification", d.pushNotification),
    productUpdate: bool("productUpdate", d.productUpdate),
    paymentReminder: bool("paymentReminder", d.paymentReminder),
    upcomingEventReminders: bool(
      "upcomingEventReminders",
      d.upcomingEventReminders,
    ),
  };
}

/**
 * @summary Maps a notification kind to the settings field that gates inbox re-enable timestamps.
 * @param kind - Notification kind from the queue payload.
 * @throws {never} Pure lookup does not throw.
 * @Returns {string | null} Settings key name, or null when no per-toggle cutoff applies.
 */
function settingKeyForKind(kind: string): string | null {
  switch (kind) {
  case "event_booking_confirmed":
    return "pushNotification";
  case "event_reminder_2days":
  case "event_reminder_1day":
    return "upcomingEventReminders";
  case "event_edited":
  case "event_date_changed":
  case "event_details_changed":
    return "productUpdate";
  case "subscription_confirmed":
  case "subscription_cancelled":
    return "paymentReminder";
  default:
    return null;
  }
}

/**
 * @summary True when the queue item was created at or after the user re-enabled a category.
 * @param queueCreatedAt - `notificationQueue` document `createdAt`.
 * @param sinceRaw - `users/{uid}.notificationSettingsSince.{key}` timestamp.
 * @throws {never} Pure comparison does not throw.
 * @Returns {boolean} False when the notification predates re-enable and should be skipped.
 */
function isAfterSettingsSince(
  queueCreatedAt: Timestamp | undefined,
  sinceRaw: unknown,
): boolean {
  if (!queueCreatedAt) return true;
  if (!sinceRaw || typeof sinceRaw !== "object") return true;
  const ms = (sinceRaw as {toMillis?: () => number}).toMillis?.();
  if (typeof ms !== "number") return true;
  return queueCreatedAt.toMillis() >= ms;
}

/**
 * @summary Builds FCM `data` payload with string values only (required by FCM).
 * @param kind - Notification kind.
 * @param data - Optional custom key/value pairs from the queue document.
 * @param title - Push notification title.
 * @param body - Push notification body.
 * @throws {never} Pure formatting does not throw.
 * @Returns {Record<string, string>} Flat string map for `messaging.sendEachForMulticast`.
 */
function stringifyData(
  kind: string,
  data: Record<string, string> | undefined,
  title: string,
  body: string,
): Record<string, string> {
  const out: Record<string, string> = {kind, title, body};
  if (data) {
    for (const [k, v] of Object.entries(data)) {
      if (v != null && v !== "") out[k] = String(v);
    }
  }
  return out;
}

/**
 * @summary Delivers one `notificationQueue` entry via FCM and updates queue status.
 * @param queueId - Firestore document id in `notificationQueue`.
 * @param payload - Queue document fields (kind, title, body, targets, metadata).
 * @throws {Error} When Firestore or FCM operations fail unexpectedly.
 * @Returns {Promise<void>} Resolves after queue doc is marked sent, skipped, or failed.
 */
export async function deliverNotificationQueueEntry(
  queueId: string,
  payload: NotificationQueueDoc,
): Promise<void> {
  const db = getFirestore();
  const messaging = getMessaging();
  const queueRef = db.collection("notificationQueue").doc(queueId);

  const {kind, title, body, targetUserIds, data, createdAt} = payload;
  if (!kind || !title || !targetUserIds?.length) {
    await queueRef.update({
      status: "skipped",
      processedAt: Timestamp.now(),
      error: "missing kind, title, or targets",
    });
    return;
  }

  const dataPayload = stringifyData(kind, data, title, body);
  let sentCount = 0;
  let skippedCount = 0;
  const errors: string[] = [];

  for (const userId of targetUserIds) {
    const userSnap = await db.collection("users").doc(userId).get();
    if (!userSnap.exists) {
      skippedCount++;
      continue;
    }

    const user = userSnap.data() ?? {};
    const role = user.role as string | undefined;
    const tokens = (user.fcmTokens as string[] | undefined)?.filter(
      (t) => typeof t === "string" && t.length > 0,
    ) ?? [];

    if (tokens.length === 0) {
      skippedCount++;
      continue;
    }

    const isMemberKind = MEMBER_KINDS.has(kind);
    // Hard stop: never deliver portal/admin kinds to general users.
    // This protects against accidental targeting or token leakage in Firestore.
    if (!isMemberKind && role === "general") {
      skippedCount++;
      continue;
    }
    if (isMemberKind && role === "general") {
      const settings = readMemberSettings(user.notificationSettings);
      const sinceKey = settingKeyForKind(kind);
      if (sinceKey) {
        const sinceMap = user.notificationSettingsSince as
          | Record<string, unknown>
          | undefined;
        if (
          !isAfterSettingsSince(createdAt, sinceMap?.[sinceKey])
        ) {
          skippedCount++;
          continue;
        }
      }
      if (!memberKindAllowed(kind, settings)) {
        skippedCount++;
        continue;
      }
    }

    try {
      const response = await messaging.sendEachForMulticast({
        tokens,
        notification: {
          title,
          body,
        },
        data: dataPayload,
        android: {
          priority: "high",
          notification: {
            channelId: ANDROID_PUSH_CHANNEL_ID,
            priority: "high",
            defaultSound: true,
            defaultVibrateTimings: true,
            visibility: "public",
          },
        },
        apns: {
          headers: {
            "apns-priority": "10",
          },
          payload: {
            aps: {
              sound: "default",
            },
          },
        },
      });

      sentCount += response.successCount;

      if (response.failureCount > 0) {
        const stale: string[] = [];
        response.responses.forEach((r, i) => {
          if (!r.success && r.error) {
            const code = r.error.code;
            if (
              code === "messaging/invalid-registration-token" ||
              code === "messaging/registration-token-not-registered"
            ) {
              stale.push(tokens[i]);
            } else {
              errors.push(`${userId}:${code}`);
            }
          }
        });
        if (stale.length > 0) {
          await userSnap.ref.update({
            fcmTokens: tokens.filter((t) => !stale.includes(t)),
          });
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      logger.error(`FCM send failed for ${userId}`, err);
      errors.push(`${userId}:${msg}`);
    }
  }

  await queueRef.update({
    status: errors.length > 0 && sentCount === 0 ? "failed" : "sent",
    processedAt: Timestamp.now(),
    sentCount,
    skippedCount,
    ...(errors.length ? {errors: errors.slice(0, 20)} : {}),
  });
}
