import { AppHeader } from "@/components/AppHeader";
import { DIETARY_PRESET_LABELS } from "@/screens/event/booking-UI";
import { colors } from "@/theme/ThemeProvider";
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

export const TITLE_OPTIONS = ["Mr", "Ms", "Mrs", "Dr", "Mx", "Prof"] as const;

/** Shape of one attendee's form state — managed by the logic file. */
export interface AttendeeFormState {
  title: string;
  name: string;
  email: string;
  dietaryTags: string[];
  dietaryOtherSelected: boolean;
  dietaryOtherNote: string;
}

/** Result returned after Firestore email lookup. null = not yet validated. */
export type ValidationResult = {
  isRegistered: boolean;
  membershipStatus?: string;
} | null;

export interface AttendeeDetailsUIProps {
  ticketCount: number;
  attendees: AttendeeFormState[];
  processing: boolean;
  validationResults: ValidationResult[];
  onChangeField: (index: number, field: keyof AttendeeFormState, value: any) => void;
  onToggleDietaryTag: (index: number, label: string) => void;
  onToggleDietaryOther: (index: number) => void;
  onSubmit: () => void;
  onBack: () => void;
}

/**
 * @summary Renders per-attendee detail forms with dietary checkboxes and email validation badges.
 */
export function AttendeeDetailsUI({
  ticketCount,
  attendees,
  processing,
  validationResults,
  onChangeField,
  onToggleDietaryTag,
  onToggleDietaryOther,
  onSubmit,
  onBack,
}: AttendeeDetailsUIProps) {
  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <AppHeader title="Attendee Details" showBack onPressBack={onBack} />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator
      >
        <Text style={styles.intro}>
          Please provide details for all {ticketCount} attendees.
        </Text>

        {attendees.map((attendee, index) => {
          const result = validationResults[index];
          return (
            <View key={index} style={styles.card}>
              <Text style={styles.cardTitle}>Attendee {index + 1}</Text>

              {/* Validation result badge — only shown after submit */}
              {result !== null && (
                <View
                  style={[
                    styles.badge,
                    result.isRegistered ? styles.badgeSuccess : styles.badgeWarning,
                  ]}
                >
                  <Ionicons
                    name={result.isRegistered ? "checkmark-circle" : "alert-circle"}
                    size={16}
                    color={result.isRegistered ? "#2e7d32" : "#b45309"}
                  />
                  <Text
                    style={[
                      styles.badgeText,
                      result.isRegistered ? styles.badgeTextSuccess : styles.badgeTextWarning,
                    ]}
                  >
                    {result.isRegistered
                      ? `Registered · ${
                          result.membershipStatus === "active" ? "Member" : "Non-member"
                        }`
                      : "Email not found — will book as non-member"}
                  </Text>
                </View>
              )}

              {/* Title chips */}
              <Text style={styles.label}>Title *</Text>
              <View style={styles.chipRow}>
                {TITLE_OPTIONS.map((t) => (
                  <TouchableOpacity
                    key={t}
                    style={[styles.chip, attendee.title === t && styles.chipActive]}
                    onPress={() => onChangeField(index, "title", t)}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        attendee.title === t && styles.chipTextActive,
                      ]}
                    >
                      {t}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Full name */}
              <Text style={styles.label}>Full Name *</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Jane Smith"
                placeholderTextColor={colors.darkGrey}
                value={attendee.name}
                onChangeText={(v) => onChangeField(index, "name", v)}
                autoCapitalize="words"
                returnKeyType="next"
              />

              {/* Email */}
              <Text style={styles.label}>Email *</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. jane@example.com"
                placeholderTextColor={colors.darkGrey}
                value={attendee.email}
                onChangeText={(v) => onChangeField(index, "email", v)}
                keyboardType="email-address"
                autoCapitalize="none"
                returnKeyType="done"
              />

              {/* Dietary requirements */}
              <Text style={styles.label}>Dietary Requirements (optional)</Text>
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
                      size={22}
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
                  size={22}
                  color={colors.primary}
                />
                <Text style={styles.checkboxLabel}>Other</Text>
              </TouchableOpacity>

              {attendee.dietaryOtherSelected && (
                <TextInput
                  style={styles.textArea}
                  placeholder="Describe dietary needs"
                  placeholderTextColor={colors.darkGrey}
                  multiline
                  numberOfLines={3}
                  maxLength={300}
                  value={attendee.dietaryOtherNote}
                  onChangeText={(v) => onChangeField(index, "dietaryOtherNote", v)}
                  textAlignVertical="top"
                />
              )}
            </View>
          );
        })}
      </ScrollView>

      {/* Bottom action bar */}
      <View style={styles.bottomBar}>
        <TouchableOpacity
          style={[styles.submitBtn, processing && { opacity: 0.7 }]}
          onPress={onSubmit}
          disabled={processing}
        >
          {processing ? (
            <ActivityIndicator color="#000" />
          ) : (
            <Text style={styles.submitBtnText}>Validate & Continue</Text>
          )}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.textOnPrimary },
  scroll: { flex: 1 },
  scrollContent: { padding: 20, paddingBottom: 28 },

  intro: {
    fontSize: 15,
    color: colors.darkGrey,
    marginBottom: 20,
    lineHeight: 22,
  },

  card: {
    backgroundColor: colors.textOnPrimary,
    borderRadius: 15,
    padding: 20,
    marginBottom: 24,
    elevation: 2,
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 6,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: colors.saveBtnTextColor,
    marginBottom: 16,
  },

  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginBottom: 14,
  },
  badgeSuccess: { backgroundColor: "#e8f5e9" },
  badgeWarning: { backgroundColor: "#fff3e0" },
  badgeText: { fontSize: 13, fontWeight: "600", flex: 1 },
  badgeTextSuccess: { color: "#2e7d32" },
  badgeTextWarning: { color: "#b45309" },

  label: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.saveBtnTextColor,
    marginBottom: 8,
    marginTop: 12,
  },

  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  chip: {
    borderWidth: 1,
    borderColor: colors.lightGrey,
    borderRadius: 20,
    paddingVertical: 6,
    paddingHorizontal: 14,
    backgroundColor: colors.textOnPrimary,
  },
  chipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipText: {
    fontSize: 14,
    color: colors.saveBtnTextColor,
  },
  chipTextActive: {
    color: colors.textOnPrimary,
    fontWeight: "600",
  },

  input: {
    borderWidth: 1,
    borderColor: colors.lightGrey,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: colors.saveBtnTextColor,
  },

  checkboxRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.lightGrey,
  },
  checkboxLabel: {
    fontSize: 15,
    color: colors.saveBtnTextColor,
    flex: 1,
  },

  textArea: {
    minHeight: 80,
    marginTop: 8,
    borderWidth: 1,
    borderColor: colors.lightGrey,
    borderRadius: 10,
    padding: 12,
    fontSize: 15,
    color: colors.saveBtnTextColor,
  },

  bottomBar: {
    padding: 20,
    alignItems: "center",
    backgroundColor: colors.textOnPrimary,
    borderTopWidth: 1,
    borderColor: colors.lightGrey,
  },
  submitBtn: {
    backgroundColor: colors.secondary,
    padding: 14,
    width: "70%",
    borderRadius: 12,
    alignItems: "center",
    marginBottom: 20,
  },
  submitBtnText: {
    color: colors.textOnPrimary,
    fontSize: 18,
    fontWeight: "bold",
  },
});