import { useUser } from "@/hooks/useUser";
import QrScannerUI from "@/screens/qr/qr-scanner-UI";
import { checkInTicketFromQr, isAdminRole } from "@/services/ticketService";
import { useRouter } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, View } from "react-native";
import { colors } from "@/theme/ThemeProvider";
import { useCameraPermissions } from "expo-camera";

/**
 * @summary Admin route that scans attendee QR codes and records one-time check-in.
 */
export default function QrScannerRoute() {
  const router = useRouter();
  const { userDoc, loading } = useUser();
  const isAdmin = isAdminRole(userDoc?.role);

  // Camera permission hooks
  const [permission, requestPermission] = useCameraPermissions();

  // State variables
  const [scanning, setScanning] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const lastScanRef = useRef<string | null>(null);

  // --- 1. AUTOMATED NATIVE PERMISSION REQUEST ---
  useEffect(() => {
    // If the loding state has passed, admin access is verified, and permission status is determined
    if (!loading && isAdmin && permission && !permission.granted && permission.canAskAgain) {
      void requestPermission();
    }
  }, [loading, isAdmin, permission, requestPermission]);

  // Handle unauthorized security redirection via a side effect loop
  useEffect(() => {
    if (loading) return;
    if (!isAdmin) {
      Alert.alert(
          "Access denied",
          "Only admins can scan tickets.",
          [{ text: "OK", onPress: () => router.back() }],
      );
    }
  }, [loading, isAdmin, router]);

  const handleBack = useCallback(() => {
    router.back();
  }, [router]);

  const handleBarcodeScanned = useCallback(async (data: string) => {
    const trimmed = data.trim();
    if (!trimmed || processing) return;
    if (lastScanRef.current === trimmed) return;

    lastScanRef.current = trimmed;
    setScanning(false);
    setProcessing(true);
    setStatusMessage(null);

    const result = await checkInTicketFromQr(trimmed);

    setProcessing(false);

    if (result.success) {
      Alert.alert(
          `${result?.eventTitle ?? "Check-in event"}`,
          "Ticket validated and recorded.",
          [
            {
              text: "Scan another",
              onPress: () => {
                lastScanRef.current = null;
                setScanning(true);
                setStatusMessage(null);
              },
            },
            { text: "Done", onPress: () => router.back() },
          ],
      );
      return;
    }

    setStatusMessage(result.message);
    Alert.alert("Check-in failed", result.message, [
      {
        text: "Try again",
        onPress: () => {
          lastScanRef.current = null;
          setScanning(true);
        },
      },
    ]);
  }, [processing, router]);

  // --- 2. CONDITIONAL RETURN LIFECYCLES ---

  // Handle Global user context loading state
  if (loading) {
    return (
        <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
    );
  }

  // Handle hard security wall if user context is verified non-admin
  if (!isAdmin) {
    return null;
  }

  // Show loading spinner while permission loads OR while native dialog prompts are open
  if (!permission || !permission.granted) {
    return (
        <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
          <ActivityIndicator size="small" color={colors.primary} />
        </View>
    );
  }

  // --- 3. RENDER THE CHECK-IN INTERFACE ---
  return (
      <QrScannerUI
          scanning={scanning}
          processing={processing}
          statusMessage={statusMessage}
          onBarcodeScanned={(data) => {
            void handleBarcodeScanned(data);
          }}
          onBack={handleBack}
      />
  );
}