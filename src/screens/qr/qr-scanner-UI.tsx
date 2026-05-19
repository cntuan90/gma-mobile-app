import { AppHeader } from "@/components/AppHeader";
import { colors } from "@/theme/ThemeProvider";
import { CameraView, useCameraPermissions } from "expo-camera";
import React from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

type Props = {
  scanning: boolean;
  processing: boolean;
  statusMessage: string | null;
  onBarcodeScanned: (data: string) => void;
  onBack: () => void;
};

/**
 * @summary Admin camera UI for scanning attendee ticket QR codes.
 */
export default function QrScannerUI({
  scanning,
  processing,
  statusMessage,
  onBarcodeScanned,
  onBack,
}: Props) {
  const [permission, requestPermission] = useCameraPermissions();

  if (!permission) {
    return (
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <AppHeader title="Scan Ticket" showBack onPressBack={onBack} />
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </SafeAreaView>
    );
  }

  if (!permission.granted) {
    return (
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <AppHeader title="Scan Ticket" showBack onPressBack={onBack} />
        <View style={styles.center}>
          <Text style={styles.message}>
            Camera access is required to scan tickets.
          </Text>
          <Pressable style={styles.permissionBtn} onPress={requestPermission}>
            <Text style={styles.permissionBtnText}>Allow camera</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <AppHeader title="Scan Ticket" showBack onPressBack={onBack} />

      <View style={styles.cameraWrap}>
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
          onBarcodeScanned={
            scanning && !processing
              ? ({ data }) => onBarcodeScanned(data)
              : undefined
          }
        />
        <View style={styles.overlay}>
          <View style={styles.frame} />
          <Text style={styles.hint}>Align the attendee QR code in the frame</Text>
        </View>
      </View>

      <View style={styles.footer}>
        {processing ? (
          <ActivityIndicator color={colors.primary} />
        ) : (
          <Text style={styles.footerText}>
            {statusMessage ?? "Each ticket can only be scanned once."}
          </Text>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.textOnPrimary },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
    gap: 16,
  },
  message: {
    fontSize: 16,
    color: colors.saveBtnTextColor,
    textAlign: "center",
  },
  permissionBtn: {
    backgroundColor: colors.secondary,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 10,
  },
  permissionBtnText: {
    color: colors.textOnPrimary,
    fontWeight: "700",
    fontSize: 16,
  },
  cameraWrap: {
    flex: 1,
    backgroundColor: "#000",
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  frame: {
    width: 240,
    height: 240,
    borderWidth: 3,
    borderColor: colors.secondary,
    borderRadius: 16,
    backgroundColor: "transparent",
  },
  hint: {
    marginTop: 20,
    color: colors.textOnPrimary,
    fontSize: 15,
    fontWeight: "600",
    textAlign: "center",
    paddingHorizontal: 24,
  },
  footer: {
    minHeight: 72,
    padding: 16,
    justifyContent: "center",
    alignItems: "center",
    borderTopWidth: 1,
    borderTopColor: colors.lightGrey,
  },
  footerText: {
    fontSize: 15,
    color: colors.saveBtnTextColor,
    textAlign: "center",
  },
});
