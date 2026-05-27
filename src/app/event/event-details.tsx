import { logCustomEvent } from "@/components/utils";
import { useBookmarks } from "@/context/GlobalContext";
import EventDetailUI from "@/screens/event/event-details-UI"; // Default import will clean up other screens later.
import { auth, db } from "@/services/authService";
import { buildTicketQrValue } from "@/services/ticketService";
import { EventDoc } from "@/types/type";
import { validateClientBookingCapacity } from "@/utils/bookingCapacity";
import {
  canBookEvent,
  enrichEventDoc,
} from "@/utils/eventAccess";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  FirebaseFirestoreTypes,
} from "@react-native-firebase/firestore";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useEffect, useState } from "react";
import { Alert } from "react-native";
import { useUser } from "@/hooks/useUser.ts";

/**
 * @summary Loads event details and bookmark state, then binds detail actions for the event UI.
 * @throws {never} Errors are handled through alerts/logging.
 * @Returns {React.JSX.Element} Event details screen container.
 */
export default function EventDetailScreen() {
  // Stores the navigation tool to allow moving between screens.
  const router = useRouter();
  // Catches the unique event ID from the navigation parameters and stores it in the eventId var.
  const { id, isBooked, bookingId } = useLocalSearchParams();

  const isBookedBool = isBooked === "true";
  const bookingIdParam =
    typeof bookingId === "string" ? bookingId : undefined;
  const { userDoc } = useUser();
  const eventId = id as string;

  // Bookmark UI uses the same global bookmark map + toggle as EventCard / discovery (users/{uid}/bookmarks).
  const { bookmarkedIds, toggleBookmark } = useBookmarks();

  // Stores the fetched event payload from Firestore and loading state.
  const [event, setEvent] = useState<EventDoc | null>(null);
  const [loading, setLoading] = useState(true);
  const [ticketQrValue, setTicketQrValue] = useState<string | null>(null);

  // Whether this event id appears in bookmarkedIds (keeps Profile Bookmarks list in sync with detail screen).
  const isBookmarked = eventId ? !!bookmarkedIds[eventId] : false;

  useEffect(() => {
    let mounted = true;
    async function fetchEvent() {
      if (!eventId) return;
      try {
        // Defines the path to the specific event in the 'events' collection.
        const eventRef = doc(db, "events", eventId);
        const eventSnap = await getDoc(eventRef);

        if (eventSnap.exists() && mounted) {
          const data = eventSnap.data();

          // Logs the fetched event data for debugging purposes.
          console.log("Fetched event data:", data?.location);

          // Determines the event type based on ticket prices. If both member and non-member prices are 0, it's a free event; otherwise, it's paid.
          setEvent(
            enrichEventDoc({
              id: eventSnap.id,
              ...(data as Omit<EventDoc, "id">),
            } as EventDoc),
          );
        }
      } catch (e) {
        console.error(e);
      } finally {
        if (mounted) setLoading(false);
      }
    }
    fetchEvent();
    return () => {
      mounted = false;
    };
  }, [eventId]);

  useEffect(() => {
    let mounted = true;

    async function resolveTicketQr() {
      if (!isBookedBool || !eventId) {
        if (mounted) setTicketQrValue(null);
        return;
      }

      const uid = auth.currentUser?.uid;
      if (!uid) {
        if (mounted) setTicketQrValue(null);
        return;
      }

      try {
        let resolvedBookingId = bookingIdParam;

        if (!resolvedBookingId) {
          const bookingsSnap = await getDocs(
            query(
              collection(db, "users", uid, "bookings"),
              where("eventId", "==", eventId),
            ),
          );

          const activeBooking = bookingsSnap.docs.find(
            (snap: FirebaseFirestoreTypes.QueryDocumentSnapshot) => {
            const status = String(snap.data()?.status ?? "").toLowerCase();
            return status !== "cancelled" && status !== "canceled";
            },
          );

          resolvedBookingId = activeBooking?.id;
        }

        if (!resolvedBookingId) {
          if (mounted) setTicketQrValue(null);
          return;
        }

        const bookingSnap = await getDoc(
          doc(db, "users", uid, "bookings", resolvedBookingId),
        );

        if (!bookingSnap.exists()) {
          if (mounted) setTicketQrValue(null);
          return;
        }

        const booking = bookingSnap.data() as { eventId?: string; status?: string };
        const status = String(booking.status ?? "").toLowerCase();
        if (status === "cancelled" || status === "canceled") {
          if (mounted) setTicketQrValue(null);
          return;
        }

        if (booking.eventId && booking.eventId !== eventId) {
          if (mounted) setTicketQrValue(null);
          return;
        }

        if (mounted) {
          setTicketQrValue(
            buildTicketQrValue({
              ticketId: resolvedBookingId,
              eventId,
              userId: uid,
            }),
          );
        }
      } catch (e) {
        console.error("[event-details] ticket QR failed:", e);
        if (mounted) setTicketQrValue(null);
      }
    }

    void resolveTicketQr();
    return () => {
      mounted = false;
    };
  }, [isBookedBool, eventId, bookingIdParam]);

  // Stores the function instructions for the handleBookmark var.
  /**
   * @summary Toggles bookmark for the current event using global toggleBookmark (same as event cards).
   * @throws {never} Errors are handled with alert feedback.
   * @Returns {Promise<void>} Resolves when bookmark toggle completes.
   */
  const handleBookmark = async () => {
    if (!event) return;
    try {
      const wasBookmarked = event?.id ? !!bookmarkedIds[event.id] : "";
      await toggleBookmark(event);
      if (!wasBookmarked) {
        void logCustomEvent(null, "event_bookmark", {
          content_type: "event",
          item_id: event.id,
          action: "bookmark",
        });
      }
    } catch (e) {
      Alert.alert("Error", "Could not update bookmark.");
    }
  };

  /**
   * @summary Navigates back to the previous route.
   * @throws {never} Navigation call does not throw synchronously.
   * @Returns {void} Returns to prior screen.
   */
  const handleBack = () => {
    router.back();
  };

  // Stores the function instructions for handleBook var.
  // Checks if the event is free and has a valid ID. If so, navigates to the
  // booking screen with the event ID as a parameter.
  /**
   * @summary Starts the booking flow for eligible events.
   * @throws {never} Validation failures are shown via alerts.
   * @Returns {Promise<void>} Navigates to booking when allowed.
   */
  const handleBook = async () => {
    if (!event?.id) {
      Alert.alert("Error", "Event booking is not available.");
      return;
    }

    if (!canBookEvent(event, userDoc?.membershipStatus)) {
      Alert.alert(
        "Subscribers Only",
        "This event is available to subscribed members only.",
      );
      return;
    }

    const user = auth.currentUser;
    if (!user) {
      Alert.alert("Error", "You must be logged in.");
      return;
    }

    const bookingGuard = await validateClientBookingCapacity({
      uid: user.uid,
      eventId: event.id,
      requestedTickets: 1,
    });
    if (!bookingGuard.ok) {
      Alert.alert(bookingGuard.title, bookingGuard.message);
      return;
    }

    router.push({
      pathname: "/event/booking",
      params: { eventId: event.id },
    } as any);
    void logCustomEvent(null, "event_book_click", {
      content_type: "event",
      item_id: event.id,
      action: "book_click",
    });
  };

  // Passes the event, loading state, bookmark flags, and action handlers to the event-details UI.
  return (
    <EventDetailUI
      event={event}
      loading={loading}
      isBookmarked={isBookmarked}
      onBookmark={handleBookmark}
      onBack={handleBack}
      onBook={handleBook}
      isBooked={isBookedBool}
      ticketQrValue={ticketQrValue}
      membershipStatus={userDoc?.membershipStatus}
    />
  );
}
