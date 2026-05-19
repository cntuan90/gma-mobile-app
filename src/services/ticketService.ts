import { auth, db } from "@/services/authService";
import type { TicketDoc, TicketQrPayload } from "@/types/ticket";
import {
  doc,
  getDoc,
  runTransaction,
  serverTimestamp,
} from "@react-native-firebase/firestore";

const QR_VERSION = 1;

export function isAdminRole(role: string | undefined): boolean {
  return (role ?? "").trim().toLowerCase() === "admin";
}

/**
 * @summary Builds a stable JSON string encoded in event-entry QR codes.
 */
export function buildTicketQrValue(payload: TicketQrPayload): string {
  return JSON.stringify({ v: QR_VERSION, ...payload });
}

/**
 * @summary Parses and validates a scanned QR payload.
 */
export function parseTicketQrValue(
  raw: string,
): { ok: true; payload: TicketQrPayload } | { ok: false; message: string } {
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const ticketId = String(parsed.ticketId ?? "").trim();
    const eventId = String(parsed.eventId ?? "").trim();
    const userId = String(parsed.userId ?? "").trim();

    if (!ticketId || !eventId || !userId) {
      return { ok: false, message: "Invalid ticket QR code." };
    }

    return { ok: true, payload: { ticketId, eventId, userId } };
  } catch {
    return { ok: false, message: "Could not read QR code." };
  }
}

function isBookingActive(status: string | undefined): boolean {
  const s = (status ?? "").toLowerCase();
  return s !== "cancelled" && s !== "canceled";
}

export type CheckInResult =
  | { success: true; eventTitle: string, ticket: TicketDoc }
  | { success: false; message: string };

/**
 * @summary Records a one-time check-in in `tickets/{ticketId}` after validating the booking.
 */
export async function checkInTicketFromQr(
  rawQr: string,
): Promise<CheckInResult> {
  const adminUid = auth.currentUser?.uid;
  if (!adminUid) {
    return { success: false, message: "You must be signed in to scan tickets." };
  }

  const parsed = parseTicketQrValue(rawQr);
  if (!parsed.ok) {
    return { success: false, message: parsed.message };
  }

  const { ticketId, eventId, userId } = parsed.payload;

  const bookingRef = doc(db, "users", userId, "bookings", ticketId);
  const bookingSnap = await getDoc(bookingRef);

  if (!bookingSnap.exists()) {
    return { success: false, message: "Booking not found for this ticket." };
  }

  const booking = bookingSnap.data() as {
    eventId?: string;
    status?: string;
    eventTitle?: string;
  };

  console.log("bookingSnap", bookingSnap);

  if (booking.eventId !== eventId) {
    return { success: false, message: "Ticket does not match this event." };
  }

  if (!isBookingActive(booking.status)) {
    return { success: false, message: "This booking is no longer active." };
  }

  const ticketRef = doc(db, "tickets", ticketId);

  try {
    const ticket = await runTransaction(db, async (transaction) => {
      const existing = await transaction.get(ticketRef);
      if (existing.exists()) {
        throw new Error("ALREADY_CHECKED_IN");
      }

      const record: Omit<TicketDoc, "checkedInAt"> & {
        checkedInAt: ReturnType<typeof serverTimestamp>;
      } = {
        ticketId,
        eventId,
        userId,
        bookingId: ticketId,
        scannedBy: adminUid,
        checkedInAt: serverTimestamp(),
      };

      transaction.set(ticketRef, record);
      return record;
    });

    return {
      success: true,
      eventTitle: booking?.eventTitle ?? "",
      ticket: {
        ticketId,
        eventId,
        userId,
        bookingId: ticketId,
        scannedBy: adminUid,
        checkedInAt: ticket.checkedInAt as TicketDoc["checkedInAt"],
      },
    };
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : "";
    if (message === "ALREADY_CHECKED_IN") {
      return {
        success: false,
        message: "This ticket has already been checked in.",
      };
    }
    console.error("[ticketService] check-in failed:", e);
    return {
      success: false,
      message: "Check-in failed. Please try again.",
    };
  }
}
