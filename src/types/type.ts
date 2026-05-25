import { FirebaseFirestoreTypes } from "@react-native-firebase/firestore";
import { ReactNode } from "react";
import type { NotificationSettings } from "./notificationSettings";
import type { PronounValue } from "@/constants/pronouns";
import type { AttendeeDetail } from "./ticket";

export type Category = "all" | "connect" | "grow" | "thrive";

export type UserDoc = {
  email: string;
  firstName: string;
  lastName: string;
  pronouns?: PronounValue | null;
  dateOfBirth: FirebaseFirestoreTypes.Timestamp | null;
  role: string;
  selectedTags: string[];
  onboardingComplete: boolean;
  createdAt:
    | FirebaseFirestoreTypes.FieldValue
    | FirebaseFirestoreTypes.Timestamp
    | null;
  /** FCM device tokens (web + Android); same shape as the partner portal. */
  fcmTokens?: string[];
  fcmTokenUpdatedAt?: FirebaseFirestoreTypes.Timestamp;
  /** Member app notification toggles. */
  notificationSettings?: NotificationSettings;
  // Optional fields used by social providers
  photoURL?: string;
  authProvider?: "google" | "facebook" | "password" | string;
  membershipStatus?: "active" | "inactive" | "paused" | string;
  membershipProvider?: "google_play" | string;
  membershipSku?: string;
  membershipPurchaseToken?: string;
  membershipAutoRenew?: boolean;
  membershipUpdatedAt?: FirebaseFirestoreTypes.Timestamp | null;

  tracking_logs?: TrackingLog[];
};

export interface TicketPrices {
  member: number;
  nonMember: number;
}

export type EventDoc = {
  id?: string;
  title: string;
  description: string;
  address: string;
  location: FirebaseFirestoreTypes.GeoPoint;
  image: string; // URL string
  /** List/card thumbnail from Storage (`cover_thumb.jpg`); prefer in lists over `image`. */
  imageThumbUrl?: string;
  type: "free" | "paid";
  interestTags: string[];
  category: Category;

  // --- Date & Time ---
  dateTime: FirebaseFirestoreTypes.Timestamp;

  // Statuses & Settings
  status: "available" | "sold_out" | "cancelled" | string; // Adjust strings as needed
  eventApprovalStatus: "approved" | "pending" | "rejected" | string;
  ticketAccess: "members_only" | "all" | string;
  isAd: boolean;

  // Capacities & Metrics
  eventCapacity: number;
  totalTickets: number;
  ticketsSold: number;
  maxTicketsPerUser: number;
  eventDuration: string; // e.g., "30 minutes"

  // Pricing
  memberPrice: number;
  nonMemberPrice: number;
  ticketPrices: TicketPrices;

  // --- Admin & Partner Portal Workflow ---
  submittedBy?: string; // partnerId
  rejectionReason?: string;

  // --- Metadata ---
  createdAt?: FirebaseFirestoreTypes.Timestamp;
  updatedAt?: FirebaseFirestoreTypes.Timestamp;
};

export type EventCardPreview = Pick<
    EventDoc,
    'id' | 'title' | 'image' | 'imageThumbUrl' | 'dateTime' | 'address'
>;

export interface EventCardProps {
  event: EventDoc | EventCardPreview;
  onPressCard?: () => void;
  onPressRsvp?: () => void;
  onPressBookmark?: () => void;
  showBookmark?: boolean;
  bookmarked?: boolean;
  footerContent?: ReactNode;
  showRsvpButton?: boolean;
}

export type LearningDoc = {
  id: string;
  title: string;
  duration: string;
  description?: string;
  /** HTTPS thumbnail for list/cards (Firebase Storage download URL). */
  thumbnailUrl?: string;
  /** HTTPS URL for the main video (Firebase Storage download URL). */
  videoDownloadUrl?: string;
  /** HTTPS URL for PDFs or other attachments. */
  attachmentDownloadUrl?: string;
  accessType: "free" | "paid";
  isBookmarked: boolean;
  interestTags?: string[];

  // --- Metadata ---
  createdAt?: FirebaseFirestoreTypes.Timestamp;
  updatedAt?: FirebaseFirestoreTypes.Timestamp;
};

export interface ProfileFormData {
  firstName: string;
  lastName: string;
  email: string;
}
// Stores the valid spelling for every Hobart category.
export type InterestKey =
  | "Social Networking"
  | "Cultural & Community Events"
  | "Creative Arts & Crafts"
  | "Games, Trivia & Bingo"
  | "Food & Cooking"
  | "Music & Karaoke"
  | "Book Club"
  | "Theatre & Movies"
  | "Professional Networking"
  | "Career Development & Info"
  | "Workshops & Skill Share"
  | "Mentoring & Coaching"
  | "Financial Literacy & Investing"
  | "Real Estate & Home Ownership"
  | "Public Speaking & Communication"
  | "Entrepreneurship"
  | "Running & Walking"
  | "Hiking & Outdoor Adventure"
  | "Yoga & Pilates"
  | "Gym & Fitness"
  | "Team Sports"
  | "Wellness & Retreats"
  | "Climbing & Extreme Sports"
  | "Cycling & Riding"
  | "Healthy Eating";

// Data store for UI
export const INTEREST_TAGS: { key: InterestKey; label: string }[] = [
  { key: "Social Networking", label: "Social Networking" },
  { key: "Cultural & Community Events", label: "Cultural & Community Events" },
  { key: "Creative Arts & Crafts", label: "Creative Arts & Crafts" },
  { key: "Games, Trivia & Bingo", label: "Games, Trivia & Bingo" },
  { key: "Food & Cooking", label: "Food & Cooking" },
  { key: "Music & Karaoke", label: "Music & Karaoke" },
  { key: "Book Club", label: "Book Club" },
  { key: "Theatre & Movies", label: "Theatre & Movies" },
  { key: "Professional Networking", label: "Professional Networking" },
  { key: "Career Development & Info", label: "Career Development & Info" },
  { key: "Entrepreneurship", label: "Entrepreneurship" },
  { key: "Workshops & Skill Share", label: "Workshops & Skill Share" },
  { key: "Mentoring & Coaching", label: "Mentoring & Coaching" },
  {
    key: "Financial Literacy & Investing",
    label: "Financial Literacy & Investing",
  },
  { key: "Gym & Fitness", label: "Gym & Fitness" },
  {
    key: "Real Estate & Home Ownership",
    label: "Real Estate & Home Ownership",
  },
  { key: "Team Sports", label: "Team Sports" },
  {
    key: "Public Speaking & Communication",
    label: "Public Speaking & Communication",
  },
  { key: "Yoga & Pilates", label: "Yoga & Pilates" },
  { key: "Running & Walking", label: "Running & Walking" },
  { key: "Hiking & Outdoor Adventure", label: "Hiking & Outdoor Adventure" },
  { key: "Wellness & Retreats", label: "Wellness & Retreats" },
  { key: "Climbing & Extreme Sports", label: "Climbing & Extreme Sports" },
  { key: "Cycling & Riding", label: "Cycling & Riding" },
  { key: "Healthy Eating", label: "Healthy Eating" },
];

export const EVENT_CATEGORIES = [
  {
    category: "Connect",
    focus: "Social & Cultural",
    items: [
      { id: 1, name: "Social Networking" },
      { id: 2, name: "Cultural & Community Events" },
      { id: 3, name: "Creative Arts & Crafts" },
      { id: 4, name: "Games, Trivia & Bingo" },
      { id: 5, name: "Food & Cooking" },
      { id: 6, name: "Music & Karaoke" },
      { id: 7, name: "Book Club" },
      { id: 8, name: "Theatre & Movies" },
    ],
  },
  {
    category: "Grow",
    focus: "Professional & Skills",
    items: [
      { id: 9, name: "Professional Networking" },
      { id: 10, name: "Career Development & Info" },
      { id: 11, name: "Workshops & Skill Share" },
      { id: 12, name: "Mentoring & Coaching" },
      { id: 13, name: "Financial Literacy & Investing" },
      { id: 14, name: "Real Estate & Home Ownership" },
      { id: 15, name: "Public Speaking & Communication" },
      { id: 16, name: "Entrepreneurship" },
    ],
  },
  {
    category: "Thrive",
    focus: "Health & Wellness",
    items: [
      { id: 17, name: "Running & Walking" },
      { id: 18, name: "Hiking & Outdoor Adventure" },
      { id: 19, name: "Yoga & Pilates" },
      { id: 20, name: "Gym & Fitness" },
      { id: 21, name: "Team Sports" },
      { id: 22, name: "Wellness & Retreats" },
      { id: 23, name: "Climbing & Extreme Sports" },
      { id: 24, name: "Cycling & Riding" },
      { id: 25, name: "Healthy Eating" },
    ],
  },
] as const;

export interface TrackingLog {
  event: "search" | "event_card_press";
  timestamp: any; // Firestore Timestamp
  event_category?: string;
  item_id?: string;
  search_term?: string;
}

/** Stored on booking documents; legacy `cancelled` rows are hidden (cancel now deletes the doc). */
export type BookingStatus = "confirmed" | "cancelled";

export type Booking = {
  id: string;
  eventId: string;
  ticketCount: number;
  totalPaid: number;
  status: BookingStatus | string;
  createdAt: FirebaseFirestoreTypes.Timestamp;
  /** Human-readable summary for display (and legacy rows). */
  dietaryRequirements?: string;
  /** Preset dietary tags chosen at booking (e.g. Vegan, Halal). */
  dietaryTags?: string[];
  /** Free-text when "Other" was selected. */
  dietaryOtherNote?: string;
  attendees?: AttendeeDetail[];

  event: {
    title: string;
    image: string;
    imageThumbUrl?: string;
    dateTime: FirebaseFirestoreTypes.Timestamp;
    address: string;
  };
};
