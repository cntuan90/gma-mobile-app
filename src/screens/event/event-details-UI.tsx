import { AppHeader } from "@/components/AppHeader";
import { formatDateTime } from "@/components/utils";
import { colors } from "@/theme/ThemeProvider";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import QRCode from "react-native-qrcode-svg";

interface Props {
  event: any;
  loading: boolean;
  isBookmarked: boolean;
  onBookmark: () => void;
  onBack: () => void;
  onBook: () => void;
  isBooked: boolean;
  ticketQrValue?: string | null;
}

/**
 * @summary Renders event details UI with bookmark and booking actions.
 * @param event - Event payload to display.
 * @param loading - Loading state for event fetch.
 * @param isBookmarked - Bookmark state for current event.
 * @param onBookmark - Bookmark toggle callback.
 * @param onBack - Back navigation callback.
 * @param onBook - Booking action callback.
 * @param isBooked - check navigation coming from event feed or my booking
 * @throws {never} UI delegates side effects to callbacks.
 * @Returns {React.JSX.Element} Event detail screen.
 */
export default function EventDetailUI({
  event,
  loading,
  isBookmarked,
  onBookmark,
  onBack,
  onBook,
  isBooked,
  ticketQrValue,
}: Props) {
  // If the loading var is true, show the spinner instruction instead of the screen.
  if (loading || !event) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  // Converts the event type to a user-friendly text for display.
  /**
   * @summary Maps event type to a user-facing access label.
   * @throws {never} Pure label helper does not throw.
   * @Returns {string} Access text shown in UI.
   */
  const getAccessText = () => {
    if (event.type === "free") {
      return "Free Event";
    }

    return "Subscribers Only";
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <AppHeader title="Event Details" showBack onPressBack={onBack} />

      <ScrollView contentContainerStyle={{ paddingBottom: 100 }}>
        <Image
          source={{ uri: event.image || "https://via.placeholder.com/400" }}
          style={styles.image}
        />

        <View style={styles.content}>
          <View style={styles.titleRow}>
            <Text style={styles.title}>{event.title}</Text>
            <TouchableOpacity onPress={onBookmark}>
              <Ionicons
                name={isBookmarked ? "bookmark" : "bookmark-outline"}
                size={28}
                color={colors.secondary}
              />
            </TouchableOpacity>
          </View>

          <Text style={styles.dateText}>
            <Ionicons name="calendar" size={16} />{" "}
            {event.dateTime ? formatDateTime(event.dateTime) : "Date TBD"}
          </Text>

          <Text style={styles.description}>
            {event.description || "No description provided."}
          </Text>

          {!isBooked && (
              <View style={styles.accessRow}>
                <Ionicons
                    name="pricetag-outline"
                    size={20}
                    color={colors.saveBtnTextColor}
                />
                <Text style={styles.accessText}>{getAccessText()}</Text>
              </View>
          )}

          {isBooked && (
            <View style={styles.qrSection}>
              <Text style={styles.qrTitle}>Your entry ticket</Text>
              <Text style={styles.qrSubtitle}>
                Show this QR code at the event for check-in.
              </Text>
              {ticketQrValue ? (
                <View style={styles.qrCard}>
                  <QRCode value={ticketQrValue} size={200} />
                </View>
              ) : (
                <Text style={styles.qrUnavailable}>
                  Ticket QR is not available for this booking.
                </Text>
              )}
            </View>
          )}
        </View>
      </ScrollView>

      {!isBooked &&
          <View style={styles.bottomBar}>
            <TouchableOpacity style={styles.bookButton} onPress={onBook}>
              <Text style={styles.bookButtonText}>RSVP / Book Now</Text>
            </TouchableOpacity>
          </View>
      }
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.textOnPrimary },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  image: { width: "100%", height: 250 },

  content: {
    paddingHorizontal: 28,
    paddingTop: 20,
  },

  titleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 15,
  },

  title: {
    fontSize: 24,
    fontWeight: "bold",
    flex: 1,
    color: colors.saveBtnTextColor,
  },

  dateText: {
    fontSize: 16,
    color: colors.saveBtnTextColor,
    marginBottom: 20,
  },

  description: {
    fontSize: 16,
    lineHeight: 24,
    marginTop: 10,
    marginBottom: 20,
    color: colors.saveBtnTextColor,
  },

  accessRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 20,
  },

  accessText: {
    marginLeft: 8,
    fontSize: 16,
    color: colors.saveBtnTextColor,
  },

  bottomBar: {
    position: "absolute",
    alignSelf: "center",
    bottom: 24,
    padding: 24,
    backgroundColor: colors.textOnPrimary,
    borderTopWidth: 1,
    borderColor: colors.textOnPrimary,
  },

  bookButton: {
    backgroundColor: colors.secondary,
    width: 265,
    padding: 16,
    borderRadius: 12,
    alignItems: "center",
  },

  bookButtonText: {
    color: colors.textOnPrimary,
    fontSize: 18,
    fontWeight: "bold",
  },

  qrSection: {
    alignItems: "center",
    paddingBottom: 24,
  },
  qrTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: colors.saveBtnTextColor,
    marginBottom: 6,
  },
  qrSubtitle: {
    fontSize: 14,
    color: colors.darkGrey,
    textAlign: "center",
    marginBottom: 16,
    paddingHorizontal: 8,
  },
  qrCard: {
    padding: 16,
    borderRadius: 16,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: colors.lightGrey,
  },
  qrUnavailable: {
    fontSize: 14,
    color: colors.darkGrey,
    textAlign: "center",
  },
});
