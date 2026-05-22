import { AppHeader } from "@/components/AppHeader";
import { useUser } from "@/hooks/useUser";
import { auth, db, doc, serverTimestamp, updateDoc } from "@/services/authService";
import { colors } from "@/theme/ThemeProvider";
import { useRouter } from "expo-router";
import React, { useEffect, useState } from "react";
import { getAvailablePurchases } from "react-native-iap";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  FREE_PLAN_BENEFITS,
  PREMIUM_PLAN_BENEFITS,
} from "@/constants/membershipBenefits";

/**
 * @summary Displays active membership details and provides plan management actions.
 * @throws {never} User actions are handled with alerts/navigation.
 * @Returns {React.JSX.Element} Membership management screen.
 */
export default function MembershipScreen() {
  const router = useRouter();
  const { userDoc, loading } = useUser();
  const autoRenew = userDoc?.membershipAutoRenew ?? true;
  const [showCancelModal, setShowCancelModal] = useState(false);
  const isMember = userDoc?.membershipStatus === "active";
  const membershipStatus = userDoc?.membershipStatus ?? (isMember ? "active" : "inactive");
  const membershipUpdatedAt = userDoc?.membershipUpdatedAt;

  /**
   * Fallback when RTDN is delayed or not configured: read auto-renew from Play on device.
   */
  useEffect(() => {
    if (loading || userDoc?.membershipProvider !== "google_play" || !userDoc?.membershipSku) {
      return;
    }

    let cancelled = false;

    const syncFromPlay = async () => {
      try {
        const purchases = await getAvailablePurchases();
        if (cancelled) return;

        const sku = userDoc.membershipSku;
        const match = purchases.find((p) => p.productId === sku);
        if (!match) return;

        const purchase = match as {
          isAutoRenewing?: boolean;
          autoRenewingAndroid?: boolean;
          purchaseToken?: string;
        };
        const autoRenew =
          purchase.isAutoRenewing ??
          purchase.autoRenewingAndroid ??
          userDoc.membershipAutoRenew ??
          true;
        const purchaseToken = String(purchase.purchaseToken ?? "").trim();

        const uid = auth.currentUser?.uid;
        if (!uid) return;

        const updates: Record<string, unknown> = {};
        if (userDoc.membershipAutoRenew !== autoRenew) {
          updates.membershipAutoRenew = autoRenew;
        }
        if (purchaseToken && userDoc.membershipPurchaseToken !== purchaseToken) {
          updates.membershipPurchaseToken = purchaseToken;
        }
        if (!Object.keys(updates).length) return;

        updates.membershipUpdatedAt = serverTimestamp();
        await updateDoc(doc(db, "users", uid), updates);
      } catch {
        // RTDN + Play API remain source of truth; ignore transient billing errors.
      }
    };

    void syncFromPlay();
    return () => {
      cancelled = true;
    };
  }, [
    loading,
    userDoc?.membershipProvider,
    userDoc?.membershipSku,
    userDoc?.membershipAutoRenew,
    userDoc?.membershipPurchaseToken,
  ]);

  const PLAY_SUBSCRIPTIONS_URL =
    "https://play.google.com/store/account/subscriptions";

  /**
   * @summary Opens Google Play subscription settings (no local Firestore writes).
   * Membership status is updated server-side when Play sends RTDN to Cloud Functions.
   * @throws {never} Linking errors are handled without throwing.
   * @Returns {Promise<void>} Closes modal and opens Play subscriptions when possible.
   */
  const handleCancelSave = async () => {
    setShowCancelModal(false);
    const supported = await Linking.canOpenURL(PLAY_SUBSCRIPTIONS_URL);
    if (supported) {
      await Linking.openURL(PLAY_SUBSCRIPTIONS_URL);
      return;
    }
    Alert.alert(
      "Manage subscription",
      "Open Google Play → Payments & subscriptions → Subscriptions to cancel or change your plan.",
      [{ text: "OK" }],
    );
  };

  return (
    <SafeAreaView style={styles.safe}>
      <AppHeader
        title="My Membership"
        showBack={true}
        onPressBack={() => router.back()}
      />

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.planCard}>
          <Text style={styles.planTitle}>
            Current Membership: {isMember ? "GMA Premium" : "Free"}
          </Text>
          {loading ? (
            <ActivityIndicator color={colors.primary} />
          ) : (
            <>
              <Text style={styles.planMeta}>Status: {membershipStatus}</Text>
              {!autoRenew && isMember && (
                  <Text style={{color: '#D9534F', fontWeight: '600', marginTop: 4}}>
                    ⚠️ Plan scheduled to close at end of billing cycle
                  </Text>
              )}
              <Text style={styles.planMeta}>
                Last Updated:{" "}
                {membershipUpdatedAt?.toDate
                  ? membershipUpdatedAt.toDate().toLocaleDateString()
                  : "N/A"}
              </Text>
            </>
          )}
        </View>

        <View style={styles.benefitsCard}>
          <Text style={styles.sectionTitle}>
            {isMember ? PREMIUM_PLAN_BENEFITS.title : FREE_PLAN_BENEFITS.title}
          </Text>
          {(isMember
            ? PREMIUM_PLAN_BENEFITS.shortItems
            : FREE_PLAN_BENEFITS.shortItems
          ).map(
            (benefit) => (
              <Text key={benefit} style={styles.benefitItem}>
                ☑ {benefit}
              </Text>
            ),
          )}
        </View>

        <Pressable
          style={styles.primaryButton}
          onPress={() => router.push("/(profile)/membership-plans")}
        >
          <Text style={styles.primaryButtonText}>
            {isMember ? "Upgrade Membership" : "See premium plans"}
          </Text>
        </Pressable>
        {membershipStatus !== "active" && (
            <Pressable
                style={styles.primaryButton}
                onPress={() => router.push("/(profile)/membership-plans")}
            >
              <Text style={styles.primaryButtonText}>
                {isMember ? "Change / Upgrade plan" : "See premium plans"}
              </Text>
            </Pressable>
        )}

        {isMember ? (
          <Pressable
            style={styles.secondaryButton}
            onPress={() => setShowCancelModal(true)}
          >
            <Text style={styles.secondaryButtonText}>Cancel Membership</Text>
          </Pressable>
        ) : null}
        <Pressable
          style={styles.secondaryButton}
          onPress={() => setShowCancelModal(true)}
        >
          <Text style={styles.secondaryButtonText}>Manage subscription</Text>
        </Pressable>
      </ScrollView>

      <Modal
        visible={showCancelModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowCancelModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Cancel GMA Premium?</Text>
            <Text style={styles.modalText}>
              We’re sorry to see you go. Cancelling your subscription to GMA Premium will
              result in the loss of all premium features.
            </Text>

            <Text style={styles.modalSubTitle}>What you will be missing out on:</Text>
            <Text style={styles.modalList}>• Early bird access to events</Text>
            <Text style={styles.modalList}>• Priority customer support</Text>
            <Text style={styles.modalList}>• Exclusive member events</Text>
            <Text style={styles.modalList}>• Unlimited access to courses</Text>

            <View style={styles.modalButtons}>
              <Pressable style={styles.saveButton} onPress={() => void handleCancelSave()}>
                <Text style={styles.saveButtonText}>Go to Google Play</Text>
              </Pressable>

              <Pressable
                  style={styles.cancelButton}
                  onPress={() => setShowCancelModal(false)}
              >
                <Text style={styles.cancelButtonText}>Keep My Plan</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: "#f7f7f7",
  },
  content: {
    paddingHorizontal: 18,
    paddingTop: 24,
    paddingBottom: 40,
  },
  planCard: {
    backgroundColor: "#E9C34F",
    borderRadius: 12,
    padding: 16,
    marginBottom: 18,
  },
  planTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#1F1F1F",
    marginBottom: 8,
  },
  planMeta: {
    fontSize: 14,
    color: "#1F1F1F",
    marginBottom: 4,
  },
  benefitsCard: {
    backgroundColor: "#ffffff",
    borderRadius: 12,
    padding: 16,
    marginBottom: 22,
    elevation: 3,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: colors.primary,
    marginBottom: 12,
  },
  benefitItem: {
    fontSize: 15,
    color: colors.primary,
    marginBottom: 8,
  },
  primaryButton: {
    backgroundColor: colors.primary,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  primaryButtonText: {
    color: "#ffffff",
    fontSize: 15,
    fontWeight: "700",
  },
  secondaryButton: {
    backgroundColor: "#ffffff",
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
  },
  secondaryButtonText: {
    color: colors.primary,
    fontSize: 15,
    fontWeight: "600",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
  },
  modalCard: {
    width: "100%",
    backgroundColor: "#ffffff",
    borderRadius: 14,
    padding: 18,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: colors.primary,
    marginBottom: 10,
  },
  modalText: {
    fontSize: 14,
    color: "#333",
    marginBottom: 14,
    lineHeight: 20,
  },
  modalSubTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.primary,
    marginBottom: 8,
  },
  modalList: {
    fontSize: 14,
    color: "#333",
    marginBottom: 4,
  },
  modalButtons: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 18,
    gap: 10,
  },
  saveButton: {
    flex: 1,
    backgroundColor: "#E9C34F",
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
  },
  saveButtonText: {
    color: "#1F1F1F",
    fontWeight: "700",
  },
  cancelButton: {
    flex: 1,
    backgroundColor: "#d9d9d9",
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
  },
  cancelButtonText: {
    color: "#333",
    fontWeight: "700",
  },
});