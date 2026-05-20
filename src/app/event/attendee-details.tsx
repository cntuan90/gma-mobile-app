import {
  AttendeeDetailsUI,
  AttendeeFormState,
  ValidationResult,
} from "@/screens/event/attendee-details-UI";
import { auth, db } from "@/services/authService";
import { AttendeeDetail } from "@/types/ticket";
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  where,
} from "@react-native-firebase/firestore";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useState } from "react";
import { Alert } from "react-native";

/** Builds an empty form state for each ticket. */
function buildInitialAttendees(count: number): AttendeeFormState[] {
  return Array.from({ length: count }, () => ({
    title: "",
    name: "",
    email: "",
    dietaryTags: [],
    dietaryOtherSelected: false,
    dietaryOtherNote: "",
  }));
}

/**
 * @summary Queries Firestore users collection by email to check registration + membershipStatus.
 */
async function lookupByEmail(email: string): Promise<{
  isRegistered: boolean;
  userId?: string;
  membershipStatus?: string;
}> {
  const q = query(
    collection(db, "users"),
    where("email", "==", email.toLowerCase().trim())
  );
  const snap = await getDocs(q);
  if (snap.empty) return { isRegistered: false };
  const userDoc = snap.docs[0];
  const data = userDoc.data();
  return {
    isRegistered: true,
    userId: userDoc.id,
    membershipStatus: data.membershipStatus,
  };
}

/**
 * @summary Validates attendee emails against Firestore and routes to payment or confirmation.
 */
export default function AttendeeDetailsRoute() {
  const router = useRouter();
  const params = useLocalSearchParams();

  // Params passed from booking.tsx
  const ticketCount = Number(params.ticketCount ?? 2);
  const eventId = String(params.eventId ?? "");
  const isFreeEvent = params.isFreeEvent === "1";
  const title = String(params.title ?? "");
  const time = String(params.time ?? "");
  const location = String(params.location ?? "");
  const image = String(params.image ?? "");
  const price = String(params.price ?? "0");
  const maxTicketsPerUser = String(params.maxTicketsPerUser ?? "10");
  // Booker-level dietary (collected on the booking screen)
  const bookingDietaryTags = JSON.parse(
    String(params.dietaryTags ?? "[]")
  ) as string[];
  const bookingDietaryOtherSelected = params.dietaryOtherSelected === "1";
  const bookingDietaryOtherNote = String(params.dietaryOtherNote ?? "");

  const [attendees, setAttendees] = useState<AttendeeFormState[]>(
    buildInitialAttendees(ticketCount)
  );
  const [processing, setProcessing] = useState(false);
  const [validationResults, setValidationResults] = useState<ValidationResult[]>(
    Array(ticketCount).fill(null)
  );

  const handleChangeField = (
    index: number,
    field: keyof AttendeeFormState,
    value: any
  ) => {
    setAttendees((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: value };
      return updated;
    });
    // Clear badge when the user edits their email
    if (field === "email") {
      setValidationResults((prev) => {
        const updated = [...prev];
        updated[index] = null;
        return updated;
      });
    }
  };

  const handleToggleDietaryTag = (index: number, label: string) => {
    setAttendees((prev) => {
      const updated = [...prev];
      const tags = updated[index].dietaryTags;
      updated[index] = {
        ...updated[index],
        dietaryTags: tags.includes(label)
          ? tags.filter((t) => t !== label)
          : [...tags, label],
      };
      return updated;
    });
  };

  const handleToggleDietaryOther = (index: number) => {
    setAttendees((prev) => {
      const updated = [...prev];
      const current = updated[index].dietaryOtherSelected;
      updated[index] = {
        ...updated[index],
        dietaryOtherSelected: !current,
        dietaryOtherNote: current ? "" : updated[index].dietaryOtherNote,
      };
      return updated;
    });
  };

  const handleSubmit = async () => {
    // 1. Client-side field validation
    for (let i = 0; i < attendees.length; i++) {
      const a = attendees[i];
      if (!a.title) {
        Alert.alert("Missing info", `Please select a title for Attendee ${i + 1}.`);
        return;
      }
      if (!a.name.trim()) {
        Alert.alert("Missing info", `Please enter a name for Attendee ${i + 1}.`);
        return;
      }
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!a.email.trim() || !emailRegex.test(a.email.trim())) {
        Alert.alert(
          "Invalid email",
          `Please enter a valid email for Attendee ${i + 1}.`
        );
        return;
      }
    }

    setProcessing(true);

    try {
      // 2. Validate all emails against Firestore in parallel
      const lookupResults = await Promise.all(
        attendees.map((a) => lookupByEmail(a.email))
      );

      // Show result badges on screen
      setValidationResults(
        lookupResults.map((r) => ({
          isRegistered: r.isRegistered,
          membershipStatus: r.membershipStatus,
        }))
      );

      // 3. Build validated AttendeeDetail array
      const validatedAttendees: AttendeeDetail[] = attendees.map((a, i) => {
        const otherTrim = a.dietaryOtherNote.trim();
        return {
          title: a.title,
          name: a.name.trim(),
          email: a.email.toLowerCase().trim(),
          dietaryTags: a.dietaryTags,
          ...(a.dietaryOtherSelected && otherTrim
            ? { dietaryOtherNote: otherTrim }
            : {}),
          isRegistered: lookupResults[i].isRegistered,
          ...(lookupResults[i].userId
            ? { userId: lookupResults[i].userId }
            : {}),
          ...(lookupResults[i].membershipStatus
            ? { membershipStatus: lookupResults[i].membershipStatus }
            : {}),
        };
      });

      // 4a. Paid event → pass attendees to Stripe payment screen
      if (!isFreeEvent) {
        router.push({
          pathname: "/event/payment",
          params: {
            type: "event",
            title,
            price,
            ticketType: "Paid event",
            time,
            location,
            ticketCount: String(ticketCount),
            maxTicketsPerUser,
            image,
            eventId,
            benefits: "",
            dietaryTags: JSON.stringify(bookingDietaryTags),
            dietaryOtherSelected: bookingDietaryOtherSelected ? "1" : "0",
            dietaryOtherNote: bookingDietaryOtherNote,
            attendees: JSON.stringify(validatedAttendees), // ← picked up by payment logic
          },
        } as any);
        return;
      }

      // 4b. Free event → create booking document directly
      const user = auth.currentUser;
      if (!user) {
        Alert.alert("Error", "You must be logged in.");
        return;
      }

      // Re-fetch event to get the Firestore Timestamp for event.dateTime
      const eventSnap = await getDoc(doc(db, "events", eventId));
      const eventData = eventSnap.exists() ? eventSnap.data() : null;

      // Build booker dietary fields
      const summaryParts: string[] = [...bookingDietaryTags];
      if (bookingDietaryOtherSelected) {
        summaryParts.push(
          bookingDietaryOtherNote
            ? `Other: ${bookingDietaryOtherNote}`
            : "Other"
        );
      }
      const dietarySummary = summaryParts.join(", ");
      const dietaryFields: Record<string, unknown> = {};
      if (bookingDietaryTags.length) dietaryFields.dietaryTags = bookingDietaryTags;
      if (bookingDietaryOtherSelected && bookingDietaryOtherNote) {
        dietaryFields.dietaryOtherNote = bookingDietaryOtherNote;
      }
      if (dietarySummary) dietaryFields.dietaryRequirements = dietarySummary;

      const userBookingsRef = collection(db, "users", user.uid, "bookings");
      const docRef = await addDoc(userBookingsRef, {
        eventId,
        eventTitle: title,
        ticketCount,
        totalPaid: 0,
        status: "confirmed",
        createdAt: serverTimestamp(),
        attendees: validatedAttendees,
        ...(Object.keys(dietaryFields).length ? dietaryFields : {}),
        event: {
          title,
          image,
          dateTime: eventData?.dateTime ?? null,
          address: location,
        },
      });

      await addDoc(collection(db, "users", user.uid, "notifications"), {
        kind: "event_booking_confirmed",
        title: "Booking Confirmed",
        body: `Your booking for ${title} is confirmed.`,
        read: false,
        createdAt: serverTimestamp(),
        data: { eventId },
      });

      router.replace({
        pathname: "/event/confirmation",
        params: {
          bookingId: docRef.id,
          title,
          time,
          location,
          totalPrice: "Free",
          eventId,
          image,
          ticketCount: String(ticketCount),
          ticketType: "Free Event",
        },
      } as any);
    } catch (error) {
      console.error("Attendee validation error:", error);
      Alert.alert("Error", "Could not validate attendees. Please try again.");
    } finally {
      setProcessing(false);
    }
  };

  return (
    <AttendeeDetailsUI
      ticketCount={ticketCount}
      attendees={attendees}
      processing={processing}
      validationResults={validationResults}
      onChangeField={handleChangeField}
      onToggleDietaryTag={handleToggleDietaryTag}
      onToggleDietaryOther={handleToggleDietaryOther}
      onSubmit={handleSubmit}
      onBack={() => router.back()}
    />
  );
}