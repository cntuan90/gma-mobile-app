import {initializeApp} from "firebase-admin/app";

initializeApp();

export {createPaymentIntent} from "./paymentIntent";
export {handlePlaySubscriptionRtdn} from "./playSubscriptionRtdn";
export {processNotificationQueue} from "./processNotificationQueue";
export {scheduledEventReminders} from "./scheduledEventReminders";
export {pruneUnverifiedUsersWeekly} from "./pruneUnverifiedUsers";
export {
  onUserBookingCreatedUpdateTicketsSold,
  onUserBookingDeletedUpdateTicketsSold,
} from "./ticketsSoldTriggers";
