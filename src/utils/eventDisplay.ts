/**
 * @summary Picks the smallest suitable image URL for event list/card rows (aligns with GMA-WEB).
 */
export function eventListImageUrl(event: {
  image?: string;
  imageThumbUrl?: string;
}): string | undefined {
  const thumb = event.imageThumbUrl?.trim();
  if (thumb) return thumb;
  const full = event.image?.trim();
  return full || undefined;
}

/** Placeholder when no event image URLs are available. */
export const EVENT_CARD_PLACEHOLDER = "https://via.placeholder.com/400";
