import { db } from "@/services/authService";
import type { EventDoc } from "@/types/type";
import { enrichEventDoc } from "@/utils/eventAccess";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
} from "@react-native-firebase/firestore";

type BookingGuardFailure = {
  ok: false;
  title: string;
  message: string;
};

type BookingGuardSuccess = {
  ok: true;
  event: EventDoc & { id: string };
};

export type BookingGuardResult = BookingGuardFailure | BookingGuardSuccess;

/**
 * @summary Checks whether a booking status should be treated as cancelled.
 * @param status - Raw booking status value from Firestore.
 * @throws {never} Pure normalizer does not throw.
 * @Returns {boolean} True for cancelled/canceled statuses.
 */
function isCancelledStatus(status: unknown): boolean {
  const normalized = String(status ?? "").toLowerCase();
  return normalized === "cancelled" || normalized === "canceled";
}

/**
 * @summary Checks whether an event status indicates sold out state.
 * @param status - Raw event status value from Firestore.
 * @throws {never} Pure normalizer does not throw.
 * @Returns {boolean} True when status is sold_out.
 */
function isSoldOutStatus(status: unknown): boolean {
  return String(status ?? "").toLowerCase() === "sold_out";
}

/**
 * @summary Resolves the effective event capacity limit from preferred fields.
 * @param event - Event document with capacity/ticket fields.
 * @throws {never} Pure resolver does not throw.
 * @Returns {number} Positive capacity limit, or 0 when unlimited/unknown.
 */
function getCapacityLimit(event: EventDoc): number {
  const totalTickets = Number(event.totalTickets ?? 0);
  if (Number.isFinite(totalTickets) && totalTickets > 0) return totalTickets;

  const eventCapacity = Number(event.eventCapacity ?? 0);
  if (Number.isFinite(eventCapacity) && eventCapacity > 0) return eventCapacity;

  return 0;
}

/**
 * @summary Validates client-side booking constraints for availability and per-user limits.
 * @param params - Booking request inputs including user id, event id, and ticket count.
 * @param params.uid - Authenticated user id used to check existing bookings.
 * @param params.eventId - Target event document id in Firestore.
 * @param params.requestedTickets - Number of tickets requested in this attempt.
 * @throws {never} Returns structured failures instead of throwing for validation outcomes.
 * @Returns {Promise<BookingGuardResult>} Success with event payload or failure with alert copy.
 */
export async function validateClientBookingCapacity(params: {
  uid: string;
  eventId: string;
  requestedTickets: number;
}): Promise<BookingGuardResult> {
  const requestedTickets = Number(params.requestedTickets ?? 0);
  if (!Number.isFinite(requestedTickets) || requestedTickets < 1) {
    return {
      ok: false,
      title: "Invalid booking",
      message: "Ticket quantity is invalid. Please try again.",
    };
  }

  const eventSnap = await getDoc(doc(db, "events", params.eventId));
  if (!eventSnap.exists()) {
    return {
      ok: false,
      title: "Event unavailable",
      message: "This event is no longer available.",
    };
  }

  const event = enrichEventDoc({
    ...(eventSnap.data() as Omit<EventDoc, "id">),
    id: eventSnap.id,
  }) as EventDoc & { id: string };

  if (isCancelledStatus(event.status)) {
    return {
      ok: false,
      title: "Event unavailable",
      message: "This event has been cancelled.",
    };
  }

  if (isSoldOutStatus(event.status)) {
    return {
      ok: false,
      title: "Event full",
      message: "This event is sold out.",
    };
  }

  const capacityLimit = getCapacityLimit(event);
  const sold = Number(event.ticketsSold ?? 0);
  if (capacityLimit > 0) {
    const remaining = Math.max(0, capacityLimit - (Number.isFinite(sold) ? sold : 0));
    if (remaining < requestedTickets) {
      const noun = remaining === 1 ? "ticket" : "tickets";
      return {
        ok: false,
        title: "Not enough spots",
        message:
          remaining === 0
            ? "No tickets are left for this event."
            : `Only ${remaining} ${noun} left for this event.`,
      };
    }
  }

  const maxTicketsPerUser = Number(event.maxTicketsPerUser ?? 0);
  if (Number.isFinite(maxTicketsPerUser) && maxTicketsPerUser > 0) {
    const existingBookingsSnap = await getDocs(
      query(
        collection(db, "users", params.uid, "bookings"),
        where("eventId", "==", params.eventId),
      ),
    );

    const alreadyBooked = existingBookingsSnap.docs.reduce((sum, bookingSnap) => {
      const booking = bookingSnap.data() as { status?: string; ticketCount?: unknown };
      if (isCancelledStatus(booking.status)) return sum;
      const count = Number(booking.ticketCount ?? 1);
      return sum + (Number.isFinite(count) && count > 0 ? count : 1);
    }, 0);

    if (alreadyBooked + requestedTickets > maxTicketsPerUser) {
      const remainingPersonal = Math.max(0, maxTicketsPerUser - alreadyBooked);
      return {
        ok: false,
        title: "Ticket limit reached",
        message:
          remainingPersonal === 0
            ? `You already reached the limit of ${maxTicketsPerUser} tickets for this event.`
            : `You can only book ${remainingPersonal} more ticket(s) for this event.`,
      };
    }
  }

  return { ok: true, event };
}
