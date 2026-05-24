import type { EventDoc } from "@/types/type";

/**
 * @summary Client-side event search helpers for the Search tab results screen.
 * Used by normal Apply/magnify search only — Gemini AI search passes `aiIds` and skips ranking here.
 */

/**
 * @summary Lowercases and trims text for consistent search comparisons.
 * @param value - Raw field value from an event document.
 * @Returns {string} Normalized string safe for `.includes()` checks.
 */
export function normalizeSearchText(value: string | undefined): string {
  return (value ?? "").trim().toLowerCase();
}

/**
 * @summary Splits a search string into lowercase keywords (whitespace-separated).
 * @param searchQuery - User query from the search form.
 * @Returns {string[]} Non-empty keywords, e.g. `"rights workshop"` → `["rights","workshop"]`.
 */
export function parseSearchKeywords(searchQuery: string): string[] {
  return normalizeSearchText(searchQuery)
    .split(/\s+/)
    .map((word) => word.trim())
    .filter(Boolean);
}

/**
 * @summary Builds extra date strings so month/year queries can match events.
 * @param eventDate - Event start date from `event.dateTime`.
 * @Returns {string} Space-joined lowercase date phrases (e.g. "march 2026").
 */
export function buildEventDateSearchText(eventDate: Date): string {
  return [
    eventDate.toLocaleDateString("en-AU", { month: "long" }),
    eventDate.toLocaleDateString("en-AU", { month: "short" }),
    eventDate.toLocaleDateString("en-AU", { year: "numeric" }),
    eventDate.toLocaleDateString("en-AU", { month: "long", year: "numeric" }),
    eventDate.toLocaleDateString("en-AU", { month: "short", year: "numeric" }),
    eventDate.toLocaleDateString("en-AU", {
      day: "numeric",
      month: "long",
      year: "numeric",
    }),
  ]
    .join(" ")
    .toLowerCase();
}

/**
 * @summary Concatenates searchable event fields for keyword matching.
 * @param event - Approved event document from `useEvents()`.
 * @param dateSearchText - Preformatted date strings from `buildEventDateSearchText`.
 * @Returns {string} Single lowercase blob used for broad keyword inclusion tests.
 */
export function buildEventSearchableText(
  event: EventDoc,
  dateSearchText: string,
): string {
  return [
    event.title ?? "",
    event.description ?? "",
    event.address ?? "",
    event.category ?? "",
    event.type ?? "",
    dateSearchText,
  ]
    .join(" ")
    .toLowerCase();
}

/**
 * @summary True when a keyword appears as its own token in the title (not only as a substring).
 * @param title - Event title already lowercased.
 * @param keyword - Single search keyword.
 * @Returns {boolean} True when `keyword` is a whole word in `title` (e.g. "right" vs "rights").
 */
function titleHasExactWord(title: string, keyword: string): boolean {
  return title
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .includes(keyword);
}

/**
 * @summary Scores how well an event matches a text query (higher = nearer the top of the list).
 * Title and exact-word matches dominate; description/address matches rank lower.
 * @param event - Event being ranked.
 * @param searchQuery - Full user query string from route params.
 * @param searchableText - Combined lowercase fields from `buildEventSearchableText`.
 * @Returns {number} Relevance score; `0` when the query is empty.
 */
export function scoreEventSearchMatch(
  event: EventDoc,
  searchQuery: string,
  searchableText: string,
): number {
  const query = normalizeSearchText(searchQuery);
  const keywords = parseSearchKeywords(searchQuery);
  if (keywords.length === 0) {
    return 0;
  }

  const title = normalizeSearchText(event.title);
  const description = normalizeSearchText(event.description);
  const address = normalizeSearchText(event.address);

  let score = 0;

  // Strongest: entire query matches the title exactly or as a phrase.
  if (title === query) {
    score += 10_000;
  }
  if (query.length > 0 && title.includes(query)) {
    score += 5_000;
  }

  // All keywords appear in the title (substring or whole word).
  const allKeywordsInTitle = keywords.every((kw) => title.includes(kw));
  if (allKeywordsInTitle) {
    score += 2_000;
  }

  const allExactWordsInTitle = keywords.every((kw) => titleHasExactWord(title, kw));
  if (allExactWordsInTitle) {
    score += 1_500;
  }

  // Per-keyword contribution: title (exact word) > title > description > address > other fields.
  for (const keyword of keywords) {
    if (titleHasExactWord(title, keyword)) {
      score += 500;
    } else if (title.includes(keyword)) {
      score += 200;
    } else if (description.includes(keyword)) {
      score += 40;
    } else if (address.includes(keyword)) {
      score += 25;
    } else if (searchableText.includes(keyword)) {
      score += 10;
    }
  }

  const allKeywordsAnywhere = keywords.every((kw) => searchableText.includes(kw));
  if (allKeywordsAnywhere) {
    score += 100;
  }

  return score;
}

/**
 * @summary True when the event should be included for the text part of a search (OR across keywords).
 * @param keywords - Parsed query keywords; empty array matches all events.
 * @param searchableText - Combined searchable fields for the event.
 * @Returns {boolean} True if any keyword appears in `searchableText`.
 */
export function eventMatchesSearchQuery(
  keywords: string[],
  searchableText: string,
): boolean {
  if (keywords.length === 0) {
    return true;
  }
  return keywords.some((keyword) => searchableText.includes(keyword));
}

/**
 * @summary Sorts events by search relevance, then by soonest `dateTime` as a tie-breaker.
 * @param events - Events that already passed location/date/tag filters.
 * @param searchQuery - User query used for scoring; when empty, sorts by date only.
 * @Returns {EventDoc[]} New array ordered for display (does not mutate input).
 */
export function sortEventsBySearchRelevance(
  events: EventDoc[],
  searchQuery: string,
): EventDoc[] {
  const query = searchQuery.trim();
  if (!query) {
    return [...events].sort(
      (a, b) => a.dateTime.toDate().getTime() - b.dateTime.toDate().getTime(),
    );
  }

  const scored = events.map((event) => {
    const eventDate = event.dateTime.toDate();
    const dateSearchText = buildEventDateSearchText(eventDate);
    const searchableText = buildEventSearchableText(event, dateSearchText);
    return {
      event,
      score: scoreEventSearchMatch(event, query, searchableText),
      startMs: eventDate.getTime(),
    };
  });

  scored.sort((a, b) => {
    if (b.score !== a.score) {
      return b.score - a.score;
    }
    return a.startMs - b.startMs;
  });

  return scored.map((row) => row.event);
}
