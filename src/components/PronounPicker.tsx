import {
  PRONOUN_OPTIONS,
  type PronounValue,
} from "@/constants/pronouns";
import { colors } from "@/theme/ThemeProvider";
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

type Props = {
  value: PronounValue | "";
  onChange: (value: PronounValue) => void;
  labelColor?: string;
  selectedTextColor?: string;
};

export function PronounPicker({
  value,
  onChange,
  labelColor = colors.darkGrey,
  selectedTextColor = colors.primary,
}: Props) {
  return (
    <View style={styles.wrap}>
      <Text style={[styles.sectionLabel, { color: labelColor }]}>
        Your Pronouns
      </Text>
      <View style={styles.optionGrid}>
        {PRONOUN_OPTIONS.map((option) => {
          const selected = value === option.value;
          return (
            <TouchableOpacity
              key={option.value}
              style={[styles.optionButton, selected && styles.optionSelected]}
              onPress={() => onChange(option.value)}
            >
              <Text
                style={[
                  styles.optionText,
                  { color: labelColor },
                  selected && { color: selectedTextColor, fontWeight: "600" },
                ]}
              >
                {option.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: "100%",
    marginBottom: 12,
  },
  sectionLabel: {
    fontSize: 14,
    fontWeight: "600",
    marginBottom: 8,
  },
  optionGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  optionButton: {
    minWidth: "47%",
    flexGrow: 1,
    borderWidth: 1,
    borderColor: colors.lightGrey,
    borderRadius: 8,
    elevation: 2,
    paddingVertical: 10,
    paddingHorizontal: 8,
    alignItems: "center",
    backgroundColor: colors.textOnPrimary,
  },
  optionSelected: {
    borderColor: colors.primary,
    backgroundColor: "#fdf0f5",
  },
  optionText: {
    fontSize: 12,
    textAlign: "center",
  },
});
