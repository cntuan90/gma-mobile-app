import { queueNotification } from "@/services/queueNotification";

export async function notifyBookingConfirmed(
  uid: string,
  eventId: string,
  eventTitle: string,
): Promise<void> {
  const title = "Booking confirmed";
  const eventName = eventTitle.trim() || "your event";
  const body = `You're registered for ${eventName}.`;

  await queueNotification({
    kind: "event_booking_confirmed",
    title,
    body,
    targetUserIds: [uid],
    data: { eventId },
  });
}
