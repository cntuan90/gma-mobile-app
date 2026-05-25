import { Image, type ImageProps } from "expo-image";
import React from "react";
import { StyleSheet } from "react-native";

export type CachedListImageProps = {
  uri: string;
  contentFit?: ImageProps["contentFit"];
  accessibilityLabel?: string;
};

/**
 * @summary Remote image for list/card UIs with disk caching to reduce repeat Storage egress.
 */
export function CachedListImage({
  uri,
  contentFit = "cover",
  accessibilityLabel,
}: CachedListImageProps) {
  return (
    <Image
      source={{ uri }}
      style={StyleSheet.absoluteFill}
      contentFit={contentFit}
      cachePolicy="disk"
      transition={200}
      accessibilityLabel={accessibilityLabel}
    />
  );
}
