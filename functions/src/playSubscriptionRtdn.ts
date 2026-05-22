/* eslint-disable require-jsdoc */
/* eslint-disable max-len */

import {
  FieldValue,
  getFirestore,
  type QueryDocumentSnapshot,
} from "firebase-admin/firestore";
import * as logger from "firebase-functions/logger";
import {defineString} from "firebase-functions/params";
import {onMessagePublished} from "firebase-functions/v2/pubsub";
import {google} from "googleapis";

const GOOGLE_PLAY_PACKAGE_NAME = defineString("GOOGLE_PLAY_PACKAGE_NAME", {
  default: "com.gma.grow",
});

const PLAY_RTDN_TOPIC = "play-subscription-rtdn";

type PlayRtdnPayload = {
  version?: string;
  packageName?: string;
  eventTimeMillis?: string;
  subscriptionNotification?: {
    version?: string;
    notificationType?: number;
    purchaseToken?: string;
    subscriptionId?: string;
  };
  testNotification?: { version?: string };
};

type MembershipStatus = "active" | "inactive" | "paused";

function isEntitlementActive(
  expiryTimeMillis?: string | number | null,
): boolean {
  if (expiryTimeMillis == null || expiryTimeMillis === "") return false;
  const expiry = Number(expiryTimeMillis);
  if (!Number.isFinite(expiry)) return false;
  return expiry > Date.now();
}

/**
 * Maps the Google Play event type and timeline states to your application status keys.
 *
 * @param {number | undefined} notificationType The real-time notification reason.
 * @param {boolean} entitled Whether the user still has an active time window.
 * @return {MembershipStatus} The mapped internal application status string.
 */
function membershipStatusFromNotification(
  notificationType: number | undefined,
  entitled: boolean,
): MembershipStatus {
  // If they aren't entitled anymore, they are definitely out
  if (!entitled) return "inactive";

  // Account paused / on-hold by Google Play billing issues
  if (notificationType === 5 || notificationType === 10) {
    return "paused";
  }

  // Active or canceled-but-still-paid-for stays active
  return "active";
}

async function findUserByPurchaseToken(
  purchaseToken: string,
): Promise<QueryDocumentSnapshot | null> {
  const snap = await getFirestore()
    .collection("users")
    .where("membershipPurchaseToken", "==", purchaseToken)
    .limit(1)
    .get();

  if (snap.empty) return null;
  return snap.docs[0];
}

async function verifySubscriptionWithPlayApi(
  packageName: string,
  subscriptionId: string,
  purchaseToken: string,
): Promise<{ entitled: boolean; autoRenewing: boolean }> {
  const auth = new google.auth.GoogleAuth({
    scopes: ["https://www.googleapis.com/auth/androidpublisher"],
  });
  const androidPublisher = google.androidpublisher({version: "v3", auth});

  try {
    const {data} = await androidPublisher.purchases.subscriptions.get({
      packageName,
      subscriptionId,
      token: purchaseToken,
    });

    return {
      entitled: isEntitlementActive(data.expiryTimeMillis),
      autoRenewing: data.autoRenewing ?? false,
    };
  } catch (v1Error) {
    logger.warn("subscriptions.get failed, trying subscriptionsv2", {
      packageName,
      subscriptionId,
      error: v1Error,
    });
  }

  const {data} = await androidPublisher.purchases.subscriptionsv2.get({
    packageName,
    token: purchaseToken,
  });

  const lineItem = data.lineItems?.[0];
  const expiryIso = lineItem?.expiryTime;
  const entitled =
      expiryIso != null && new Date(expiryIso).getTime() > Date.now();

  const autoRenewing = lineItem?.autoRenewingPlan?.autoRenewEnabled ?? false;

  return {entitled, autoRenewing};
}

function decodeRtdnPayload(
  event: { data: { message: { data?: string; json?: unknown } } },
): PlayRtdnPayload | null {
  const message = event.data.message;
  if (message.json && typeof message.json === "object") {
    return message.json as PlayRtdnPayload;
  }
  const raw = message.data;
  if (!raw) return null;
  try {
    const decoded = Buffer.from(raw, "base64").toString("utf8");
    return JSON.parse(decoded) as PlayRtdnPayload;
  } catch (e) {
    logger.error("RTDN invalid JSON", e);
    return null;
  }
}

export const handlePlaySubscriptionRtdn = onMessagePublished(
  {
    topic: PLAY_RTDN_TOPIC,
    region: "australia-southeast1",
  },
  async (event) => {
    const payload = decodeRtdnPayload(event);
    if (!payload) {
      logger.warn("RTDN message missing or invalid data");
      return;
    }

    if (payload.testNotification) {
      logger.info("RTDN test notification received");
      return;
    }

    const sub = payload.subscriptionNotification;
    if (!sub?.purchaseToken || !sub.subscriptionId) {
      logger.warn("RTDN missing subscription notification fields", payload);
      return;
    }

    const packageName = payload.packageName ?? GOOGLE_PLAY_PACKAGE_NAME.value();
    const purchaseToken = sub.purchaseToken;
    const subscriptionId = sub.subscriptionId;
    const notificationType = sub.notificationType;

    let entitled: boolean;
    let autoRenewing: boolean;

    try {
      const verified = await verifySubscriptionWithPlayApi(
        packageName,
        subscriptionId,
        purchaseToken,
      );
      entitled = verified.entitled;
      autoRenewing = verified.autoRenewing;

      logger.info("RTDN subscription verified", {
        notificationType,
        subscriptionId,
        entitled,
        autoRenewing,
      });
    } catch (e) {
      logger.error("Play subscriptions.get failed", {
        packageName,
        subscriptionId,
        error: e,
      });
      return;
    }

    const membershipStatus = membershipStatusFromNotification(
      notificationType,
      entitled,
    );

    const userDoc = await findUserByPurchaseToken(purchaseToken);
    if (!userDoc) {
      logger.warn("No user found for purchase token", {purchaseToken});
      return;
    }

    // Write both status and auto-renew intent to Firestore
    await userDoc.ref.update({
      membershipStatus,
      membershipAutoRenew: autoRenewing,
      membershipLastNotificationType: notificationType,
      membershipProvider: "google_play",
      membershipSku: subscriptionId,
      membershipPurchaseToken: purchaseToken,
      membershipUpdatedAt: FieldValue.serverTimestamp(),
    });

    logger.info("Updated membership from RTDN", {
      uid: userDoc.id,
      membershipStatus,
      membershipAutoRenew: autoRenewing,
      notificationType,
    });
  }
);
