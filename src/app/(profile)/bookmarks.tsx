import { useBookmarks } from "@/context/GlobalContext";
import { useUser } from "@/hooks/useUser";
import { fetchBookmarkedContentForCurrentUser } from "@/services/bookmarkContent";
import { canBookEvent } from "@/utils/eventAccess";
import { BookmarksUI } from "@/screens/profile/bookmarks-UI";
import { EventDoc, LearningDoc } from "@/types/type";
import { useRouter } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Alert } from "react-native";

/**
 * @summary Displays bookmarked events and learning loaded by id (not full catalogue scans).
 */
export default function BookmarksRoute() {
  const router = useRouter();
  const { userDoc } = useUser();
  const { bookmarkedIds, toggleBookmark } = useBookmarks();

  const [bookmarkedEvents, setBookmarkedEvents] = useState<EventDoc[]>([]);
  const [bookmarkedLearning, setBookmarkedLearning] = useState<LearningDoc[]>(
    [],
  );
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const hasLoadedOnce = useRef(false);

  const loadBookmarks = useCallback(async (fromPullRefresh: boolean) => {
    if (fromPullRefresh) {
      setRefreshing(true);
    } else if (!hasLoadedOnce.current) {
      setLoading(true);
    }

    try {
      const { events, learning } = await fetchBookmarkedContentForCurrentUser();
      setBookmarkedEvents(events);
      setBookmarkedLearning(learning);
    } catch {
      Alert.alert("Error", "Failed to load your bookmarks.");
    } finally {
      setLoading(false);
      setRefreshing(false);
      hasLoadedOnce.current = true;
    }
  }, []);

  useEffect(() => {
    void loadBookmarks(false);
  }, [loadBookmarks, bookmarkedIds]);

  return (
    <BookmarksUI
      events={bookmarkedEvents}
      learningContents={bookmarkedLearning}
      loading={loading}
      refreshing={refreshing}
      onRefresh={() => void loadBookmarks(true)}
      onBack={() => router.back()}
      onPressCard={(item) =>
        router.push({
          pathname: "/event/event-details",
          params: { id: item.id },
        } as any)
      }
      onRemoveBookmark={toggleBookmark}
      onRsvp={(item) => {
        if (!canBookEvent(item, userDoc?.membershipStatus)) {
          Alert.alert(
            "Subscribers Only",
            "This event is available to subscribed members only.",
          );
          return;
        }
        router.push({
          pathname: "/event/booking",
          params: { eventId: item.id },
        } as any);
      }}
      onPressLearning={() => router.push("/(tabs)/learning" as any)}
      onRemoveCourseBookmark={toggleBookmark}
    />
  );
}
