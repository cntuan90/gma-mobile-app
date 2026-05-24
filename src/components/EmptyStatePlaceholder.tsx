import { Ionicons } from "@expo/vector-icons";
import React from "react";
import {
  StyleSheet,
  Text,
  TextStyle,
  View,
  type ViewStyle,
} from "react-native";

import { colors } from "@/theme/ThemeProvider";

/** Props for a centered empty list state (icon + title, optional subtitle). */
export type EmptyStatePlaceholderProps = {
  /** Ionicons glyph name shown above the title. */
  icon: React.ComponentProps<typeof Ionicons>["name"];
  /** Primary empty-state message. */
  title: string;
  /** Optional secondary line under the title. */
  subtitle?: string;
  /** Icon size in pixels; defaults to 100 to match Discovery. */
  iconSize?: number;
  style?: ViewStyle;
};

/**
 * @summary Centered empty list placeholder with icon and message (discovery-style).
 * @param props - `EmptyStatePlaceholderProps` icon, title, and optional subtitle.
 * @throws {never} Presentational component does not throw.
 * @Returns {React.JSX.Element} Empty state block for FlatList `ListEmptyComponent`.
 */
export function EmptyStatePlaceholder({
  icon,
  title,
  subtitle,
  iconSize = 100,
  style,
}: EmptyStatePlaceholderProps) {
  return (
    <View style={[styles.wrap, style]}>
      <Ionicons name={icon} size={iconSize} color={colors.darkGrey} />
      <Text style={styles.title}>{title}</Text>
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 50,
    paddingHorizontal: 24,
  },
  title: {
    marginTop: 10,
    color: colors.darkGrey,
    fontSize: 24,
    textAlign: "center",
    fontWeight: "500",
  } as TextStyle,
  subtitle: {
    marginTop: 8,
    color: colors.darkGrey,
    fontSize: 14,
    textAlign: "center",
  } as TextStyle,
});
