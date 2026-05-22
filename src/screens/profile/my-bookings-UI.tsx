import { AppHeader } from "@/components/AppHeader";
import { EventCard } from "@/components/EventCard";
import { colors } from "@/theme/ThemeProvider";
import { Booking } from "@/types/type";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

/**
 * @summary Single line for booked-event footer from stored dietary fields.
 */
function dietaryDisplayText(item: Booking): string | undefined {
  if (item.dietaryRequirements?.trim()) return item.dietaryRequirements.trim();
  const tags = item.dietaryTags ?? [];
  const other = item.dietaryOtherNote?.trim();
  const parts = [...tags];
  if (other) parts.push(`Other: ${other}`);
  return parts.length ? parts.join(", ") : undefined;
}

interface BookedEventsUIProps {
  events: Booking[];
  loading: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  cancellingBookingId?: string | null;
  onBack: () => void;
  onPressCard: (event: Booking) => void;
  onCancelBooking?: (booking: Booking) => void | Promise<void>;
}

/**
 * @summary Renders the user's booked events list with ticket/payment metadata.
 * @param events - Booking records to display.
 * @param loading - Initial loading state (full-screen spinner).
 * @param refreshing - Pull-to-refresh in progress.
 * @param onRefresh - Pull-to-refresh callback.
 * @param cancellingBookingId - When set, shows a spinner on that row's cancel action.
 * @param onBack - Back navigation callback.
 * @param onPressCard - Event-card press callback.
 * @param onCancelBooking - When set, shows cancel booking control and invokes after confirmation.
 * @throws {never} UI delegates side effects to callback props.
 * @Returns {React.JSX.Element} Booked-events screen UI.
 */
export const BookedEventsUI = ({
  events,
  loading,
  refreshing = false,
  onRefresh,
  cancellingBookingId,
  onBack,
  onPressCard,
  onCancelBooking,
}: BookedEventsUIProps) => {
  const confirmCancel = (item: Booking) => {
    if (!onCancelBooking) return;
    Alert.alert(
      "Cancel booking",
      "Cancel this booking? It will be removed from your list.",
      [
        { text: "Keep booking", style: "cancel" },
        {
          text: "Cancel booking",
          style: "destructive",
          onPress: () => {
            void onCancelBooking(item);
          },
        },
      ],
    );
  };
  /**
   * @summary Renders a booking row with event card and booking metadata.
   * @param item - Booking record for one rendered row.
   * @throws {never} Pure render helper does not throw.
   * @Returns {React.JSX.Element} Booking row element.
   */
  const renderItem = ({ item }: { item: Booking }) => {
    const dietaryLine = dietaryDisplayText(item);
    const isCancelling = cancellingBookingId === item.id;
    return (
    <View>
      <EventCard
        key={item.id}
        event={{
          id: item.eventId,
          title: item.event.title,
          image: item.event.image,
          dateTime: item.event.dateTime,
          address: item.event.address,
          category: "all",
          description: "",
          location: {} as any,
          type: "free",
          totalTickets: 0,
          memberPrice: 0,
          nonMemberPrice: 0,
        }}
        onPressCard={() => onPressCard(item)}
        showRsvpButton={false}
        footerContent={
          <View style={styles.splitFooterContainer}>
            {/* Left Column: Data Rows */}
            <View style={styles.leftDataColumn}>
              <View style={styles.ticketInfoRow}>
                <Text style={styles.infoLabel}>Tickets booked</Text>
                <Text style={styles.infoValue}>{item.ticketCount}</Text>
              </View>
              <View style={styles.ticketInfoRow}>
                <Text style={styles.infoLabel}>Total paid</Text>
                <Text style={styles.infoValue}>${item.totalPaid}</Text>
              </View>
              <View style={styles.ticketInfoRow}>
                <Text style={styles.infoLabel}>Status</Text>
                <Text style={styles.infoValue}>{item.status}</Text>
              </View>
              <View style={styles.ticketInfoRow}>
                <Text style={styles.infoLabel}>Booked on</Text>
                <Text style={styles.infoValue}>
                  {item.createdAt?.toDate?.()?.toLocaleDateString?.() || "N/A"}
                </Text>
              </View>
            </View>

            {/* Right Column: Cancel Action */}
            {onCancelBooking ? (
                <View style={styles.rightActionColumn}>
                  <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Cancel booking"
                      onPress={() => confirmCancel(item)}
                      disabled={isCancelling}
                      style={({ pressed }) => [
                        styles.cancelBtnSide,
                        pressed && styles.cancelBtnPressed,
                        isCancelling && styles.cancelBtnDisabled,
                      ]}
                  >
                    {isCancelling ? (
                        <ActivityIndicator size="small" color={colors.textOnSecondary} />
                    ) : (
                        <Text style={styles.cancelBtnTextSide}>Cancel</Text>
                    )}
                  </Pressable>
                </View>
            ) : null}
          </View>
        }
      />

    </View>
  );
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <AppHeader title="Booked Events" showBack={true} />

      {loading && !refreshing ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={events}
          renderItem={renderItem}
          keyExtractor={(item) => item.id}
          contentContainerStyle={[
            styles.listPadding,
            events.length === 0 && styles.listPaddingEmpty,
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
            <View style={styles.emptyWrap}>
              <Ionicons
                name="book-outline"
                size={60}
                color={colors.textOnPrimary}
              />
              <Text style={styles.emptyText}>No booked events yet!</Text>
            </View>
          }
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
  ticketInfoContent: {
    gap: 2,
  },
  ticketInfoRow: {
    flexDirection: "row",
    justifyContent: "flex-start",
    alignItems: "center",
    paddingVertical: 3,
  },
  infoLabel: {
    fontSize: 13,
    color: "#555",
    minWidth: 100,
  },
  infoValue: {
    fontSize: 13,
    color: colors.saveBtnTextColor,
    fontWeight: "700",
    textTransform: "capitalize",
    marginLeft: 8,
  },
  infoValuePlain: {
    textTransform: "none",
    flex: 1,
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
  rsvpBtn: {
    backgroundColor: colors.saveBtnColor,
    padding: 10,
    borderRadius: 8,
  },
  rsvpText: { fontWeight: "bold", fontSize: 12 },
  emptyText: { marginTop: 10, color: colors.darkGrey, fontSize: 16 },
  cancelBtn: {
    marginTop: 10,
    marginBottom: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 40,
  },
  cancelBtnPressed: { opacity: 0.85 },
  cancelBtnDisabled: { opacity: 0.6 },
  cancelBtnText: {
    color: colors.primary,
    fontWeight: "600",
    fontSize: 14,
  },
  splitFooterContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
  },
  leftDataColumn: {
    flex: 1, // Takes up all available space on the left side
    paddingRight: 12,
  },
  rightActionColumn: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  cancelBtnSide: {
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 12,
    backgroundColor: '#FF3B30', // Adjust to match your theme's error color scheme
  },
  cancelBtnTextSide: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  }
});
