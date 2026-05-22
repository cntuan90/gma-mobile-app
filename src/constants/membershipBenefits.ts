/** Shared copy for membership screens (My Membership + Membership Plans). */

export const FREE_PLAN_BENEFITS = {
  title: "Benefits of Free Plan",
  shortItems: [
    "Browse personalized events",
    "RSVP to events",
    "Access free learning content",
  ],
  learnMoreTitle: "Free Plan",
  learnMoreMessage:
    "The Free Plan includes:\n\n" +
    "• Browse personalized events based on your interests and location\n" +
    "• RSVP to events and register for paid tickets at standard (non-member) pricing\n" +
    "• Access free learning content in the app\n\n" +
    "Some events and features are for Premium members only (early access, member ticket pricing, priority booking, and exclusive content). You can upgrade to GMA Premium anytime via Google Play.",
} as const;

export const PREMIUM_PLAN_BENEFITS = {
  title: "Your Benefits",
  shortItems: [
    "Early access to selected events",
    "Discounted member ticket pricing",
    "Priority booking",
    "Exclusive premium learning content",
  ],
  learnMoreTitle: "GMA Premium",
  learnMoreMessage:
    "GMA Premium includes everything in the Free Plan, plus:\n\n" +
    "• Early access to selected events before they open to everyone\n" +
    "• Discounted member pricing on paid event tickets\n" +
    "• Priority booking when events have limited capacity\n" +
    "• Exclusive premium learning content\n\n" +
    "Subscriptions are billed through Google Play. Choose a plan above, then tap Subscribe with Google Play. You can change, pause, or cancel in your Google Play subscription settings.",
} as const;
