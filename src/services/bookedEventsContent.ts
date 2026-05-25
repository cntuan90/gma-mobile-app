import { auth, db } from "@/services/authService";
import type { Booking, EventDoc } from "@/types/type";
import { enrichEventDoc } from "@/utils/eventAccess";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  FirebaseFirestoreTypes,
} from "@react-native-firebase/firestore";

export type BookingWithEvent = Booking & {
  event: EventDoc;
};

function isBookingCancelled(status: string | undefined): boolean {
  const s = (status ?? "").toLowerCase();
  return s === "cancelled" || s === "canceled";
}

/**
 * @summary Builds a minimal EventDoc from an embedded booking snapshot when live event is gone.
 */
function eventFromEmbeddedSnapshot(
  eventId: string,
  embedded: Booking["event"],
): EventDoc | null {
  if (!embedded?.title) return null;
  return {
    id: eventId,
    title: embedded.title,
    image: embedded.image ?? "",
    imageThumbUrl: embedded.imageThumbUrl,
    dateTime: embedded.dateTime,
    address: embedded.address ?? "",
    description: "",
    location: {} as EventDoc["location"],
    type: "free",
    interestTags: [],
    category: "all",
    eventApprovalStatus: "approved",
    ticketAccess: "all",
    isAd: false,
    eventCapacity: 0,
    totalTickets: 0,
    ticketsSold: 0,
    maxTicketsPerUser: 0,
    eventDuration: "",
    memberPrice: 0,
    nonMemberPrice: 0,
    ticketPrices: { member: 0, nonMember: 0 },
    status: "available",
  };
}

/**
 * @summary Loads user bookings and hydrates each with `getDoc(events/{eventId})` (no full catalog scan).
 */
export async function fetchBookedEventsForUser(
  uid: string,
): Promise<BookingWithEvent[]> {
  const bookingsSnap = await getDocs(collection(db, "users", uid, "bookings"));
  const bookings: Booking[] = bookingsSnap.docs.map(
    (docSnap: FirebaseFirestoreTypes.QueryDocumentSnapshot) => ({
      id: docSnap.id,
      ...(docSnap.data() as Omit<Booking, "id">),
    }),
  );

  const active = bookings.filter((b) => !isBookingCancelled(b.status));
  const eventIds = [...new Set(active.map((b) => b.eventId).filter(Boolean))];

  const eventById = new Map<string, EventDoc>();
  await Promise.all(
    eventIds.map(async (eventId) => {
      const snap = await getDoc(doc(db, "events", eventId));
      if (!snap.exists()) return;
      eventById.set(
        eventId,
        enrichEventDoc({
          ...(snap.data() as Omit<EventDoc, "id">),
          id: snap.id,
        }),
      );
    }),
  );

  const rows: BookingWithEvent[] = [];
  for (const booking of active) {
    const live = eventById.get(booking.eventId);
    const event = live ?? eventFromEmbeddedSnapshot(booking.eventId, booking.event);
    if (!event) continue;
    rows.push({ ...booking, event });
  }

  return rows;
}

export async function fetchBookedEventsForCurrentUser(): Promise<
  BookingWithEvent[]
> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  return fetchBookedEventsForUser(uid);
}
