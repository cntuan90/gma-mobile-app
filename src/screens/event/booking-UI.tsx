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
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

/** Preset labels shown as checkboxes (excluding Other). */
export const DIETARY_PRESET_LABELS = [
  "Vegan",
  "Vegetarian",
  "Gluten-free",
  "Dairy-free",
  "Nut allergy",
  "Halal",
  "Kosher",
] as const;

export interface BookingUIProps {
  event: any;
  loading: boolean;
  processing: boolean;
  tickets: number;
  totalPrice: number;
  ticketsLeftText?: string;
  canIncreaseTickets?: boolean;
  canDecreaseTickets?: boolean;
  maxTicketsPerUser?: number;
  remainingPersonalTickets?: number;
  soldOut?: boolean;
  onBack: () => void;
  onIncreaseTickets: () => void;
  onDecreaseTickets: () => void;
  onConfirm: () => void;
  dietaryTags: string[];
  onToggleDietaryTag: (label: string) => void;
  dietaryOtherSelected: boolean;
  onToggleDietaryOther: () => void;
  dietaryOtherNote: string;
  onChangeDietaryOtherNote: (value: string) => void;
  multiTicket?: boolean;
}

/**
 * @summary Renders booking checkout UI with ticket controls and total pricing.
 * @param event - Event payload shown in booking summary.
 * @param loading - Loading state for event hydration.
 * @param processing - Submission state while booking is being saved.
 * @param tickets - Current ticket count.
 * @param totalPrice - Computed total price value.
 * @param onBack - Back navigation callback.
 * @param onIncreaseTickets - Increment ticket callback.
 * @param onDecreaseTickets - Decrement ticket callback.
 * @param onConfirm - Confirm booking callback.
 * @param dietaryTags - Selected preset dietary labels.
 * @param onToggleDietaryTag - Toggles a preset dietary checkbox.
 * @param dietaryOtherSelected - Whether "Other" is selected.
 * @param onToggleDietaryOther - Toggles the Other checkbox.
 * @param dietaryOtherNote - Free-text when Other is selected.
 * @param onChangeDietaryOtherNote - Updates Other text.
 * @throws {never} UI delegates actions to callbacks.
 * @Returns {React.JSX.Element} Booking checkout screen.
 */
export const BookingScreenUI: React.FC<BookingUIProps> = ({
  event,
  loading,
  processing,
  tickets,
  totalPrice,
  ticketsLeftText,
  canIncreaseTickets = true,
  canDecreaseTickets = true,
  maxTicketsPerUser = 0,
  remainingPersonalTickets,
  soldOut = false,
  onBack,
  onIncreaseTickets,
  onDecreaseTickets,
  onConfirm,
  dietaryTags,
  onToggleDietaryTag,
  dietaryOtherSelected,
  onToggleDietaryOther,
  dietaryOtherNote,
  onChangeDietaryOtherNote,
  multiTicket, 
}) => {
  if (loading || !event) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  const memberPrice = event.ticketPrices?.member ?? 0;
  const nonMemberPrice = event.ticketPrices?.nonMember ?? 0;
  const isFreeEvent = memberPrice === 0 && nonMemberPrice === 0;

  /**
   * @summary Builds the display text for event pricing tiers.
   * @throws {never} Pure formatter does not throw.
   * @Returns {string} Human-readable price label.
   */
  const getPriceLabel = () => {
    if (isFreeEvent) {
      return "Free Event";
    }

    return `Member: $${memberPrice} • Non-member: $${nonMemberPrice}`;
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <AppHeader title="Checkout" showBack onPressBack={onBack} />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator
      >
        {/* Event Summary Card */}
        <View style={styles.summaryCard}>
          <Image
            source={{ uri: event.image || "https://via.placeholder.com/150" }}
            style={styles.image}
          />
          <View style={styles.summaryText}>
            <Text style={styles.title} numberOfLines={2}>
              {event.title}
            </Text>
            <Text style={styles.subText}>
              {event.dateTime ? formatDateTime(event.dateTime) : "Date TBD"}
            </Text>
            <Text style={styles.subText}>
              {event.address || "Location TBD"}
            </Text>
            <Text style={styles.priceText}>{getPriceLabel()}</Text>
          </View>
        </View>

        {/* Ticket Counter */}
        <View style={styles.counterSection}>
          <Text style={styles.sectionTitle}>Number of Tickets</Text>
          {!!ticketsLeftText && <Text style={styles.ticketsLeftText}>{ticketsLeftText}</Text>}
          {maxTicketsPerUser > 0 && typeof remainingPersonalTickets === "number" ? (
            <Text style={styles.limitHint}>
              {remainingPersonalTickets > 0
                ? `Your limit: ${remainingPersonalTickets} more ticket(s)`
                : `You reached your ${maxTicketsPerUser} ticket limit`}
            </Text>
          ) : null}
          <View style={styles.counterRow}>
            <TouchableOpacity
              style={[styles.circleBtn, !canDecreaseTickets && styles.circleBtnDisabled]}
              onPress={onDecreaseTickets}
              disabled={!canDecreaseTickets}
            >
              <Ionicons name="remove" size={24} color={colors.primary} />
            </TouchableOpacity>

            <Text style={styles.ticketCount}>{tickets}</Text>

            <TouchableOpacity
              style={[styles.circleBtn, !canIncreaseTickets && styles.circleBtnDisabled]}
              onPress={onIncreaseTickets}
              disabled={!canIncreaseTickets}
            >
              <Ionicons name="add" size={24} color={colors.primary} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Dietary requirements — ScrollView keeps rows below the fold reachable */}
        <View style={styles.dietarySection}>
          <Text style={styles.sectionTitle}>Dietary requirements (optional)</Text>
          {DIETARY_PRESET_LABELS.map((label) => {
            const checked = dietaryTags.includes(label);
            return (
              <TouchableOpacity
                key={label}
                style={styles.checkboxRow}
                onPress={() => onToggleDietaryTag(label)}
                activeOpacity={0.7}
              >
                <Ionicons
                  name={checked ? "checkbox" : "square-outline"}
                  size={24}
                  color={colors.primary}
                />
                <Text style={styles.checkboxLabel}>{label}</Text>
              </TouchableOpacity>
            );
          })}
          <TouchableOpacity
            style={styles.checkboxRow}
            onPress={onToggleDietaryOther}
            activeOpacity={0.7}
          >
            <Ionicons
              name={dietaryOtherSelected ? "checkbox" : "square-outline"}
              size={24}
              color={colors.primary}
            />
            <Text style={styles.checkboxLabel}>Other</Text>
          </TouchableOpacity>
          {dietaryOtherSelected ? (
            <TextInput
              style={styles.dietaryInput}
              placeholder="Describe your dietary needs"
              placeholderTextColor={colors.darkGrey}
              multiline
              numberOfLines={3}
              maxLength={300}
              value={dietaryOtherNote}
              onChangeText={onChangeDietaryOtherNote}
              textAlignVertical="top"
            />
          ) : null}
        </View>

        {/* Total Price */}
        <View style={styles.totalSection}>
          <Text style={styles.totalLabel}>Total Price</Text>
          <Text style={styles.totalAmount}>
            {isFreeEvent ? "Free" : `$${totalPrice.toFixed(2)}`}
          </Text>
        </View>
      </ScrollView>

      {/* Confirm Button */}
      <View style={styles.bottomBar}>
        <TouchableOpacity
          style={[styles.confirmBtn, (processing || soldOut) && { opacity: 0.7 }]}
          onPress={onConfirm}
          disabled={processing || soldOut}
        >
          {processing ? (
            <ActivityIndicator color="#000" />
          ) : (
            <Text style={styles.confirmBtnText}>
              {soldOut ? "Sold Out" : multiTicket ? "Next: Attendee Details" : "Confirm Booking"}
            </Text>
          )}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.textOnPrimary,
  },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 28,
  },
  summaryCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.textOnPrimary,
    borderRadius: 15,
    padding: 15,
    marginBottom: 10,
    elevation: 1,
  },
  image: {
    width: 100,
    height: 120,
    borderRadius: 10,
    marginRight: 15,
  },
  summaryText: {
    flex: 1,
    justifyContent: "center",
  },
  title: {
    fontSize: 20,
    fontWeight: "bold",
    color: colors.saveBtnTextColor,
    marginBottom: 5,
  },
  subText: {
    color: colors.saveBtnTextColor,
    marginBottom: 5,
  },
  priceText: {
    color: colors.primary,
    fontWeight: "bold",
  },
  counterSection: {
    backgroundColor: colors.textOnPrimary,
    borderRadius: 15,
    elevation: 1,
    alignItems: "center",
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 20,
    color: colors.saveBtnTextColor,
    fontWeight: "bold",
    marginBottom: 5,
  },
  counterRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 20,
  },
  circleBtn: {
    width: 45,
    height: 45,
    borderRadius: 25,
    backgroundColor: colors.lightGrey,
    justifyContent: "center",
    alignItems: "center",
  },
  circleBtnDisabled: {
    opacity: 0.4,
  },
  ticketCount: {
    fontSize: 24,
    fontWeight: "bold",
    width: 40,
    textAlign: "center",
  },
  ticketsLeftText: {
    fontSize: 20,
    fontWeight: "700",
    color: colors.primary,
    marginBottom: 8,
  },
  limitHint: {
    fontSize: 14,
    color: colors.saveBtnTextColor,
    marginBottom: 14,
  },
  dietarySection: {
    backgroundColor: colors.textOnPrimary,
    borderRadius: 15,
    padding: 20,
    elevation: 1,
    alignItems: "stretch",
    marginBottom: 30,
  },
  checkboxRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.lightGrey,
  },
  checkboxLabel: {
    fontSize: 16,
    color: colors.saveBtnTextColor,
    flex: 1,
  },
  dietaryInput: {
    minHeight: 88,
    marginTop: 8,
    borderWidth: 1,
    borderColor: colors.lightGrey,
    borderRadius: 12,
    padding: 12,
    fontSize: 16,
    color: colors.saveBtnTextColor,
  },
  totalSection: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: colors.textOnPrimary,
    elevation: 1,
    padding: 20,
    borderRadius: 15,
  },
  totalLabel: {
    fontSize: 20,
    fontWeight: "bold",
    color: colors.saveBtnTextColor,
  },
  totalAmount: {
    fontSize: 22,
    fontWeight: "bold",
    color: colors.primary,
  },
  bottomBar: {
    padding: 20,
    alignItems: "center",
    backgroundColor: colors.textOnPrimary,
    borderTopWidth: 1,
    borderColor: colors.textOnPrimary,
  },
  confirmBtn: {
    backgroundColor: colors.secondary,
    padding: 14,
    width: "70%",
    borderRadius: 12,
    alignItems: "center",
    marginBottom: 40,
  },
  confirmBtnText: {
    color: colors.textOnPrimary,
    fontSize: 20,
    fontWeight: "bold",
  },
});
