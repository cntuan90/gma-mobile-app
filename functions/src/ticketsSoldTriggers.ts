import {getFirestore} from "firebase-admin/firestore";
import * as logger from "firebase-functions/logger";
import {onDocumentCreated, onDocumentDeleted} from "firebase-functions/v2/firestore";

type BookingDoc = {
  eventId?: string;
  ticketCount?: number;
  status?: string;
};

function safeTicketCount(value: unknown): number {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n) || n <= 0) return 1;
  return Math.floor(n);
}

function isCancelledStatus(status: unknown): boolean {
  const s = String(status ?? "").toLowerCase();
  return s === "cancelled" || s === "canceled";
}

async function applyTicketsSoldDelta(eventId: string, delta: number): Promise<void> {
  const db = getFirestore();
  const eventRef = db.collection("events").doc(eventId);

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(eventRef);
    if (!snap.exists) return;

    const data = snap.data() as {ticketsSold?: unknown; totalTickets?: unknown} | undefined;
    const soldRaw = Number(data?.ticketsSold ?? 0);
    const sold = Number.isFinite(soldRaw) ? soldRaw : 0;
    const totalRaw = Number(data?.totalTickets ?? 0);
    const total = Number.isFinite(totalRaw) ? totalRaw : 0;

    // Only enforce capacity when totalTickets is set (>0).
    if (total > 0 && delta > 0 && sold + delta > total) {
      // Don’t allow oversell from triggers either.
      throw new Error("EVENT_SOLD_OUT");
    }

    const next = Math.max(0, sold + delta);
    tx.update(eventRef, {ticketsSold: next});
  });
}

/**
 * Keeps `events/{eventId}.ticketsSold` in sync with booking docs.
 * This runs with admin privileges, so it works even if the mobile app can’t update events.
 */
export const onUserBookingCreatedUpdateTicketsSold = onDocumentCreated(
  {
    document: "users/{userId}/bookings/{bookingId}",
    region: "australia-southeast1",
  },
  async (event) => {
    const booking = event.data?.data() as BookingDoc | undefined;
    const eventId = String(booking?.eventId ?? "").trim();
    if (!eventId) return;
    if (isCancelledStatus(booking?.status)) return;

    const count = safeTicketCount(booking?.ticketCount);
    try {
      await applyTicketsSoldDelta(eventId, count);
    } catch (e) {
      // If oversold occurs, log loudly so you can inspect/repair.
      logger.error("[ticketsSold] increment failed", {eventId, count, err: e});
    }
  },
);

export const onUserBookingDeletedUpdateTicketsSold = onDocumentDeleted(
  {
    document: "users/{userId}/bookings/{bookingId}",
    region: "australia-southeast1",
  },
  async (event) => {
    const booking = event.data?.data() as BookingDoc | undefined;
    const eventId = String(booking?.eventId ?? "").trim();
    if (!eventId) return;
    if (isCancelledStatus(booking?.status)) return;

    const count = safeTicketCount(booking?.ticketCount);
    try {
      await applyTicketsSoldDelta(eventId, -count);
    } catch (e) {
      logger.error("[ticketsSold] decrement failed", {eventId, count, err: e});
    }
  },
);

