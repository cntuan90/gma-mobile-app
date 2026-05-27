import { db } from "@/services/authService";
import { doc, runTransaction } from "@react-native-firebase/firestore";

type AdjustEventTicketsSoldParams = {
  eventId: string;
  /** Positive to increment, negative to decrement. */
  delta: number;
};

/**
 * @summary Adjusts `events/{eventId}.ticketsSold` safely.
 * @details Used by booking creation and booking cancellation flows.
 * Firestore transaction ensures the value doesn't go negative.
 */
export async function adjustEventTicketsSold(
  params: AdjustEventTicketsSoldParams,
): Promise<void> {
  const { eventId, delta } = params;
  const safeDelta = Number(delta);
  if (!eventId || !Number.isFinite(safeDelta) || safeDelta === 0) return;

  await runTransaction(db, async (transaction) => {
    const eventRef = doc(db, "events", eventId);
    const snap = await transaction.get(eventRef);
    if (!snap.exists()) return;

    const data = snap.data() as { ticketsSold?: unknown };
    const currentRaw = Number(data.ticketsSold ?? 0);
    const current = Number.isFinite(currentRaw) ? currentRaw : 0;
    const next = Math.max(0, current + safeDelta);

    transaction.update(eventRef, { ticketsSold: next });
  });
}

