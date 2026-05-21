import {onDocumentCreated} from "firebase-functions/v2/firestore";
import * as logger from "firebase-functions/logger";
import {deliverNotificationQueueEntry} from "./notificationPush";

/**
 * @summary Firestore trigger: processes new `notificationQueue` docs and sends FCM.
 * @throws {Error} Re-throws when `deliverNotificationQueueEntry` fails so the event retries.
 * @Returns {import("firebase-functions/v2/firestore").CloudFunction} `onDocumentCreated` handler for `notificationQueue/{queueId}`.
 */
export const processNotificationQueue = onDocumentCreated(
  {
    document: "notificationQueue/{queueId}",
    region: "australia-southeast1",
  },
  async (event) => {
    const snap = event.data;
    if (!snap) return;

    const data = snap.data();
    if (data.status && data.status !== "pending") {
      return;
    }

    try {
      await deliverNotificationQueueEntry(snap.id, {
        kind: data.kind as string,
        title: data.title as string,
        body: data.body as string,
        targetUserIds: (data.targetUserIds as string[]) ?? [],
        data: data.data as Record<string, string> | undefined,
        status: data.status as string | undefined,
        createdAt: data.createdAt,
      });
    } catch (err) {
      logger.error("processNotificationQueue failed", err);
      throw err;
    }
  },
);
