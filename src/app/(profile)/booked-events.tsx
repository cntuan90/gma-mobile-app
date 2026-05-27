import React, { useCallback, useEffect, useRef, useState } from "react";
import { Alert } from "react-native";
import { deleteDoc, doc } from "@react-native-firebase/firestore";
import { useRouter } from "expo-router";
import { auth, db } from "@/services/authService";
import {
  fetchBookedEventsForCurrentUser,
  type BookingWithEvent,
} from "@/services/bookedEventsContent";
import { Booking } from "@/types/type";
import { BookedEventsUI } from "@/screens/profile/my-bookings-UI";
import { adjustEventTicketsSold } from "@/utils/adjustEventTicketsSold";

/**
 * @summary Loads the user's bookings and hydrates event details by id (no full events scan).
 */
export default function BookedEventsRoute() {
  const router = useRouter();

  const [bookedEvents, setBookedEvents] = useState<BookingWithEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const hasLoadedOnce = useRef(false);
  const [cancellingBookingId, setCancellingBookingId] = useState<string | null>(
    null,
  );

  const loadBookings = useCallback(async (fromPullRefresh: boolean) => {
    if (fromPullRefresh) {
      setRefreshing(true);
    } else if (!hasLoadedOnce.current) {
      setLoading(true);
    }

    try {
      const rows = await fetchBookedEventsForCurrentUser();
      setBookedEvents(rows);
    } catch {
      Alert.alert("Error", "Failed to load your bookings.");
    } finally {
      setLoading(false);
      setRefreshing(false);
      hasLoadedOnce.current = true;
    }
  }, []);

  useEffect(() => {
    void loadBookings(false);
  }, [loadBookings]);

  const handleCancelBooking = async (booking: Booking) => {
    const uid = auth.currentUser?.uid;
    if (!uid) {
      Alert.alert("Error", "You must be logged in.");
      return;
    }
    setCancellingBookingId(booking.id);
    try {
      await deleteDoc(doc(db, "users", uid, "bookings", booking.id));
      // User cancellation removes their booking doc, so we must decrement the event's sold count.
      try {
        await adjustEventTicketsSold({
          eventId: booking.eventId,
          delta: -Number(booking.ticketCount),
        });
      } catch (err) {
        console.warn("[booked-events] ticketsSold decrement failed:", err);
      }
      setBookedEvents((prev) => prev.filter((b) => b.id !== booking.id));
    } catch (err) {
      console.error("[booked-events] cancel booking failed:", err);
      Alert.alert("Error", "Could not cancel this booking. Please try again.");
    } finally {
      setCancellingBookingId(null);
    }
  };

  return (
    <BookedEventsUI
      events={bookedEvents}
      loading={loading}
      refreshing={refreshing}
      onRefresh={() => void loadBookings(true)}
      cancellingBookingId={cancellingBookingId}
      onCancelBooking={handleCancelBooking}
      onBack={() => router.back()}
      onPressCard={(item) =>
        router.push({
          pathname: "/event/event-details",
          params: {
            id: item.eventId,
            isBooked: "true",
            bookingId: item.id,
          },
        } as any)
      }
    />
  );
}
