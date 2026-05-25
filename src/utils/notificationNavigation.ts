import { parseNotificationKind, type NotificationKind } from "@/types/notificationKinds";
import { router } from "expo-router";

const KINDS_NAVIGATE_TO_EVENT: ReadonlySet<NotificationKind> = new Set([
  "event_edited",
  "event_reminder_2days",
  "event_reminder_1day",
]);

const KINDS_NAVIGATE_TO_BOOKINGS: ReadonlySet<NotificationKind> = new Set([
  "event_booking_confirmed",
]);

const KINDS_NAVIGATE_TO_MEMBERSHIP: ReadonlySet<NotificationKind> = new Set([
  "subscription_confirmed",
  "subscription_cancelled",
]);

/**
 * @summary Deep-link from push or inbox tap using FCM `data` payload (`kind`, `eventId`, etc.).
 */
export function navigateFromNotificationData(
  data: Record<string, string> | undefined,
): void {
  if (!data) return;
  if (data.kind === "event_cancelled") return;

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
    return;
  }

  if (kind && KINDS_NAVIGATE_TO_MEMBERSHIP.has(kind)) {
    router.push("/(profile)/membership" as any);
  }
}
