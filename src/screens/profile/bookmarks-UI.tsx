import { AppHeader } from "@/components/AppHeader";
import { EventCard } from "@/components/EventCard";
import LearningCard from "@/components/LearningCard";
import { colors } from "@/theme/ThemeProvider";
import { EventDoc, LearningDoc } from "@/types/type";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import {
  ActivityIndicator,
  RefreshControl,
  SectionList,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

interface BookmarkedEventsUIProps {
  events: EventDoc[];
  learningContents: LearningDoc[];
  loading: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  onBack: () => void;
  onPressCard: (event: EventDoc) => void;
  onRemoveBookmark: (item: EventDoc | LearningDoc) => Promise<void>;
  onRsvp: (event: EventDoc) => void;
  onPressLearning: () => void;
  onRemoveCourseBookmark: (item: EventDoc | LearningDoc) => Promise<void>;
}

/**
 * @summary Renders bookmarked events and learning content grouped by section.
 * @param events - Bookmarked event records.
 * @param learningContents - Bookmarked learning records.
 * @param loading - Initial loading state (full-screen spinner).
 * @param refreshing - Pull-to-refresh in progress.
 * @param onRefresh - Pull-to-refresh callback.
 * @param onBack - Back navigation callback.
 * @param onPressCard - Event-card press callback.
 * @param onRemoveBookmark - Event bookmark removal callback.
 * @param onRsvp - RSVP callback for event cards.
 * @param onPressLearning - Learning-card press callback.
 * @param onRemoveCourseBookmark - Learning bookmark removal callback.
 * @throws {never} UI delegates all side effects to callbacks.
 * @Returns {React.JSX.Element} Bookmark section list screen.
 */
export const BookmarksUI = ({
  events,
  learningContents,
  loading,
  refreshing = false,
  onRefresh,
  onBack,
  onPressCard,
  onRemoveBookmark,
  onRsvp,
  onPressLearning,
  onRemoveCourseBookmark,
}: BookmarkedEventsUIProps) => {
  // Stores grouped section data for events and learning bookmarks.
  const sections: {
    title: string;
    data: (EventDoc | LearningDoc)[];
    type: string;
  }[] = [
    { title: "Saved Events", data: events, type: "event" },
    { title: "Saved Learnings", data: learningContents, type: "learning" },
  ].filter((s) => s.data.length > 0);

  const isEmpty = events.length === 0 && learningContents.length === 0;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <AppHeader title="Bookmarks" showBack={true} />

      {loading && !refreshing ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(item) => item.id}
          contentContainerStyle={[
            styles.listPadding,
            isEmpty && styles.listPaddingEmpty,
          ]}
          refreshControl={
            onRefresh ? (
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                tintColor={colors.primary}
                colors={[colors.primary]}
              />
            ) : undefined
          }
          ListEmptyComponent={
            isEmpty ? (
              <View style={styles.emptyWrap}>
                <Ionicons
                  name="bookmark-outline"
                  size={60}
                  color={colors.darkGrey}
                />
                <Text style={styles.emptyText}>No bookmarks yet!</Text>
              </View>
            ) : null
          }
          renderSectionHeader={({ section: { title } }) => (
            <Text style={styles.sectionTitle}>{title}</Text>
          )}
          renderItem={({ item, section }) => {
            if (section.type === "event") {
              const event = item as EventDoc;
              return (
                <EventCard
                  event={event}
                  showBookmark
                  bookmarked={true}
                  onPressCard={() => onPressCard(event)}
                  onPressBookmark={() => onRemoveBookmark(event)}
                  onPressRsvp={() => onRsvp(event)}
                />
              );
            }
            const content = item as LearningDoc;
            return (
              <LearningCard
                item={{ ...content, isBookmarked: true }}
                onPressCard={() => onPressLearning()}
                onBookmarkPress={() => onRemoveCourseBookmark(content)}
              />
            );
          }}
        />
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.textOnPrimary },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 100,
  },
  listPadding: { padding: 16 },
  listPaddingEmpty: {
    flexGrow: 1,
  },
  emptyWrap: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 100,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 12,
    color: colors.primary,
  },
  emptyText: { marginTop: 10, color: colors.darkGrey, fontSize: 16 },
});
