import { SearchResultsScreen } from "@/screens/search/search-results-screen";
import { auth, db } from "@/services/authService";
import { EventDoc, InterestKey } from "@/types/type";
import {
  collection,
  deleteDoc,
  doc,
  FirebaseFirestoreTypes,
  getDocs,
  serverTimestamp,
  setDoc,
} from "@react-native-firebase/firestore";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import { Alert } from "react-native";
import { useEvents } from "@/context/GlobalContext";
import {
  getParentCategoryFromTagName,
  logCustomEvent,
  logSelectContent,
} from "@/components/utils";
import {
  buildEventDateSearchText,
  buildEventSearchableText,
  eventMatchesSearchQuery,
  normalizeSearchText,
  parseSearchKeywords,
  sortEventsBySearchRelevance,
} from "@/utils/eventSearch";
import { filterUpcomingEvents, isEventUpcoming } from "@/utils/eventAccess";

/**
 * search-results.tsx
 * Loads approved events from GlobalContext, applies Search tab filters client-side,
 * and shows matches in SearchResultsScreen. Normal search ranks via `eventSearch.ts`;
 * Gemini AI search supplies `aiIds` and keeps that order (up to 3 events, no local ranking).
 */
export default function SearchResultsLogic() {
  const router = useRouter();
  const {
    events: allEvents,
    isLoading: isEventsLoading,
    error: eventsError,
  } = useEvents();

  const params = useLocalSearchParams<{
    query?: string;
    location?: string;
    date?: string;
    tags?: string;
    aiIds?: string;
  }>();

  const [bookmarkedIds, setBookmarkedIds] = useState<Record<string, boolean>>(
    {},
  );
  const [isBookmarksLoading, setIsBookmarksLoading] = useState(true);

  const searchQuery =
    typeof params.query === "string" ? params.query.trim() : "";

  const locationQuery =
    typeof params.location === "string" ? params.location.trim() : "";

  const selectedDate =
    typeof params.date === "string" && params.date
      ? new Date(params.date)
      : null;

  const selectedTags: InterestKey[] =
    typeof params.tags === "string" && params.tags.length > 0
      ? (params.tags.split(",") as InterestKey[])
      : [];

  /**
   * @summary Loads bookmark ids for the signed-in user so result cards show saved state.
   * @throws {never} Errors are surfaced with `Alert` and do not propagate.
   */
  useEffect(() => {
    let mounted = true;

    const fetchBookmarks = async () => {
      setIsBookmarksLoading(true);
      try {
        const uid = auth.currentUser?.uid;

        if (uid) {
          const bookmarksSnap = await getDocs(
            collection(db, "users", uid, "bookmarks"),
          );

          const bookmarkMap: Record<string, boolean> = {};

          bookmarksSnap.forEach(
            (docSnap: FirebaseFirestoreTypes.QueryDocumentSnapshot) => {
              bookmarkMap[docSnap.id] = true;
            },
          );

          if (mounted) {
            setBookmarkedIds(bookmarkMap);
          }
        }
      } catch (e: any) {
        Alert.alert("Error", e?.message ?? "Failed to load search results.");
      } finally {
        if (mounted) {
          setIsBookmarksLoading(false);
        }
      }
    };

    fetchBookmarks();

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!eventsError) return;
    if (
      eventsError.includes("permission-denied") ||
      eventsError.includes("firestore/permission-denied")
    ) {
      return;
    }
    Alert.alert("Error", eventsError);
  }, [eventsError]);

  /**
   * @summary Builds the result list: AI path uses Gemini order; normal path filters then ranks.
   * @Returns {EventDoc[]} Events to render in the results FlatList.
   */
  const filteredEvents = useMemo(() => {
    const aiIdsRaw = typeof params.aiIds === "string" ? params.aiIds.trim() : "";

    // Gemini search (Search tab sparkles): order and set come from `aiIds` only.
    if (aiIdsRaw) {
      const orderedIds = aiIdsRaw
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      const byId = new Map(allEvents.map((e) => [e.id, e]));
      return filterUpcomingEvents(
        orderedIds.map((id) => byId.get(id)).filter(Boolean) as EventDoc[],
      );
    }

    // Normal search (Apply / magnify): filter by query, location, date, tags; then relevance sort.
    const queryKeywords = parseSearchKeywords(searchQuery);

    const matched = allEvents.filter((event) => {
      if (!isEventUpcoming(event)) return false;
      const eventDate = event.dateTime.toDate();
      const dateSearchText = buildEventDateSearchText(eventDate);
      const searchableText = buildEventSearchableText(event, dateSearchText);

      const matchesQuery = eventMatchesSearchQuery(
        queryKeywords,
        searchableText,
      );

      const matchesLocation =
        !locationQuery ||
        normalizeSearchText(event.address).includes(
          normalizeSearchText(locationQuery),
        );

      const matchesDate =
        !selectedDate ||
        isSameCalendarDate(event.dateTime.toDate(), selectedDate);

      const matchesTags =
        selectedTags.length === 0 ||
        selectedTags.some((tag) => {
          const parentCategory = getParentCategoryFromTagName(tag);
          return (
            normalizeSearchText(parentCategory ?? "") ===
            normalizeSearchText(event.category)
          );
        });

      return matchesQuery && matchesLocation && matchesDate && matchesTags;
    });

    return sortEventsBySearchRelevance(matched, searchQuery);
  }, [
    allEvents,
    params.aiIds,
    searchQuery,
    locationQuery,
    selectedDate,
    selectedTags,
  ]);

  /**
   * @summary Toggles a bookmark for a result event under `users/{uid}/bookmarks/{eventId}`.
   * @param event - Event shown in the search results list.
   * @throws {never} Errors revert optimistic UI and show an alert.
   */
  const handleBookmark = async (event: EventDoc) => {
    const uid = auth.currentUser?.uid;
    const eventId = event.id;

    if (!uid) {
      return Alert.alert("Sign In", "Please log in to save events.");
    }
    if (!eventId) {
      return;
    }
    const bookmarkEventId: string = eventId;

    const isBookmarked = !!bookmarkedIds[bookmarkEventId];
    const bookmarkRef = doc(db, "users", uid, "bookmarks", bookmarkEventId);

    setBookmarkedIds((prev) => {
      const next = { ...prev };
      if (isBookmarked) {
        delete next[bookmarkEventId];
      } else {
        next[bookmarkEventId] = true;
      }
      return next;
    });

    try {
      if (isBookmarked) {
        await deleteDoc(bookmarkRef);
      } else {
        await setDoc(bookmarkRef, {
          eventId: bookmarkEventId,
          title: event.title ?? "Unknown",
          savedAt: serverTimestamp(),
        });
      }
    } catch {
      setBookmarkedIds((prev) => {
        const next = { ...prev };
        if (isBookmarked) {
          next[bookmarkEventId] = true;
        } else {
          delete next[bookmarkEventId];
        }
        return next;
      });

      Alert.alert("Error", "Could not update bookmark.");
    }
  };

  return (
    <SearchResultsScreen
      events={filteredEvents}
      loading={isEventsLoading || isBookmarksLoading}
      bookmarkedIds={bookmarkedIds}
      onBookmark={handleBookmark}
      onCardPress={(item: EventDoc) => {
        void logSelectContent(null, {
          content_type: "event",
          item_id: item.id,
        });
        router.push({
          pathname: "/event/event-details",
          params: { id: item.id },
        } as any);
      }}
      onRsvp={(item: EventDoc) => {
        void logCustomEvent(null, "event_rsvp", {
          content_type: "event",
          item_id: item.id,
          action: "rsvp_click",
        });
        router.push({
          pathname: "/event/event-details",
          params: { id: item.id },
        } as any);
      }}
      onBack={() => router.back()}
      title="Search Results"
    />
  );
}

/**
 * @summary True when two dates fall on the same calendar day (ignores time of day).
 * @param a - First date.
 * @param b - Second date.
 * @Returns {boolean} True when year, month, and day match.
 */
function isSameCalendarDate(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}
