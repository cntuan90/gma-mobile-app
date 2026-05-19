import { normalizeHttpsUrl } from "@/services/learningStorageUrls";
import { useVideoPlayer, VideoView } from "expo-video";
import React, { useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";

interface Props {
  videoUrl: string;
}

/**
 * @summary Plays a learning video from the HTTPS `videoDownloadUrl` stored in Firestore.
 */
const VideoPlayer: React.FC<Props> = ({ videoUrl }) => {
  const playUrl = useMemo(() => normalizeHttpsUrl(videoUrl), [videoUrl]);

  const player = useVideoPlayer(playUrl || null, (playerInstance) => {
    playerInstance.loop = false;
    playerInstance.pause();
  });

  if (!playUrl) {
    return (
      <View style={[styles.wrapper, styles.center]}>
        <Text style={styles.fallbackText}>Video not available.</Text>
      </View>
    );
  }

  return (
    <View style={styles.wrapper}>
      <VideoView
        player={player}
        style={styles.surface}
        nativeControls
        contentFit="cover"
      />
    </View>
  );
};

export default VideoPlayer;

const styles = StyleSheet.create({
  wrapper: { height: 230, backgroundColor: "#000" },
  surface: { width: "100%", height: "100%" },
  center: { justifyContent: "center", alignItems: "center" },
  fallbackText: { color: "#fff", textAlign: "center", paddingHorizontal: 16 },
});
