import { AppHeader } from "@/components/AppHeader";
import { CachedListImage } from "@/components/CachedListImage";
import { DIETARY_PRESET_LABELS } from "@/screens/event/booking-UI";
import { colors } from "@/theme/ThemeProvider";
import { EVENT_CARD_PLACEHOLDER, eventListImageUrl } from "@/utils/eventDisplay";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

/** Shape of one attendee's form state — managed by the logic file. */
export interface AttendeeFormState {
  firstName: string;
  lastName: string;
  email: string;
  dietaryTags: string[];
  dietaryOtherSelected: boolean;
  dietaryOtherNote: string;
}

export interface AttendeeDetailsUIProps {
  guestCount: number;
  membersOnly: boolean;
  guestMemberErrors: (string | null)[];
  eventTitle: string;
  eventTime: string;
  eventLocation: string;
  eventImage: string;
  eventImageThumbUrl?: string;
  eventPriceLabel: string;
  attendees: AttendeeFormState[];
  processing: boolean;
  onChangeField: (index: number, field: keyof AttendeeFormState, value: any) => void;
  onToggleDietaryTag: (index: number, label: string) => void;
  onToggleDietaryOther: (index: number) => void;
  onSubmit: () => void;
  onBack: () => void;
}

/**
 * @summary Renders per-guest detail forms using the same layout patterns as checkout.
 */
export function AttendeeDetailsUI({
  guestCount,
  membersOnly,
  guestMemberErrors,
  eventTitle,
  eventTime,
  eventLocation,
  eventImage,
  eventImageThumbUrl,
  eventPriceLabel,
  attendees,
  processing,
  onChangeField,
  onToggleDietaryTag,
  onToggleDietaryOther,
  onSubmit,
  onBack,
}: AttendeeDetailsUIProps) {
  const summaryImageUri =
    eventListImageUrl({ image: eventImage, imageThumbUrl: eventImageThumbUrl }) ??
    EVENT_CARD_PLACEHOLDER;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <AppHeader title="Attendee Details" showBack onPressBack={onBack} />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator
      >
        <View style={styles.summaryCard}>
          <View style={styles.image}>
            <CachedListImage
              uri={summaryImageUri}
              accessibilityLabel={`${eventTitle || "Event"} cover`}
            />
          </View>
          <View style={styles.summaryText}>
            <Text style={styles.title} numberOfLines={2}>
              {eventTitle}
            </Text>
            <Text style={styles.subText}>{eventTime}</Text>
            <Text style={styles.subText}>{eventLocation}</Text>
            <Text style={styles.priceText}>{eventPriceLabel}</Text>
          </View>
        </View>

        {membersOnly && (
          <View style={styles.membersOnlyNotice}>
            <Ionicons name="information-circle" size={20} color={colors.primary} />
            <Text style={styles.membersOnlyNoticeText}>
              Subscribers only — each guest must use the email on an active GMA membership.
            </Text>
          </View>
        )}

        {attendees.map((attendee, index) => (
            <View key={index} style={styles.dietarySection}>
              <Text style={styles.sectionTitle}>
                {guestCount === 1 ? "Guest details" : `Guest ${index + 1} details`}
              </Text>

              <View style={styles.nameRow}>
                <View style={styles.nameField}>
                  <Text style={styles.fieldLabel}>First name *</Text>
                  <TextInput
                    style={styles.fieldInput}
                    placeholder="e.g. Jane"
                    placeholderTextColor={colors.darkGrey}
                    value={attendee.firstName}
                    onChangeText={(v) => onChangeField(index, "firstName", v)}
                    autoCapitalize="words"
                    returnKeyType="next"
                  />
                </View>
                <View style={styles.nameField}>
                  <Text style={styles.fieldLabel}>Last name *</Text>
                  <TextInput
                    style={styles.fieldInput}
                    placeholder="e.g. Smith"
                    placeholderTextColor={colors.darkGrey}
                    value={attendee.lastName}
                    onChangeText={(v) => onChangeField(index, "lastName", v)}
                    autoCapitalize="words"
                    returnKeyType="next"
                  />
                </View>
              </View>

              <Text style={styles.fieldLabel}>Email *</Text>
              <TextInput
                style={[
                  styles.fieldInput,
                  styles.fieldInputSpaced,
                  guestMemberErrors[index] ? styles.fieldInputError : null,
                ]}
                placeholder="e.g. jane@example.com"
                placeholderTextColor={colors.darkGrey}
                value={attendee.email}
                onChangeText={(v) => onChangeField(index, "email", v)}
                keyboardType="email-address"
                autoCapitalize="none"
                returnKeyType="done"
              />
              {guestMemberErrors[index] ? (
                <Text style={styles.fieldError}>{guestMemberErrors[index]}</Text>
              ) : null}

              <Text style={[styles.sectionTitle, styles.dietaryHeading]}>
                Dietary requirements (optional)
              </Text>
              {(DIETARY_PRESET_LABELS as readonly string[]).map((label) => {
                const checked = attendee.dietaryTags.includes(label);
                return (
                  <TouchableOpacity
                    key={label}
                    style={styles.checkboxRow}
                    onPress={() => onToggleDietaryTag(index, label)}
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
                onPress={() => onToggleDietaryOther(index)}
                activeOpacity={0.7}
              >
                <Ionicons
                  name={attendee.dietaryOtherSelected ? "checkbox" : "square-outline"}
                  size={24}
                  color={colors.primary}
                />
                <Text style={styles.checkboxLabel}>Other</Text>
              </TouchableOpacity>

              {attendee.dietaryOtherSelected ? (
                <TextInput
                  style={styles.dietaryInput}
                  placeholder="Describe dietary needs"
                  placeholderTextColor={colors.darkGrey}
                  multiline
                  numberOfLines={3}
                  maxLength={300}
                  value={attendee.dietaryOtherNote}
                  onChangeText={(v) => onChangeField(index, "dietaryOtherNote", v)}
                  textAlignVertical="top"
                />
              ) : null}
            </View>
        ))}
      </ScrollView>

      <View style={styles.bottomBar}>
        <TouchableOpacity
          style={[styles.confirmBtn, processing && { opacity: 0.7 }]}
          onPress={onSubmit}
          disabled={processing}
        >
          {processing ? (
            <ActivityIndicator color="#000" />
          ) : (
            <Text style={styles.confirmBtnText}>Continue</Text>
          )}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

/** Mirrors checkout (`booking-UI.tsx`) styles for visual consistency. */
const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.textOnPrimary,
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
    marginBottom: 30,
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
  membersOnlyNotice: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    backgroundColor: colors.background,
    borderRadius: 12,
    padding: 14,
    marginBottom: 20,
  },
  membersOnlyNoticeText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
    color: colors.saveBtnTextColor,
  },
  dietarySection: {
    backgroundColor: colors.textOnPrimary,
    borderRadius: 15,
    padding: 20,
    elevation: 1,
    alignItems: "stretch",
    marginBottom: 30,
  },
  sectionTitle: {
    fontSize: 20,
    color: colors.saveBtnTextColor,
    fontWeight: "bold",
    marginBottom: 15,
  },
  dietaryHeading: {
    marginTop: 8,
  },
  fieldLabel: {
    fontSize: 16,
    fontWeight: "600",
    color: colors.saveBtnTextColor,
    marginBottom: 8,
    marginTop: 4,
  },
  nameRow: {
    flexDirection: "row",
    gap: 12,
    marginBottom: 16,
  },
  nameField: {
    flex: 1,
  },
  fieldInput: {
    borderWidth: 1,
    borderColor: colors.lightGrey,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 16,
    color: colors.saveBtnTextColor,
  },
  fieldInputSpaced: {
    marginBottom: 4,
  },
  fieldInputError: {
    borderColor: colors.secondary,
    borderWidth: 1,
  },
  fieldError: {
    fontSize: 13,
    color: colors.secondary,
    marginBottom: 12,
    lineHeight: 18,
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
