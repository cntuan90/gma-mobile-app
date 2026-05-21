/**
 * Stored on Firestore `users/{uid}.notificationSettings` for the member app.
 * Keys are stable for Firestore/Cloud Functions; UI labels live in notification-settings-UI.
 */
export type NotificationSettings = {
  emailNotification: boolean;
  pushNotification: boolean;
  smsNotification: boolean;
  specialOffers: boolean;
  productUpdate: boolean;
  paymentReminder: boolean;
  upcomingEventReminders: boolean;
};

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  emailNotification: true,
  pushNotification: true,
  smsNotification: false,
  specialOffers: true,
  productUpdate: false,
  paymentReminder: true,
  upcomingEventReminders: true,
};

/**
 * @summary Reads one boolean toggle from raw Firestore settings with a default fallback.
 * @param raw - Parsed `notificationSettings` object fields.
 * @param key - Setting field name.
 * @param fallback - Value when the field is missing or not a boolean.
 * @throws {never} Pure parsing does not throw.
 * @Returns {boolean} Resolved toggle value.
 */
function readBool(
  raw: Record<string, unknown>,
  key: keyof NotificationSettings,
  fallback: boolean,
): boolean {
  const v = raw[key];
  return typeof v === "boolean" ? v : fallback;
}

/**
 * @summary Merges partial Firestore `notificationSettings` with app defaults.
 * @param raw - `users/{uid}.notificationSettings` from Firestore.
 * @throws {never} Pure parsing does not throw.
 * @Returns {NotificationSettings} Full settings object safe for UI and inbox filtering.
 */
export function mergeNotificationSettings(raw: unknown): NotificationSettings {
  const d = DEFAULT_NOTIFICATION_SETTINGS;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ...d };
  }
  const o = raw as Record<string, unknown>;
  return {
    emailNotification: readBool(o, "emailNotification", d.emailNotification),
    pushNotification: readBool(o, "pushNotification", d.pushNotification),
    smsNotification: readBool(o, "smsNotification", d.smsNotification),
    specialOffers: readBool(o, "specialOffers", d.specialOffers),
    productUpdate: readBool(o, "productUpdate", d.productUpdate),
    paymentReminder: readBool(o, "paymentReminder", d.paymentReminder),
    upcomingEventReminders: readBool(o, "upcomingEventReminders", d.upcomingEventReminders),
  };
}

/** Per-toggle timestamps: inbox only shows matching kinds created at or after re-enable. */
export type NotificationSettingsSince = Partial<
  Record<keyof NotificationSettings, unknown>
>;

/**
 * @summary Normalizes `notificationSettingsSince` timestamps from Firestore.
 * @param raw - `users/{uid}.notificationSettingsSince` field value.
 * @throws {never} Pure parsing does not throw.
 * @Returns {NotificationSettingsSince} Per-toggle cutoff map (empty when absent).
 */
export function mergeNotificationSettingsSince(
  raw: unknown,
): NotificationSettingsSince {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return {};
  }
  return raw as NotificationSettingsSince;
}

/**
 * @summary Converts a Firestore timestamp or compatible value to epoch milliseconds.
 * @param value - `createdAt` or `notificationSettingsSince` entry.
 * @throws {never} Unrecognized shapes return null.
 * @Returns {number | null} Milliseconds since epoch, or null when not convertible.
 */
function toMillis(value: unknown): number | null {
  if (!value) return null;
  if (typeof (value as { toMillis?: () => number }).toMillis === "function") {
    return (value as { toMillis: () => number }).toMillis();
  }
  return null;
}

/**
 * @summary Maps inbox/push `kind` to the member settings toggle that controls it.
 * @param kind - Notification kind string from Firestore.
 * @throws {never} Pure lookup does not throw.
 * @Returns {keyof NotificationSettings | null} Settings key, or null when always shown (e.g. cancelled).
 */
export function settingKeyForNotificationKind(
  kind: string,
): keyof NotificationSettings | null {
  switch (kind) {
    case "event_booking_confirmed":
      return "pushNotification";
    case "event_recommended":
      return "specialOffers";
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
    case "event_cancelled":
      return null;
    default:
      return null;
  }
}

/**
 * @summary Whether the settings toggle for a kind is currently on (ignores re-enable time).
 * @param kind - Notification kind string.
 * @param settings - Merged user notification settings.
 * @throws {never} Pure check does not throw.
 * @Returns {boolean} False when the mapped toggle is off.
 */
function isSettingEnabledForKind(
  kind: string,
  settings: NotificationSettings,
): boolean {
  const key = settingKeyForNotificationKind(kind);
  if (key === null) return true;
  return settings[key] === true;
}

/**
 * @summary Whether a Firestore inbox row should appear for current user preferences.
 * @param kind - Notification kind string.
 * @param settings - Merged user notification settings.
 * @param since - Per-toggle re-enable timestamps from Firestore.
 * @param createdAt - Inbox document `createdAt`.
 * @throws {never} Pure filter does not throw.
 * @Returns {boolean} False when toggled off or created before re-enable cutoff.
 */
export function isNotificationVisibleInInbox(
  kind: string,
  settings: NotificationSettings,
  since: NotificationSettingsSince | undefined,
  createdAt: unknown,
): boolean {
  if (!isSettingEnabledForKind(kind, settings)) return false;

  const key = settingKeyForNotificationKind(kind);
  if (key === null) return true;

  const sinceMs = toMillis(since?.[key]);
  const createdMs = toMillis(createdAt);
  if (sinceMs == null || createdMs == null) return true;
  return createdMs >= sinceMs;
}

/**
 * @summary Whether a push/in-app alert for this kind is allowed (ignores re-enable timestamps).
 * @param kind - Notification kind string.
 * @param settings - Merged user notification settings.
 * @throws {never} Pure check does not throw.
 * @Returns {boolean} False when master push or category toggle is off.
 */
export function isNotificationKindEnabled(
  kind: string,
  settings: NotificationSettings,
): boolean {
  if (!settings.pushNotification) return false;
  const key = settingKeyForNotificationKind(kind);
  if (key === null) return true;
  return settings[key] === true;
}
