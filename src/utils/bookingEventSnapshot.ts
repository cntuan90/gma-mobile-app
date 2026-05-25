import type { EventDoc } from "@/types/type";

/** Denormalized event fields stored on `users/{uid}/bookings` for list display. */
export type BookingEventSnapshot = {
  title: string;
  image: string;
  imageThumbUrl?: string;
  dateTime: EventDoc["dateTime"];
  address: string;
};

/**
 * @summary Snapshot of event display fields at booking time (incl. list thumb when available).
 */
export function bookingEventSnapshot(event: EventDoc): BookingEventSnapshot {
  return {
    title: event.title,
    image: event.image,
    ...(event.imageThumbUrl?.trim()
      ? { imageThumbUrl: event.imageThumbUrl.trim() }
      : {}),
    dateTime: event.dateTime,
    address: event.address,
  };
}
