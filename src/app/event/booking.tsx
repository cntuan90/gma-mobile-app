import { formatDateTime } from "@/components/utils";
import { useUser } from "@/hooks/useUser.ts";
import { BookingScreenUI, DIETARY_PRESET_LABELS } from "@/screens/event/booking-UI";
import { notifyBookingConfirmed } from "@/services/bookingNotifications";
import { auth, db } from "@/services/authService";
import { colors } from "@/theme/ThemeProvider";
import { EventDoc } from "@/types/type.ts";
import { bookingEventSnapshot } from "@/utils/bookingEventSnapshot";
import { validateClientBookingCapacity } from "@/utils/bookingCapacity";
import {
  canBookEvent,
  enrichEventDoc,
  isMembersOnlyAccess,
} from "@/utils/eventAccess";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  where,
} from "@react-native-firebase/firestore";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useEffect, useState } from "react";
import { ActivityIndicator, Alert, View } from "react-native";

/**
 * @summary Loads an event, computes booking totals, and creates booking records for free events.
 * @throws {never} Errors are handled with alerts and guarded returns.
 * @Returns {React.JSX.Element} Booking UI container.
 */
export default function BookingRoute() {
  const router = useRouter();
  // Stores the  event ID passed from the previous screen in the eventId var.
  const { eventId } = useLocalSearchParams();
  const { userDoc } = useUser();

  // Stores the event data, loading status, and ticket count to the following vars.
  const [event, setEvent] = useState<EventDoc | null>(null);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [tickets, setTickets] = useState(1);
  const [dietaryTags, setDietaryTags] = useState<string[]>([]);
  const [dietaryOtherSelected, setDietaryOtherSelected] = useState(false);
  const [dietaryOtherNote, setDietaryOtherNote] = useState("");
  const [alreadyBookedTickets, setAlreadyBookedTickets] = useState(0);

  const presetLabels = DIETARY_PRESET_LABELS as readonly string[];

  /**
   * @summary Toggles a preset dietary tag for the booking owner.
   * @param label - Dietary tag label to add or remove.
   * @throws {never} State updates are local and guarded.
   * @Returns {void} Applies updated dietary tag selections.
   */
  const toggleDietaryTag = (label: string) => {
    if (!presetLabels.includes(label)) return;
    setDietaryTags((prev) =>
      prev.includes(label) ? prev.filter((x) => x !== label) : [...prev, label],
    );
  };

  /**
   * @summary Toggles the Other dietary option and clears note when turning it off.
   * @throws {never} State updates are local and guarded.
   * @Returns {void} Applies updated Other dietary state.
   */
  const toggleDietaryOther = () => {
    setDietaryOtherSelected((prev) => {
      if (prev) {
        setDietaryOtherNote("");
      }
      return !prev;
    });
  };

  useEffect(() => {
    async function loadEvent() {
      if (!eventId) return;
      try {
        // Fetches the event document from the 'events' collection.
        const snap = await getDoc(doc(db, "events", eventId as string));

        if (snap.exists()) {
          const data = snap.data() as EventDoc;

          // Derives the access type from ticket prices rather than trusting a stored type.
          setEvent(
            enrichEventDoc({
              id: snap.id,
              ...(data as Omit<EventDoc, "id">),
            } as EventDoc),
          );
        } else {
          Alert.alert("Error", "Event not found.");
        }
      } catch (error) {
        Alert.alert("Error", "Could not load event details.");
      } finally {
        setLoading(false);
      }
    }
    loadEvent();
  }, [eventId]);

  useEffect(() => {
    async function loadExistingBookings() {
      const uid = auth.currentUser?.uid;
      if (!uid || !event?.id) {
        setAlreadyBookedTickets(0);
        return;
      }

      try {
        const bookingsSnap = await getDocs(
          query(
            collection(db, "users", uid, "bookings"),
            where("eventId", "==", event.id),
          ),
        );
        const booked = bookingsSnap.docs.reduce((sum, bookingSnap) => {
          const booking = bookingSnap.data() as { status?: string; ticketCount?: unknown };
          const status = String(booking.status ?? "").toLowerCase();
          if (status === "cancelled" || status === "canceled") return sum;
          const count = Number(booking.ticketCount ?? 1);
          return sum + (Number.isFinite(count) && count > 0 ? count : 1);
        }, 0);
        setAlreadyBookedTickets(booked);
      } catch {
        setAlreadyBookedTickets(0);
      }
    }

    loadExistingBookings();
  }, [event?.id]);

  // Multiplies the ticket count var by the price var  and stores the result in totalPrice var.
  // Gets ticket prices safely from the event.
  // Stores price values derived from event ticket pricing data.
  const memberPrice = event?.ticketPrices?.member ?? 0;
  const nonMemberPrice = event?.ticketPrices?.nonMember ?? 0;

  // Determines whether the event is free.
  const isFreeEvent = memberPrice === 0 && nonMemberPrice === 0;
  const membersOnly = isMembersOnlyAccess(event?.ticketAccess);

  // Check user membership
  const checkedPrice = userDoc?.membershipStatus == "active" ? memberPrice : nonMemberPrice;

  // Calculates the total price from ticket count and price per ticket.
  const totalPrice = tickets * (isFreeEvent ? 0 : checkedPrice);

  const totalTickets = Number(event?.totalTickets ?? 0);
  const capacityLimit =
    Number.isFinite(totalTickets) && totalTickets > 0 ? totalTickets : 0;
  const sold = Number(event?.ticketsSold ?? 0);
  const remainingByCapacity =
    capacityLimit > 0 ? Math.max(0, capacityLimit - (Number.isFinite(sold) ? sold : 0)) : Number.MAX_SAFE_INTEGER;
  const maxTicketsPerUser = Number(event?.maxTicketsPerUser ?? 0);
  const remainingByUserLimit =
    Number.isFinite(maxTicketsPerUser) && maxTicketsPerUser > 0
      ? Math.max(0, maxTicketsPerUser - alreadyBookedTickets)
      : Number.MAX_SAFE_INTEGER;
  const maxSelectableTickets = Math.max(
    0,
    Math.min(remainingByCapacity, remainingByUserLimit),
  );
  const ticketsLeftText =
    capacityLimit > 0
      ? `${Math.max(0, remainingByCapacity)}/${capacityLimit} left`
      : "Unlimited tickets";
  const canIncreaseTickets = tickets < maxSelectableTickets;
  const canDecreaseTickets = tickets > 1;
  const soldOut = maxSelectableTickets < 1;

  useEffect(() => {
    if (maxSelectableTickets < 1) {
      setTickets(1);
      return;
    }
    setTickets((current) => Math.min(current, maxSelectableTickets));
  }, [maxSelectableTickets]);

  // For now, booking only supports free events for free-tier users.
  // This keeps pricing future-proof for later subscription logic.

  // Stores function instructions in the handleConfirmBooking var.
  /**
   * @summary Creates a booking document and navigates to confirmation.
   * @throws {never} Errors are handled with user alerts.
   * @Returns {Promise<void>} Resolves when booking flow finishes.
   */
  const handleConfirmBooking = async () => {
    const user = auth.currentUser;
    if (!user) return Alert.alert("Error", "You must be logged in.");
    if (!event?.id) return Alert.alert("Error", "Event booking is not available.");

    if (!canBookEvent(event, userDoc?.membershipStatus)) {
      Alert.alert(
        "Subscribers Only",
        "This event is available to subscribed members only.",
      );
      return;
    }

    const bookingGuard = await validateClientBookingCapacity({
      uid: user.uid,
      eventId: event.id,
      requestedTickets: tickets,
    });
    if (!bookingGuard.ok) {
      Alert.alert(bookingGuard.title, bookingGuard.message);
      return;
    }

    const otherTrim = dietaryOtherNote.trim();

    // ✅ 2+ tickets: collect attendee details before proceeding
    if (tickets >= 2) {
      router.push({
        pathname: "/event/attendee-details",
        params: {
          ticketCount: String(tickets),
          eventId: event.id,
          isFreeEvent: isFreeEvent ? "1" : "0",
          membersOnly: membersOnly ? "1" : "0",
          title: event.title,
          time: event.dateTime ? formatDateTime(event.dateTime) : "Time TBD",
          location: event.address || "Location TBD",
          image: event.image || "",
          imageThumbUrl: event.imageThumbUrl || "",
          price: totalPrice.toFixed(2),
          maxTicketsPerUser: String(event.maxTicketsPerUser),
          dietaryTags: JSON.stringify(dietaryTags),
          dietaryOtherSelected: dietaryOtherSelected ? "1" : "0",
          dietaryOtherNote: otherTrim,
        },
    } as any);
    return;
  }

  // Single ticket: existing logic unchanged below 

  if (!isFreeEvent) {
    router.push({
      pathname: "/event/payment",
      params: {
        type: "event",
        title: event.title,
        price: totalPrice.toFixed(2),
        ticketType: "Paid event",
        time: event.dateTime ? formatDateTime(event.dateTime) : "Time TBD",
        location: event.address || "Location TBD",
        ticketCount: String(tickets),
        maxTicketsPerUser: Number(event.maxTicketsPerUser),
        image: event.image || "",
        imageThumbUrl: event.imageThumbUrl || "",
        eventId: event.id,
        benefits: "",
        dietaryTags: JSON.stringify(dietaryTags),
        dietaryOtherSelected: dietaryOtherSelected ? "1" : "0",
        dietaryOtherNote: otherTrim,
      },
    } as any);
    return;
  }

  setProcessing(true);
  try {
    const summaryParts: string[] = [...dietaryTags];
    if (dietaryOtherSelected) {
      summaryParts.push(otherTrim ? `Other: ${otherTrim}` : "Other");
    }
    const dietarySummary = summaryParts.length ? summaryParts.join(", ") : "";
    const dietaryFields: Record<string, unknown> = {};
    if (dietaryTags.length) dietaryFields.dietaryTags = [...dietaryTags];
    if (dietaryOtherSelected && otherTrim) dietaryFields.dietaryOtherNote = otherTrim;
    if (dietarySummary) dietaryFields.dietaryRequirements = dietarySummary;

    const bookingId = await runTransaction(db, async (transaction) => {
      const eventRef = doc(db, "events", event.id);
      const eventSnap = await transaction.get(eventRef);
      if (!eventSnap.exists()) {
        throw new Error("EVENT_MISSING");
      }

      const live = eventSnap.data() as Partial<EventDoc>;
      const totalTicketsLive = Number(live.totalTickets ?? 0);
      const capacityLimitLive =
        Number.isFinite(totalTicketsLive) && totalTicketsLive > 0 ? totalTicketsLive : 0;
      const soldLiveRaw = Number(live.ticketsSold ?? 0);
      const soldLive = Number.isFinite(soldLiveRaw) ? soldLiveRaw : 0;

      if (capacityLimitLive > 0) {
        const remaining = Math.max(0, capacityLimitLive - soldLive);
        if (remaining < tickets) {
          throw new Error("SOLD_OUT");
        }
      }

      transaction.update(eventRef, { ticketsSold: soldLive + tickets });

      const bookingRef = doc(collection(db, "users", user.uid, "bookings"));
      transaction.set(bookingRef, {
        eventId: event.id,
        eventTitle: event.title,
        ticketCount: tickets,
        totalPaid: totalPrice,
        status: "confirmed",
        createdAt: serverTimestamp(),
        ...(Object.keys(dietaryFields).length ? dietaryFields : {}),
        event: bookingEventSnapshot(event),
      });

      return bookingRef.id;
    });

    try {
      await notifyBookingConfirmed(user.uid, event.id, event.title);
    } catch (notifErr) {
      console.warn("[booking] booking_confirmed notify failed:", notifErr);
    }

    router.replace({
      pathname: "/event/confirmation",
      params: {
        bookingId,
        title: event.title,
        time: event.dateTime ? formatDateTime(event.dateTime) : "Time TBD",
        location: event.address || "Location TBD",
        totalPrice: isFreeEvent ? "Free" : `$${totalPrice.toFixed(2)}`,
        eventId: event.id,
        image: event.image || "",
        ticketCount: String(tickets),
        ticketType: isFreeEvent ? "Free Event" : "Subscribers Only",
      },
    } as any);
  } catch (error) {
    console.error("Booking Error:", error);
    const msg = error instanceof Error ? error.message : "";
    if (msg === "SOLD_OUT") {
      Alert.alert("Event full", "Not enough tickets left for this event.");
    } else if (msg === "EVENT_MISSING") {
      Alert.alert("Event unavailable", "This event is no longer available.");
    } else {
      Alert.alert("Booking Failed", "Please try again.");
    }
  } finally {
    setProcessing(false);
  }
};

  // Shows a spinner if the loading store is true or the event store is empty.
  if (loading || !event) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    // Passes the values of the var's and the function instructions to the booking-screen.
    <BookingScreenUI
      event={event}
      loading={loading}
      processing={processing}
      tickets={tickets}
      totalPrice={totalPrice}
      onBack={() => router.back()}
      onIncreaseTickets={() => setTickets((t) => (t < maxSelectableTickets ? t + 1 : t))}
      onDecreaseTickets={() => setTickets((t) => (t > 1 ? t - 1 : 1))}
      onConfirm={handleConfirmBooking}
      dietaryTags={dietaryTags}
      onToggleDietaryTag={toggleDietaryTag}
      dietaryOtherSelected={dietaryOtherSelected}
      onToggleDietaryOther={toggleDietaryOther}
      dietaryOtherNote={dietaryOtherNote}
      onChangeDietaryOtherNote={setDietaryOtherNote}
      multiTicket={tickets >= 2} 
      ticketsLeftText={ticketsLeftText}
      canIncreaseTickets={canIncreaseTickets}
      canDecreaseTickets={canDecreaseTickets}
      maxTicketsPerUser={maxTicketsPerUser}
      remainingPersonalTickets={remainingByUserLimit}
      soldOut={soldOut}
    />
  );

  
}
