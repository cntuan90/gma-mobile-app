import {
  AttendeeDetailsUI,
  AttendeeFormState,
} from "@/screens/event/attendee-details-UI";
import { notifyBookingConfirmed } from "@/services/bookingNotifications";
import { bookingEventSnapshot } from "@/utils/bookingEventSnapshot";
import { validateClientBookingCapacity } from "@/utils/bookingCapacity";
import { enrichEventDoc } from "@/utils/eventAccess";
import type { EventDoc } from "@/types/type";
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

/**
 * @summary Calculates how many guest forms are needed beyond the logged-in booker.
 * @param ticketCount - Total tickets selected in booking checkout.
 * @throws {never} Pure numeric helper does not throw.
 * @Returns {number} Count of additional attendees to collect.
 */
function additionalAttendeeCount(ticketCount: number): number {
  return Math.max(0, ticketCount - 1);
}

/**
 * @summary Builds empty attendee form rows for each additional guest ticket.
 * @param count - Number of additional guest rows to initialize.
 * @throws {never} Pure state factory does not throw.
 * @Returns {AttendeeFormState[]} Initialized attendee form state array.
 */
function buildInitialAttendees(count: number): AttendeeFormState[] {
  return Array.from({ length: count }, () => ({
    firstName: "",
    lastName: "",
    email: "",
    dietaryTags: [],
    dietaryOtherSelected: false,
    dietaryOtherNote: "",
  }));
}

/** Active subscriber: registered user with membershipStatus === "active". */
/**
 * @summary Determines whether a looked-up guest is an active member.
 * @param lookup - Lookup result for a guest email.
 * @param lookup.isRegistered - Whether the guest email matches a user account.
 * @param lookup.membershipStatus - Membership status from the matched user document.
 * @throws {never} Pure predicate does not throw.
 * @Returns {boolean} True only for registered guests with active membership.
 */
function isGuestActiveMember(lookup: {
  isRegistered: boolean;
  membershipStatus?: string;
}): boolean {
  return lookup.isRegistered && lookup.membershipStatus === "active";
}

/**
 * @summary Builds the per-guest validation message for members-only events.
 * @param lookup - Lookup result for the guest email.
 * @param lookup.isRegistered - Whether the guest email belongs to a GMA account.
 * @param lookup.membershipStatus - Membership status for the guest account.
 * @param guestLabel - Human-readable label for alert messaging (e.g. "Guest 2").
 * @throws {never} Pure formatter does not throw.
 * @Returns {string | null} Error message when invalid, otherwise null.
 */
function guestMemberErrorMessage(
  lookup: { isRegistered: boolean; membershipStatus?: string },
  guestLabel: string,
): string | null {
  if (isGuestActiveMember(lookup)) return null;
  if (!lookup.isRegistered) {
    return `${guestLabel}: no GMA account found for this email. Guests must be subscribed members.`;
  }
  return `${guestLabel}: is not an active subscriber. Only members can be added to this event.`;
}

/**
 * @summary Looks up a user by email to verify registration and membership status.
 * @param email - Guest email address entered in attendee details.
 * @throws {never} Lookup failures resolve as not-registered via calling flow.
 * @Returns {Promise<{isRegistered: boolean; userId?: string; membershipStatus?: string;}>} Guest lookup result payload.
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
  const membersOnly = params.membersOnly === "1";
  const title = String(params.title ?? "");
  const time = String(params.time ?? "");
  const location = String(params.location ?? "");
  const image = String(params.image ?? "");
  const imageThumbUrl = String(params.imageThumbUrl ?? "");
  const price = String(params.price ?? "0");
  const maxTicketsPerUser = String(params.maxTicketsPerUser ?? "10");
  // Booker-level dietary (collected on the booking screen)
  const bookingDietaryTags = JSON.parse(
    String(params.dietaryTags ?? "[]")
  ) as string[];
  const bookingDietaryOtherSelected = params.dietaryOtherSelected === "1";
  const bookingDietaryOtherNote = String(params.dietaryOtherNote ?? "");

  const guestCount = additionalAttendeeCount(ticketCount);
  const isFreeEventPrice = price === "0" || price === "0.00" || price === "Free";
  const eventPriceLabel = isFreeEventPrice
    ? "Free Event"
    : `$${Number.parseFloat(price).toFixed(2)} total`;

  const [attendees, setAttendees] = useState<AttendeeFormState[]>(() =>
    buildInitialAttendees(guestCount),
  );
  const [processing, setProcessing] = useState(false);
  const [guestMemberErrors, setGuestMemberErrors] = useState<(string | null)[]>(
    () => Array(guestCount).fill(null),
  );

  /**
   * @summary Updates one attendee field and clears stale member errors after email edits.
   * @param index - Zero-based attendee row index.
   * @param field - Target attendee field key to update.
   * @param value - New value for the selected field.
   * @throws {never} State updates are local and guarded.
   * @Returns {void} Applies local form state updates.
   */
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
    if (field === "email") {
      setGuestMemberErrors((prev) => {
        const updated = [...prev];
        updated[index] = null;
        return updated;
      });
    }
  };

  /**
   * @summary Toggles a dietary preset tag for one attendee row.
   * @param index - Zero-based attendee row index.
   * @param label - Dietary tag label to add or remove.
   * @throws {never} State updates are local and guarded.
   * @Returns {void} Applies updated dietary tag selections.
   */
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

  /**
   * @summary Toggles the Other dietary option and clears note when turning it off.
   * @param index - Zero-based attendee row index.
   * @throws {never} State updates are local and guarded.
   * @Returns {void} Applies updated Other dietary state.
   */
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
      if (!a.firstName.trim()) {
        Alert.alert("Missing info", `Please enter a first name for Guest ${i + 1}.`);
        return;
      }
      if (!a.lastName.trim()) {
        Alert.alert("Missing info", `Please enter a last name for Guest ${i + 1}.`);
        return;
      }
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!a.email.trim() || !emailRegex.test(a.email.trim())) {
        Alert.alert(
          "Invalid email",
          `Please enter a valid email for Guest ${i + 1}.`
        );
        return;
      }
    }

    const user = auth.currentUser;
    if (!user?.email) {
      Alert.alert("Error", "You must be logged in.");
      return;
    }

    const bookerEmail = user.email.toLowerCase().trim();
    const duplicateBooker = attendees.some(
      (a) => a.email.toLowerCase().trim() === bookerEmail,
    );
    if (duplicateBooker) {
      Alert.alert(
        "Duplicate email",
        "Guest emails must be different from your account email.",
      );
      return;
    }

    const seenEmails = new Set<string>();
    for (let i = 0; i < attendees.length; i++) {
      const normalized = attendees[i].email.toLowerCase().trim();
      if (seenEmails.has(normalized)) {
        Alert.alert(
          "Duplicate email",
          `Each guest must have a unique email address (Guest ${i + 1}).`,
        );
        return;
      }
      seenEmails.add(normalized);
    }

    setProcessing(true);

    try {
      const capacityCheck = await validateClientBookingCapacity({
        uid: user.uid,
        eventId,
        requestedTickets: ticketCount,
      });
      if (!capacityCheck.ok) {
        Alert.alert(capacityCheck.title, capacityCheck.message);
        return;
      }

      // 2. Validate guest emails against Firestore in parallel
      const lookupResults = await Promise.all(
        attendees.map((a) => lookupByEmail(a.email)),
      );

      if (membersOnly) {
        const errors = attendees.map((_, i) =>
          guestMemberErrorMessage(
            lookupResults[i],
            guestCount === 1 ? "This guest" : `Guest ${i + 1}`,
          ),
        );
        const firstError = errors.find((e) => e !== null);
        if (firstError) {
          setGuestMemberErrors(errors);
          Alert.alert(
            "Members only",
            "This event is for subscribers only. Each guest must have an active GMA membership.\n\n" +
              errors.filter(Boolean).join("\n"),
          );
          return;
        }
        setGuestMemberErrors(attendees.map(() => null));
      }

      // Guest details only (booker is implied by the booking user)
      const validatedAttendees: AttendeeDetail[] = attendees.map((a, i) => {
        const otherTrim = a.dietaryOtherNote.trim();
        return {
          firstName: a.firstName.trim(),
          lastName: a.lastName.trim(),
          email: a.email.toLowerCase().trim(),
          dietaryTags: a.dietaryTags,
          ...(a.dietaryOtherSelected && otherTrim
            ? { dietaryOtherNote: otherTrim }
            : {}),
          isRegistered: lookupResults[i].isRegistered,
          membershipStatus: isGuestActiveMember(lookupResults[i])
            ? "active"
            : lookupResults[i].membershipStatus ?? "inactive",
          ...(lookupResults[i].userId
            ? { userId: lookupResults[i].userId }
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
            imageThumbUrl,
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
      // Re-fetch event to get the Firestore Timestamp for event.dateTime
      const eventSnap = await getDoc(doc(db, "events", eventId));
      if (!eventSnap.exists()) {
        Alert.alert("Error", "This event is no longer available.");
        return;
      }
      const embeddedEvent = bookingEventSnapshot(
        enrichEventDoc({
          ...(eventSnap.data() as Omit<EventDoc, "id">),
          id: eventSnap.id,
        }),
      );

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
        event: embeddedEvent,
      });

      try {
        await notifyBookingConfirmed(user.uid, eventId, title);
      } catch (notifErr) {
        console.warn("[booking] booking_confirmed notify failed:", notifErr);
      }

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
      guestCount={guestCount}
      membersOnly={membersOnly}
      guestMemberErrors={guestMemberErrors}
      eventTitle={title}
      eventTime={time}
      eventLocation={location}
      eventImage={image}
      eventImageThumbUrl={imageThumbUrl}
      eventPriceLabel={eventPriceLabel}
      attendees={attendees}
      processing={processing}
      onChangeField={handleChangeField}
      onToggleDietaryTag={handleToggleDietaryTag}
      onToggleDietaryOther={handleToggleDietaryOther}
      onSubmit={handleSubmit}
      onBack={() => router.back()}
    />
  );
}