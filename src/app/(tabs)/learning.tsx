import { useBookmarks } from "@/context/GlobalContext";
import { LearningScreenUI } from "@/screens/learning/learning-UI";
import { db } from "@/services/authService";
import {
  normalizeHttpsUrl,
  resolveLearningAttachmentUrl,
} from "@/services/learningStorageUrls";
import { LearningDoc } from "@/types/type";
import type { FirebaseFirestoreTypes } from "@react-native-firebase/firestore";
import {
  collection,
  getDocs,
  getDocsFromServer,
} from "@react-native-firebase/firestore";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Linking } from "react-native";
import { useUser } from "@/hooks/useUser.ts";

function isPublishedLearning(data: Record<string, unknown>): boolean {
  const status = String(data.status ?? "published").trim().toLowerCase();
  return status === "published";
}

function mapLearningDoc(
  docSnap: FirebaseFirestoreTypes.QueryDocumentSnapshot,
): LearningDoc {
  const data = docSnap.data() as Record<string, unknown>;
  const videoDownloadUrl = normalizeHttpsUrl(
    String(data.videoDownloadUrl || ""),
  );

  return {
    id: docSnap.id,
    title: String(data.title || "Untitled Content"),
    duration: String(data.duration || "0:00"),
    thumbnailUrl: normalizeHttpsUrl(String(data.thumbnailUrl || "")),
    description: String(data.description || "No description available."),
    videoDownloadUrl,
    attachmentDownloadUrl: normalizeHttpsUrl(
      String(data.attachmentDownloadUrl || ""),
    ),
    accessType: (data.accessType as LearningDoc["accessType"]) ?? "free",
    isBookmarked: false,
  };
}

/**
 * @summary Loads published learning content; bookmark flags merged without refetching the catalog.
 */
export default function LearningRoute() {
  const [videos, setVideos] = useState<LearningDoc[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const { bookmarkedIds, toggleBookmark, isLoading: isBookmarksLoading } =
    useBookmarks();
  const { userDoc } = useUser();

  const isSubscriber = userDoc?.membershipStatus === "active";

  const loadVideos = useCallback(async (fromPullRefresh: boolean) => {
    if (fromPullRefresh) setRefreshing(true);
    else setIsLoading(true);
    try {
      const learningRef = collection(db, "learningVideos");
      const querySnapshot = fromPullRefresh
        ? await getDocsFromServer(learningRef)
        : await getDocs(learningRef);
      const rows = querySnapshot.docs
        .filter((d) => isPublishedLearning(d.data() as Record<string, unknown>))
        .map((d) => mapLearningDoc(d));
      setVideos(rows);
    } catch (error) {
      console.error("Error loading learningVideos:", error);
      Alert.alert("Error", "Failed to sync with learning database.");
    } finally {
      setIsLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadVideos(false);
  }, [loadVideos]);

  const videosWithBookmarks = useMemo(
    () =>
      videos.map((v) => ({
        ...v,
        isBookmarked: !!bookmarkedIds[v.id],
      })),
    [videos, bookmarkedIds],
  );

  const handleBookmarkPress = async (id: string) => {
    const originalVideo = videosWithBookmarks.find((v) => v.id === id);
    if (originalVideo) {
      try {
        await toggleBookmark(originalVideo);
      } catch {
        Alert.alert("Error", "Could not update bookmark.");
      }
    }
  };

  const handleCardPress = (item: LearningDoc) => {
    const hasAccess = item.accessType === "free" || isSubscriber;

    if (!hasAccess) {
      Alert.alert(
        "Subscribers Only",
        "This course is available to subscribed members only.",
      );
      return;
    }

    setExpandedId((prev) => (prev === item.id ? null : item.id));
  };

  const handleFilePress = async (item: LearningDoc) => {
    const fileUrl = resolveLearningAttachmentUrl({
      attachmentDownloadUrl: item.attachmentDownloadUrl,
    });

    if (!fileUrl) {
      Alert.alert("Error", "No file available.");
      return;
    }

    try {
      const canOpen = await Linking.canOpenURL(fileUrl);
      if (!canOpen) {
        Alert.alert("Error", "This file link cannot be opened on this device.");
        return;
      }
      await Linking.openURL(fileUrl);
    } catch (err) {
      console.error("Open URL error:", err);
      Alert.alert("Error", "Could not open the file.");
    }
  };

  return (
    <LearningScreenUI
      events={videosWithBookmarks}
      loading={isLoading || isBookmarksLoading}
      refreshing={refreshing}
      onRefresh={() => void loadVideos(true)}
      expandedId={expandedId}
      onBookmarkPress={handleBookmarkPress}
      onCardPress={handleCardPress}
      onFilePress={handleFilePress}
    />
  );
}
