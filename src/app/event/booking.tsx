import { formatDateTime } from "@/components/utils";
import { useUser } from "@/hooks/useUser.ts";
import { BookingScreenUI, DIETARY_PRESET_LABELS } from "@/screens/event/booking-UI";
import { auth, db } from "@/services/authService";
import { colors } from "@/theme/ThemeProvider";
import { EventDoc } from "@/types/type.ts";
import { addDoc, collection, doc, getDoc, serverTimestamp } from "@react-native-firebase/firestore";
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

  const presetLabels = DIETARY_PRESET_LABELS as readonly string[];

  const toggleDietaryTag = (label: string) => {
    if (!presetLabels.includes(label)) return;
    setDietaryTags((prev) =>
      prev.includes(label) ? prev.filter((x) => x !== label) : [...prev, label],
    );
  };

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
          const memberPrice = data?.ticketPrices?.member ?? 0;
          const nonMemberPrice = data?.ticketPrices?.nonMember ?? 0;
          const derivedType =
            memberPrice === 0 && nonMemberPrice === 0 ? "free" : "paid";

          // Merges the document ID with the data with setEvent funtion and stores it in the event var.
          // Stores the merged document ID and event data.
          setEvent({
            id: snap.id,
            ...data,
            type: derivedType,
          });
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

  // Multiplies the ticket count var by the price var  and stores the result in totalPrice var.
  // Gets ticket prices safely from the event.
  // Stores price values derived from event ticket pricing data.
  const memberPrice = event?.ticketPrices?.member ?? 0;
  const nonMemberPrice = event?.ticketPrices?.nonMember ?? 0;

  // Determines whether the event is free.
  const isFreeEvent = memberPrice === 0 && nonMemberPrice === 0;
  const membersOnly =
    !isFreeEvent || event?.ticketAccess === "members_only";

  // Check user membership
  const checkedPrice = userDoc?.membershipStatus == "active" ? memberPrice : nonMemberPrice;

  // Calculates the total price from ticket count and price per ticket.
  const totalPrice = tickets * (isFreeEvent ? 0 : checkedPrice);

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

    const userBookingsRef = collection(db, "users", user.uid, "bookings");
    const docRef = await addDoc(userBookingsRef, {
      eventId: event.id,
      eventTitle: event.title,
      ticketCount: tickets,
      totalPaid: totalPrice,
      status: "confirmed",
      createdAt: serverTimestamp(),
      ...(Object.keys(dietaryFields).length ? dietaryFields : {}),
      event: {
        title: event.title,
        image: event.image,
        dateTime: event.dateTime,
        address: event.address,
      },
    });

    await addDoc(collection(db, "users", user.uid, "notifications"), {
      kind: "event_booking_confirmed",
      title: "Booking Confirmed",
      body: `Your booking for ${event.title} is confirmed.`,
      read: false,
      createdAt: serverTimestamp(),
      data: { eventId: event.id },
    });

    router.replace({
      pathname: "/event/confirmation",
      params: {
        bookingId: docRef.id,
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
    Alert.alert("Booking Failed", "Please try again.");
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
      onIncreaseTickets={() => setTickets((t) => t + 1)}
      onDecreaseTickets={() => setTickets((t) => (t > 1 ? t - 1 : 1))}
      onConfirm={handleConfirmBooking}
      dietaryTags={dietaryTags}
      onToggleDietaryTag={toggleDietaryTag}
      dietaryOtherSelected={dietaryOtherSelected}
      onToggleDietaryOther={toggleDietaryOther}
      dietaryOtherNote={dietaryOtherNote}
      onChangeDietaryOtherNote={setDietaryOtherNote}
      multiTicket={tickets >= 2} 
    />
  );

  
}
