import { db } from "@/services/authService";
import {
  addDoc,
  collection,
  doc,
  serverTimestamp,
  writeBatch,
} from "@react-native-firebase/firestore";

export type QueueNotificationPayload = {
  kind: string;
  title: string;
  body: string;
  targetUserIds: string[];
  data?: Record<string, string>;
};

/**
 * @summary Enqueues a push job for Cloud Functions and mirrors the same payload to each inbox.
 * @param payload - Kind, title, body, target user ids, and optional string `data`.
 * @throws {Error} When Firestore queue or inbox batch write fails.
 * @Returns {Promise<void>} Resolves after queue doc and per-user inbox copies are written.
 */
export async function queueNotification(
  payload: QueueNotificationPayload,
): Promise<void> {
  const targetUserIds = [...new Set(payload.targetUserIds)].filter(Boolean);
  if (targetUserIds.length === 0) return;

  await addDoc(collection(db, "notificationQueue"), {
    ...payload,
    targetUserIds,
    status: "pending",
    createdAt: serverTimestamp(),
  });

  const batch = writeBatch(db);
  targetUserIds.forEach((userId) => {
    const notifRef = doc(collection(db, "users", userId, "notifications"));
    batch.set(notifRef, {
      kind: payload.kind,
      title: payload.title,
      body: payload.body,
      data: payload.data ?? {},
      read: false,
      createdAt: serverTimestamp(),
    });
  });
  await batch.commit();
}
