import { CachedListImage } from "@/components/CachedListImage";
import { formatDateTime } from "@/components/utils";
import { colors } from "@/theme/ThemeProvider";
import { EventCardProps } from "@/types/type";
import {
  EVENT_CARD_PLACEHOLDER,
  eventListImageUrl,
} from "@/utils/eventDisplay";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import React, { ReactNode, useMemo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

const RSVP_BOOK = "RSVP/Book";

/**
 * @summary Displays an event's image, title, date/time, address, and action buttons for RSVP and bookmarking.
 * @param event - The event data object to render.
 * @param onPressCard - Callback when the card body is tapped.
 * @param onPressRsvp - Callback when the RSVP/Book button is tapped.
 * @param onPressBookmark - Callback when the bookmark icon is tapped.
 * @param showBookmark - When true, renders the bookmark icon button.
 * @param bookmarked - When true, renders the bookmark as filled/active.
 * @param footerContent - show content at the bottom of event card.
 * @param showRsvpButton - show RSVP button.
 */
export function EventCard({
  event,
  onPressCard,
  onPressRsvp,
  onPressBookmark,
  showBookmark = false,
  bookmarked = false,
  footerContent,
  showRsvpButton = true,
}: EventCardProps) {
  const listImageUri = useMemo(
    () => eventListImageUrl(event) ?? EVENT_CARD_PLACEHOLDER,
    [event],
  );

  const imageBlock = (
    <View style={styles.image}>
      <CachedListImage
        uri={listImageUri}
        accessibilityLabel={`${event.title ?? "Event"} cover`}
      />
      <LinearGradient
        colors={["transparent", "rgba(0,0,0,0.8)"]}
        style={styles.imageOverlay}
      />

      {showBookmark && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Bookmark"
          onPress={onPressBookmark}
          style={styles.bookmarkButton}
          hitSlop={10}
        >
          <Ionicons
            name={bookmarked ? "bookmark" : "bookmark-outline"}
            size={23}
            color={colors.secondary}
          />
        </Pressable>
      )}

      <View style={styles.bottomLeft}>
        <Text style={styles.title} numberOfLines={1}>
          {event.title ?? "Untitled event"}
        </Text>
        <Text style={styles.meta} numberOfLines={1}>
          {formatDateTime(event.dateTime)}
        </Text>
        <Text style={styles.meta} numberOfLines={1}>
          {event.address ?? ""}
        </Text>
      </View>

      {showRsvpButton && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="RSVP"
          onPress={onPressRsvp}
          style={styles.rsvpButton}
          hitSlop={10}
        >
          <Text style={styles.rsvpText}>{RSVP_BOOK}</Text>
        </Pressable>
      )}
    </View>
  );

  return (
    <View style={styles.card}>
      {onPressCard ? (
        <Pressable
          onPress={onPressCard}
          style={({ pressed }) => [{ opacity: pressed ? 0.9 : 1 }]}
        >
          {imageBlock}
        </Pressable>
      ) : (
        imageBlock
      )}
      {footerContent ? (
        <View style={styles.footer}>{footerContent}</View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 15,
    width: "100%",
    alignSelf: "center",
    overflow: "hidden",
    backgroundColor: colors.textOnPrimary,
    borderWidth: 1,
    borderColor: "#E8E8EE",
    marginBottom: 12,
    elevation: 2,
  },

  image: {
    height: 209,
    width: "100%",
    backgroundColor: colors.lightGrey,
    position: "relative",
    justifyContent: "flex-end",
    overflow: "hidden",
  },

  imageOverlay: {
    ...StyleSheet.absoluteFillObject,
  },

  bottomLeft: {
    position: "absolute",
    left: 8,
    bottom: 6,
    right: 88,
    backgroundColor: "transparent",
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 6,
    gap: 2,
  },

  title: {
    color: colors.textOnPrimary,
    fontSize: 16,
    fontWeight: "800",
  },
  meta: {
    color: colors.textOnPrimary,
    fontSize: 14,
    fontWeight: "500",
  },
  rsvpButton: {
    position: "absolute",
    right: 12,
    bottom: 12,
    backgroundColor: colors.saveBtnColor,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
  },
  rsvpText: {
    color: colors.saveBtnTextColor,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0.4,
  },
  bookmarkButton: {
    position: "absolute",
    right: 10,
    top: 10,
    width: 43,
    height: 39,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.textOnPrimary,
  },
  footer: {
    backgroundColor: "#FCFCFD",
    borderTopWidth: 1,
    borderTopColor: "#ECECF2",
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
  },
});
