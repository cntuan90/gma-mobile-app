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

export type EmptyStatePlaceholderProps = {
  icon: React.ComponentProps<typeof Ionicons>["name"];
  title: string;
  subtitle?: string;
  iconSize?: number;
  style?: ViewStyle;
};

/**
 * @summary Centered empty list placeholder with icon and message (discovery-style).
 * @param icon - Ionicons glyph name shown above the title.
 * @param title - Primary empty-state message.
 * @param subtitle - Optional secondary line under the title.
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
