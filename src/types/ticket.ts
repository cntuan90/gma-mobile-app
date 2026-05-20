import { FirebaseFirestoreTypes } from "@react-native-firebase/firestore";

export type TicketQrPayload = {
  ticketId: string;
  eventId: string;
  userId: string;
};

export type TicketDoc = {
  ticketId: string;
  eventId: string;
  userId: string;
  bookingId: string;
  scannedBy: string;
  checkedInAt: FirebaseFirestoreTypes.Timestamp | FirebaseFirestoreTypes.FieldValue;
};

export type AttendeeDetail = {
  firstName: string;
  lastName: string;
  email: string;
  dietaryTags: string[];
  dietaryOtherNote?: string;
  isRegistered: boolean;
  userId?: string;
  membershipStatus?: string;
};