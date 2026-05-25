import { queueNotification } from "@/services/queueNotification";

const DEDUPE_MS = 2 * 60 * 1000;
const lastNotifiedAt = new Map<string, number>();

export async function notifySubscriptionConfirmedOnce(
  uid: string,
): Promise<void> {
  const now = Date.now();
  const last = lastNotifiedAt.get(uid) ?? 0;
  if (now - last < DEDUPE_MS) return;
  lastNotifiedAt.set(uid, now);

  await queueNotification({
    kind: "subscription_confirmed",
    title: "Welcome to GMA Premium",
    body: "Your Google Play membership is active. Enjoy premium benefits.",
    targetUserIds: [uid],
  });
}
