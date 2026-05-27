import React, { useMemo } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  StyleSheet,
  Text,
  TextStyle,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";

import { AppHeader } from "@/components/AppHeader";
import { EmptyStatePlaceholder } from "@/components/EmptyStatePlaceholder";
import { EventCard } from "@/components/EventCard";
import { colors } from "@/theme/ThemeProvider";
import { useAuthUser, useAppLocation } from "@/context/GlobalContext";
import {calculateHaversineDistance, logCustomEvent} from "@/components/utils";
import {EVENT_CATEGORIES, EventDoc, TrackingLog} from "@/types/type.ts";
import { canBookEvent } from "@/utils/eventAccess";
import { validateClientBookingCapacity } from "@/utils/bookingCapacity";
import { auth } from "@/services/authService";

export type RecommendedEvent = EventDoc & {
  finalScore: number;
  dist: number;
  matchCount: number;
};

type HomeUIProps = {
  events: EventDoc[];
  loading: boolean;
  onRefresh: () => void;
};

const MATCH_PERCENTAGE = [0.6, 0.25, 0.15]; // Tags , Location, Time

/**
 * @summary Renders home feed sections (featured, for-you, random) from scored events.
 * @param events - Approved events list from context.
 * @param loading - Loading state for refresh and initial data.
 * @param onRefresh - Pull-to-refresh callback.
 * @throws {never} UI delegates route actions and refresh handling externally.
 * @Returns {React.JSX.Element} Home feed screen.
 */
export default function HomeUI({ events, loading, onRefresh }: HomeUIProps) {
  const { userDoc } = useAuthUser();
  const { coords: userCoords, locationError } = useAppLocation();

    /**
     * Calculates dynamic interest tag weights combining static user tags,
     * category click-logs, and text search history.
     */
    function calculateDynamicUserInterests(
        userTagsArray: string[],
        trackingLogs: TrackingLog[] = []
    ): Map<string, number> {
        const tagWeights = new Map<string, number>();

        // 1. Initialize static profile interests with a baseline weight of 1.0
        userTagsArray.forEach(tag => tagWeights.set(tag, 1.0));

        if (!trackingLogs || trackingLogs.length === 0) {
            return tagWeights;
        }

        const now = Date.now();
        const ONE_DAY_MS = 1000 * 60 * 60 * 24;

        // 2. Process tracking logs with time-decay weights
        trackingLogs.forEach((log) => {
            const logTime = log.timestamp?.toDate?.()?.getTime() || now;
            const daysAgo = (now - logTime) / ONE_DAY_MS;

            // Time decay formula: Recent actions carry full weight;
            // drops off smoothly over a 14-day window.
            const decayFactor = Math.max(0, 1 - daysAgo / 14);
            if (decayFactor <= 0) return;

            // SCENARIO A: User pressed a card (Explicit Category Tag Match)
            if (log.event === "event_card_press" && log.event_category) {
                const targetCategory = log.event_category.toLowerCase();

                // Find the group block inside your definition file
                const categoryBlock = EVENT_CATEGORIES.find(
                    (c) => c.category.toLowerCase() === targetCategory
                );

                if (categoryBlock) {
                    // Boost every granular sub-tag belonging to that active group branch
                    categoryBlock.items.forEach((item) => {
                        const currentWeight = tagWeights.get(item.name) || 0;
                        // Increment weight by 0.15 multiplied by time decay
                        tagWeights.set(item.name, currentWeight + (0.15 * decayFactor));
                    });
                }
            }

            // SCENARIO B: User searched (Implicit Keyword Matching)
            if (log.event === "search" && log.search_term) {
                const term = log.search_term.toLowerCase();

                // Scan all possible tags in EVENT_CATEGORIES to find a keyword string match
                EVENT_CATEGORIES.forEach((catGroup) => {
                    catGroup.items.forEach((item) => {
                        const tagName = item.name.toLowerCase();

                        // Check for cross-linking (e.g. "food" matches "Food & Cooking")
                        if (term.includes(tagName) || tagName.split(" & ").some(sub => term.includes(sub))) {
                            const currentWeight = tagWeights.get(item.name) || 0;
                            tagWeights.set(item.name, currentWeight + (0.25 * decayFactor));
                        }
                    });
                });
            }
        });

        return tagWeights;
    }

  const { featuredEvents, forYouEvents, randomEvents } = useMemo(() => {
    if (!events || events.length === 0) {
      return { featuredEvents: [], forYouEvents: [], randomEvents: [] };
    }

    const today = Date.now();
    const userTagsArray = userDoc?.selectedTags ?? [];

    // Fix: Ensure Set is explicitly typed to string to match event tags
    const userTagsSet = new Set<string>(userTagsArray);

    // 1. FEATURED (Advertisements)
    const featured = events
      .filter((e) => e.isAd === true)
      .sort((a, b) => {
        const timeA = a.dateTime?.toDate?.()?.getTime() || 0;
        const timeB = b.dateTime?.toDate?.()?.getTime() || 0;
        return timeA - timeB;
      })
      .slice(0, 10);

    // 2. FOR YOU (Weighted Scoring)
    const dynamicWeightsMap = calculateDynamicUserInterests(userTagsArray, userDoc?.tracking_logs ?? []);
    console.log("dynamicWeightsMap", dynamicWeightsMap);
    const scored: RecommendedEvent[] = events
        .filter((e) => !featured.find((f) => f.id === e.id))
        .map((event) => {
            // Tag Match (60%) - Evaluates dynamic weights instead of binary true/false count
            const tags = event.interestTags || [];
            let userInterestScoreSum = 0;
            let matchCount = 0;

            tags.forEach((tag) => {
                if (dynamicWeightsMap.has(tag)) {
                    userInterestScoreSum += dynamicWeightsMap.get(tag)!;
                    matchCount++;
                }
            });

            // Calculate dynamic average tag weight base
            let maxPossibleScore = 0;
            dynamicWeightsMap.forEach(weight => maxPossibleScore += weight);

            const tagScore = maxPossibleScore > 0 ? userInterestScoreSum / maxPossibleScore : 0;

            // Location Match (25%) - Max 20km
            const dist =
                userCoords && event.location
                    ? calculateHaversineDistance(
                        userCoords.latitude,
                        userCoords.longitude,
                        event.location.latitude,
                        event.location.longitude,
                    )
                    : 20;
            const locScore = dist <= 20 ? 1 - dist / 20 : 0;

            // Time Match (15%) - Urgency
            const eventTime = event.dateTime?.toDate?.()?.getTime() || 0;
            const daysUntil = (eventTime - today) / (1000 * 60 * 60 * 24);
            const timeScore = daysUntil >= 0 ? 1 / (1 + daysUntil) : 0;

            const finalScore =
                tagScore * MATCH_PERCENTAGE[0] +
                locScore * MATCH_PERCENTAGE[1] +
                timeScore * MATCH_PERCENTAGE[2];

            return { ...event, finalScore, dist, matchCount };
        })
        .sort((a, b) => (b.finalScore || 0) - (a.finalScore || 0));

    const forYou = scored.slice(0, 10);

    // 3. YOU MIGHT BE INTERESTED IN (Diversity)
    let randomCandidates = scored.filter(
      (s) => !forYou.find((f) => f.id === s.id),
    );

    if (userTagsArray.length < 25) {
      randomCandidates = randomCandidates.sort(
        (a, b) => (a.matchCount || 0) - (b.matchCount || 0),
      );
    }

    const random = randomCandidates
      .sort(() => 0.5 - Math.random())
      .slice(0, 10);

    return {
      featuredEvents: featured,
      forYouEvents: forYou,
      randomEvents: random,
    };
  }, [events, userCoords, userDoc?.selectedTags]);

  const handlePressRsvp = async (item: EventDoc) => {
      if (!canBookEvent(item, userDoc?.membershipStatus)) {
        Alert.alert(
          "Subscribers Only",
          "This event is available to subscribed members only.",
        );
        return;
      }

      const user = auth.currentUser;
      if (!user) {
        Alert.alert("Error", "You must be logged in.");
        return;
      }

      const bookingGuard = await validateClientBookingCapacity({
        uid: user.uid,
        eventId: item.id,
        requestedTickets: 1,
      });
      if (!bookingGuard.ok) {
        Alert.alert(bookingGuard.title, bookingGuard.message);
        return;
      }

      await logCustomEvent(null, 'event_rsvp', {
          content_type: "event",
          item_id: item.id,
          action: "rsvp_click",
      });

      router.push({
          pathname: "/event/booking",
          params: { eventId: item.id },
      } as any)
  }

  const handlePressCard = async (item: EventDoc) => {
      await logCustomEvent(null, 'event_card_press', {
          content_type: "event",
          item_id: item.id,
          event_category: item.category,
          event_type: item.type,
      });

      router.push({
          pathname: "/event/event-details",
          params: { id: item.id },
      } as any)
  }

  /**
   * @summary Renders a horizontal event section with title and cards.
   * @param title - Section heading text.
   * @param data - Events to display in the horizontal list.
   * @throws {never} Pure render helper does not throw.
   * @Returns {React.JSX.Element} Horizontal section block.
   */
  const renderHorizontalSection = (title: string, data: EventDoc[]) => (
    <View style={styles.horizontalSection}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <FlatList
        horizontal
        data={data}
        showsHorizontalScrollIndicator={false}
        keyExtractor={(item) => `horiz-${item.id}`}
        contentContainerStyle={styles.horizontalListContent}
        renderItem={({ item }) => (
          <View style={styles.featuredCardWrapper}>
            <EventCard
              key={`random-${item.id}`}
              event={item}
              onPressRsvp={() => handlePressRsvp(item)}
              onPressCard={() => handlePressCard(item)}
            />
          </View>
        )}
      />
    </View>
  );

  if (loading && events.length === 0) {
    return (
      <SafeAreaView style={styles.safe}>
        <AppHeader title="GMA Connect" showQrScanner />
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} size="large" />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <AppHeader title="GMA Connect" showBack={false} showQrScanner />

      <FlatList
        data={forYouEvents}
        keyExtractor={(item) => `${item.id}_index`}
        contentContainerStyle={styles.listContent}
        refreshing={loading}
        onRefresh={onRefresh}
        ListHeaderComponent={
          <>
            {locationError && (
              <Text style={styles.locationError}>{locationError}</Text>
            )}

            {/* Only show Featured section if data exists */}
            {featuredEvents.length > 0 &&
              renderHorizontalSection("🔥 Featured", featuredEvents)}

            {/* Only show "For You" title if there are events to display under it */}
            {forYouEvents.length > 0 && (
              <Text style={styles.sectionTitle}>✨ For You</Text>
            )}
          </>
        }
        renderItem={({ item }) => (
          <View style={styles.verticalCardWrapper}>
            <EventCard
              key={`random-${item.id}`}
              event={item}
              onPressRsvp={() => handlePressRsvp(item)}
              onPressCard={() => handlePressCard(item)}
            />
          </View>
        )}
        ListFooterComponent={
          randomEvents.length > 0 ? (
            <View style={styles.footerSection}>
              <Text style={styles.sectionTitle}>
                🎲 You might be interested in...
              </Text>
              {randomEvents.map((item, index) => (
                <View
                  key={`random-wrapper-${item.id ?? index}`}
                  style={styles.verticalCardWrapper}
                >
                  <EventCard
                    key={`random-${item.id}`}
                    event={item}
                    onPressRsvp={() => handlePressRsvp(item)}
                    onPressCard={() => handlePressCard(item)}
                  />
                </View>
              ))}
              <View style={{ height: 40 }} />
            </View>
          ) : null
        }
        ListEmptyComponent={
          <EmptyStatePlaceholder
            icon="calendar-outline"
            title="No events found for your interests."
          />
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.textOnPrimary, marginBottom: -50 },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 50,
  },
  sectionTitle: {
    paddingHorizontal: 5,
    paddingBottom: 10,
    fontSize: 20,
    fontWeight: "bold",
    color: colors.primary,
  } as TextStyle,
  locationError: {
    fontSize: 12,
    color: "red",
    textAlign: "center",
    marginVertical: 5,
  } as TextStyle,
  listContent: { paddingBottom: 12 },
  verticalCardWrapper: { paddingHorizontal: 18 }, // "For You" & "You might be interested in" sections
  horizontalSection: { marginVertical: 10 }, // "Featured" section
  horizontalListContent: { paddingLeft: 5, paddingRight: 10 },
  featuredCardWrapper: { width: 320, marginRight: -10 }, 
  footerSection: { marginTop: 20 },
});
