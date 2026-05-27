import {
  STRIPE_CURRENCY,
  STRIPE_MERCHANT_COUNTRY,
  STRIPE_PUBLISHABLE_KEY,
} from "@/config/stripe";
import { PaymentScreenUI } from "@/screens/event/payment-UI";
import { notifyBookingConfirmed } from "@/services/bookingNotifications";
import { auth, db } from "@/services/authService";
import { bookingEventSnapshot } from "@/utils/bookingEventSnapshot";
import { validateClientBookingCapacity } from "@/utils/bookingCapacity";
import { enrichEventDoc } from "@/utils/eventAccess";
import type { EventDoc } from "@/types/type";
import {
  priceStringToMinorUnits,
  requestPaymentIntentClientSecret,
} from "@/services/stripePaymentIntent";
import { FirebaseAuthTypes } from "@react-native-firebase/auth";
import {
  collection,
  doc,
  getDoc,
  runTransaction,
  serverTimestamp,
} from "@react-native-firebase/firestore";
import { usePaymentSheet } from "@stripe/stripe-react-native";
import * as Linking from "expo-linking";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useState } from "react";
import { Alert } from "react-native";

/**
 * @summary Extracts Stripe PaymentIntent id from a client secret value.
 * @param clientSecret - Stripe client secret in the form `pi_xxx_secret_xxx`.
 * @throws {never} String parsing does not throw.
 * @Returns {string} PaymentIntent id or empty string when format is invalid.
 */
function paymentIntentIdFromClientSecret(clientSecret: string): string {
  const idx = clientSecret.indexOf("_secret_");
  if (idx === -1) return "";
  return clientSecret.slice(0, idx);
}

/**
 * @summary Opens Stripe Payment Sheet for tickets or membership, then confirms booking for paid events.
 */
export default function PaymentScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const { initPaymentSheet, presentPaymentSheet } = usePaymentSheet();
  const [processing, setProcessing] = useState(false);

  const paymentData = {
    type: String(params.type ?? "membership"),
    title: String(params.title ?? "Premium Plan"),
    price: String(params.price ?? "9.99"),
    ticketType: String(params.ticketType ?? "Membership"),
    image: String(params.image ?? ""),
    time: String(params.time ?? ""),
    location: String(params.location ?? ""),
    ticketCount: String(params.ticketCount ?? "1"),
    benefits: String(params.benefits ?? ""),
    eventId: String(params.eventId ?? ""),
    dietaryTagsJson: String(params.dietaryTags ?? "[]"),
    dietaryOtherSelected: String(params.dietaryOtherSelected ?? "0"),
    dietaryOtherNote: String(params.dietaryOtherNote ?? ""),
    attendeesJson: String(params.attendees ?? "[]"),
  };

  /**
   * @summary Persists event booking data after checkout and routes to confirmation.
   * @param bookingId - Initial booking identifier placeholder before Firestore write.
   * @param user - Authenticated Firebase user for booking ownership.
   * @param amountMinor - Checkout total in minor currency units (cents).
   * @param stripePaymentIntentId - Stripe PaymentIntent id, when a paid sheet completed.
   * @throws {never} Errors are handled with alerts and guarded returns.
   * @Returns {Promise<void>} Resolves when storage and navigation complete.
   */
  const handleStorage = async (bookingId: string, user: FirebaseAuthTypes.User, amountMinor: number, stripePaymentIntentId?: string | null) => {
    try{
      if (paymentData.type === "event" && paymentData.eventId) {
        const requestedTickets = Number.parseInt(paymentData.ticketCount, 10) || 1;
        const storageGuard = await validateClientBookingCapacity({
          uid: user.uid,
          eventId: paymentData.eventId,
          requestedTickets,
        });
        if (!storageGuard.ok) {
          Alert.alert(storageGuard.title, storageGuard.message);
          return;
        }

        let dietaryTags: string[] = [];
        try {
          dietaryTags = JSON.parse(paymentData.dietaryTagsJson) as string[];
          if (!Array.isArray(dietaryTags)) dietaryTags = [];
        } catch {
          dietaryTags = [];
        }
        const dietaryOtherSelected = paymentData.dietaryOtherSelected === "1";
        const otherTrim = paymentData.dietaryOtherNote.trim();
        const summaryParts: string[] = [...dietaryTags];
        if (dietaryOtherSelected) {
          summaryParts.push(otherTrim ? `Other: ${otherTrim}` : "Other");
        }
        const dietarySummary = summaryParts.length ? summaryParts.join(", ") : "";

        const dietaryFields: Record<string, unknown> = {};
        if (dietaryTags.length) dietaryFields.dietaryTags = [...dietaryTags];
        if (dietaryOtherSelected && otherTrim) {
          dietaryFields.dietaryOtherNote = otherTrim;
        }
        if (dietarySummary) dietaryFields.dietaryRequirements = dietarySummary;

        const userBookingsRef = collection(db, "users", user.uid, "bookings");
        
        let attendees: unknown[] = [];
        try {
          const parsed = JSON.parse(paymentData.attendeesJson);
          if (Array.isArray(parsed) && parsed.length > 0) {
            attendees = parsed;
          }
        } catch {
          attendees = [];
        }
        
        const eventSnap = await getDoc(doc(db, "events", paymentData.eventId));
        const embeddedEvent = eventSnap.exists()
          ? bookingEventSnapshot(
              enrichEventDoc({
                ...(eventSnap.data() as Omit<EventDoc, "id">),
                id: eventSnap.id,
              }),
            )
          : {
              title: paymentData.title,
              image: paymentData.image,
              address: paymentData.location,
              dateTime: undefined as unknown as EventDoc["dateTime"],
            };

        bookingId = await runTransaction(db, async (transaction) => {
          const eventRef = doc(db, "events", paymentData.eventId);
          const liveSnap = await transaction.get(eventRef);
          if (!liveSnap.exists()) {
            throw new Error("EVENT_MISSING");
          }

          const live = liveSnap.data() as Partial<EventDoc>;
          const totalTicketsLive = Number(live.totalTickets ?? 0);
          const capacityLimitLive =
            Number.isFinite(totalTicketsLive) && totalTicketsLive > 0 ? totalTicketsLive : 0;
          const soldLiveRaw = Number(live.ticketsSold ?? 0);
          const soldLive = Number.isFinite(soldLiveRaw) ? soldLiveRaw : 0;

          if (capacityLimitLive > 0) {
            const remaining = Math.max(0, capacityLimitLive - soldLive);
            if (remaining < requestedTickets) {
              throw new Error("SOLD_OUT");
            }
          }

          transaction.update(eventRef, { ticketsSold: soldLive + requestedTickets });

          const bookingRef = doc(collection(db, "users", user.uid, "bookings"));
          transaction.set(bookingRef, {
            eventId: paymentData.eventId,
            eventTitle: paymentData.title,
            ticketCount: requestedTickets,
            totalPaid: amountMinor / 100,
            status: "confirmed",
            paymentProvider: "stripe",
            stripePaymentIntentId: stripePaymentIntentId || null,
            createdAt: serverTimestamp(),
            ...(Object.keys(dietaryFields).length ? dietaryFields : {}),
            ...(attendees.length ? { attendees } : {}),
            event: embeddedEvent,
          });

          return bookingRef.id;
        });

        try {
          await notifyBookingConfirmed(
            user.uid,
            paymentData.eventId,
            paymentData.title,
          );
        } catch (notifErr) {
          console.warn("[booking] booking_confirmed notify failed:", notifErr);
        }
      }

      router.replace({
        pathname: "/event/confirmation",
        params: {
          title: paymentData.title,
          totalCost: `$${Number.parseFloat(paymentData.price.replace(/[^0-9.]/g, "")).toFixed(2)}`,
          ticketType: paymentData.ticketType,
          bookingId,
          time:
              paymentData.type === "event"
                  ? paymentData.time
                  : "Membership activated",
          location:
              paymentData.type === "event"
                  ? paymentData.location
                  : "Digital membership",
          image:
              paymentData.type === "event"
                  ? paymentData.image
                  : "https://via.placeholder.com/600x400.png?text=Membership",
          ticketCount:
              paymentData.type === "event" ? paymentData.ticketCount : "1",
          type: paymentData.type,
          benefits: paymentData.benefits,
          eventId: paymentData.eventId,
        },
      } as any);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Something went wrong.";
      if (msg === "SOLD_OUT") {
        Alert.alert("Event full", "Not enough tickets left for this event.");
      } else if (msg === "EVENT_MISSING") {
        Alert.alert("Event unavailable", "This event is no longer available.");
      } else {
        Alert.alert("Payment error", msg);
      }
    } finally {
      setProcessing(false);
    }
  }

  /**
   * @summary Validates checkout prerequisites, opens Stripe sheet, and finalizes booking storage.
   * @throws {never} Validation and payment failures are surfaced via alerts.
   * @Returns {Promise<void>} Resolves after payment flow completes or exits early.
   */
  const handlePayment = async () => {
    const user = auth.currentUser;
    if (!user) {
      Alert.alert("Error", "You must be logged in to pay.");
      return;
    }

    if (!STRIPE_PUBLISHABLE_KEY) {
      Alert.alert(
        "Stripe not configured",
        "Set EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY in your environment.",
      );
      return;
    }

    if (paymentData.type === "event" && paymentData.eventId) {
      const requestedTickets = Number.parseInt(paymentData.ticketCount, 10) || 1;
      const capacityGuard = await validateClientBookingCapacity({
        uid: user.uid,
        eventId: paymentData.eventId,
        requestedTickets,
      });
      if (!capacityGuard.ok) {
        Alert.alert(capacityGuard.title, capacityGuard.message);
        return;
      }
    }

    const amountMinor = priceStringToMinorUnits(paymentData.price);

    if (amountMinor === 0) {
      let bookingId = `PAY-${Date.now()}`;

      await handleStorage(bookingId, user, amountMinor, null)
      return
    } else if (amountMinor < 1) {
      Alert.alert("Error", "Invalid amount for checkout.");
      return;
    }

    setProcessing(true);
    try {
      const idToken = await user.getIdToken();
      const metadata: Record<string, string> = {
        checkoutType: paymentData.type,
        userId: user.uid,
      };
      if (paymentData.eventId) {
        metadata.eventId = paymentData.eventId;
      }
      metadata.ticketCount = paymentData.ticketCount;

      const intentResult = await requestPaymentIntentClientSecret(
        {
          amount: amountMinor,
          currency: STRIPE_CURRENCY,
          metadata,
        },
        idToken,
      );

      if ("error" in intentResult) {
        Alert.alert("Payment setup on App failed", intentResult.error);
        return;
      }

      const { clientSecret } = intentResult;
      const displayAmount = paymentData.price.replace(/[^0-9.]/g, "");

      const { error: initError } = await initPaymentSheet({
        merchantDisplayName: "GMA Connect",
        paymentIntentClientSecret: clientSecret,
        returnURL: Linking.createURL("stripe-redirect"),
        applePay: {
          merchantCountryCode: STRIPE_MERCHANT_COUNTRY,
          cartItems: [
            {
              paymentType: "Immediate",
              label: paymentData.title.slice(0, 60),
              amount: displayAmount || "0.00",
            },
          ],
        },
        googlePay: {
          merchantCountryCode: STRIPE_MERCHANT_COUNTRY,
          currencyCode: STRIPE_CURRENCY.toUpperCase(),
          testEnv: __DEV__,
        },
      });

      if (initError) {
        Alert.alert("Checkout error", initError.message);
        return;
      }

      const { error: presentError } = await presentPaymentSheet();

      if (presentError) {
        if (presentError.code === "Canceled") {
          return;
        }
        Alert.alert("Payment failed", presentError.message);
        return;
      }

      const stripePaymentIntentId = paymentIntentIdFromClientSecret(clientSecret);
      let bookingId = stripePaymentIntentId || `PAY-${Date.now()}`;
      await handleStorage(bookingId, user, amountMinor, stripePaymentIntentId)

    } catch (e) {
      const msg = e instanceof Error ? e.message : "Something went wrong.";
      Alert.alert("Payment error", msg);
    } finally {
      setProcessing(false);
    }
  };

  return (
    <PaymentScreenUI
      type={paymentData.type}
      title={paymentData.title}
      price={paymentData.price}
      ticketType={paymentData.ticketType}
      time={paymentData.time}
      location={paymentData.location}
      ticketCount={paymentData.ticketCount}
      benefits={paymentData.benefits}
      processing={processing}
      onConfirmPayment={handlePayment}
    />
  );
}
