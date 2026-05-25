import type { EventDoc } from "@/types/type";

export type EventPricingType = "free" | "paid";

export function deriveEventType(
  memberPrice: number,
  nonMemberPrice: number,
): EventPricingType {
  return memberPrice === 0 && nonMemberPrice === 0 ? "free" : "paid";
}

export function enrichEventDoc(
  event: EventDoc & { id?: string },
): EventDoc & { id?: string } {
  const memberPrice =
    event.ticketPrices?.member ?? event.memberPrice ?? 0;
  const nonMemberPrice =
    event.ticketPrices?.nonMember ?? event.nonMemberPrice ?? 0;

  return {
    ...event,
    memberPrice,
    nonMemberPrice,
    type: event.type ?? deriveEventType(memberPrice, nonMemberPrice),
  };
}

export function normalizeTicketAccess(access?: string | null): string {
  return String(access ?? "all")
    .trim()
    .toLowerCase()
    .replace(/-/g, "_");
}

export function isMembersOnlyAccess(ticketAccess?: string | null): boolean {
  const normalized = normalizeTicketAccess(ticketAccess);
  return (
    normalized === "members_only" ||
    normalized === "subscriber_only" ||
    normalized === "subscribers_only"
  );
}

export function isSubscriberActive(membershipStatus?: string | null): boolean {
  return membershipStatus === "active";
}

/** True when only subscribed members may book (ticketAccess), not merely paid pricing. */
export function requiresSubscriptionToBook(
  event: Pick<EventDoc, "ticketAccess">,
): boolean {
  return isMembersOnlyAccess(event.ticketAccess);
}

export function canBookEvent(
  event: Pick<EventDoc, "ticketAccess">,
  membershipStatus?: string | null,
): boolean {
  if (!requiresSubscriptionToBook(event)) return true;
  return isSubscriberActive(membershipStatus);
}

export function getEventAccessLabel(
  event: Pick<
    EventDoc,
    | "type"
    | "ticketAccess"
    | "ticketPrices"
    | "memberPrice"
    | "nonMemberPrice"
  >,
  membershipStatus?: string | null,
): string {
  const memberPrice =
    event.ticketPrices?.member ?? event.memberPrice ?? 0;
  const nonMemberPrice =
    event.ticketPrices?.nonMember ?? event.nonMemberPrice ?? 0;
  const pricingType =
    event.type ?? deriveEventType(memberPrice, nonMemberPrice);

  if (isMembersOnlyAccess(event.ticketAccess)) {
    return "Subscribers only";
  }

  if (pricingType === "free") {
    return "Free for everyone";
  }

  if (memberPrice === 0 && nonMemberPrice > 0) {
    return isSubscriberActive(membershipStatus)
      ? "Free for members"
      : `Free for members · $${nonMemberPrice} for others`;
  }

  if (nonMemberPrice > 0) {
    return isSubscriberActive(membershipStatus)
      ? "Member pricing"
      : `$${nonMemberPrice} per ticket`;
  }

  return "Paid event";
}

/** Events on or after local midnight today. */
export function isEventUpcoming(
  event: Pick<EventDoc, "dateTime">,
  now: Date = new Date(),
): boolean {
  const eventDate = event.dateTime?.toDate?.();
  if (!eventDate || Number.isNaN(eventDate.getTime())) return false;

  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  return eventDate.getTime() >= startOfToday.getTime();
}

export function filterUpcomingEvents<T extends Pick<EventDoc, "dateTime">>(
  events: T[],
  now: Date = new Date(),
): T[] {
  return events.filter((event) => isEventUpcoming(event, now));
}
