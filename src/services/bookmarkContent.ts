import { auth, db } from "@/services/authService";
import { enrichEventDoc } from "@/utils/eventAccess";
import type { EventDoc, LearningDoc } from "@/types/type";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  FirebaseFirestoreTypes,
} from "@react-native-firebase/firestore";

export type BookmarkContentType = "event" | "learning";

function isLearningItem(item: EventDoc | LearningDoc): item is LearningDoc {
  return "accessType" in item && "duration" in item;
}

export function bookmarkContentType(
  item: EventDoc | LearningDoc,
): BookmarkContentType {
  return isLearningItem(item) ? "learning" : "event";
}

/**
 * Loads only bookmarked events and learning videos (no full-collection scan).
 */
export async function fetchBookmarkedContent(
  uid: string,
): Promise<{ events: EventDoc[]; learning: LearningDoc[] }> {
  const snap = await getDocs(collection(db, "users", uid, "bookmarks"));
  if (snap.empty) {
    return { events: [], learning: [] };
  }

  const events: EventDoc[] = [];
  const learning: LearningDoc[] = [];

  await Promise.all(
    snap.docs.map(async (bookmarkSnap: FirebaseFirestoreTypes.QueryDocumentSnapshot) => {
      const id = bookmarkSnap.id;
      const meta = bookmarkSnap.data() as {
        contentType?: BookmarkContentType;
      };
      const kind = meta.contentType;

      if (kind === "learning") {
        const learnRef = doc(db, "learningVideos", id);
        const learnSnap = await getDoc(learnRef);
        if (learnSnap.exists()) {
          learning.push({
            ...(learnSnap.data() as Omit<LearningDoc, "id">),
            id: learnSnap.id,
            isBookmarked: true,
          });
        }
        return;
      }

      if (kind === "event") {
        const eventRef = doc(db, "events", id);
        const eventSnap = await getDoc(eventRef);
        if (eventSnap.exists()) {
          events.push(
            enrichEventDoc({
              ...(eventSnap.data() as Omit<EventDoc, "id">),
              id: eventSnap.id,
            }),
          );
        }
        return;
      }

      const eventSnap = await getDoc(doc(db, "events", id));
      if (eventSnap.exists()) {
        events.push(
          enrichEventDoc({
            ...(eventSnap.data() as Omit<EventDoc, "id">),
            id: eventSnap.id,
          }),
        );
        return;
      }

      const learnSnap = await getDoc(doc(db, "learningVideos", id));
      if (learnSnap.exists()) {
        learning.push({
          ...(learnSnap.data() as Omit<LearningDoc, "id">),
          id: learnSnap.id,
          isBookmarked: true,
        });
      }
    }),
  );

  return { events, learning };
}

export async function fetchBookmarkedContentForCurrentUser(): Promise<{
  events: EventDoc[];
  learning: LearningDoc[];
}> {
  const uid = auth.currentUser?.uid;
  if (!uid) return { events: [], learning: [] };
  return fetchBookmarkedContent(uid);
}
