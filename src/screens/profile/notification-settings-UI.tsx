import { AppHeader } from "@/components/AppHeader";
import { useAppLocation } from "@/context/GlobalContext";
import { useAuth } from "@/hooks/useAuth";
import { useUserNotificationSettings } from "@/hooks/useUserNotificationSettings";
import { db, doc } from "@/services/authService";
import { registerUserFcmToken } from "@/services/fcmService";
import {
  isMessagingPermissionGranted,
  requestMessagingPermission,
} from "@/services/notificationPermission";
import { colors } from "@/theme/ThemeProvider";
import type { NotificationSettings } from "@/types/notificationSettings";
import {
  serverTimestamp,
  updateDoc,
} from "@react-native-firebase/firestore";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

/** Toggles that control inbox visibility and push categories. */
const INBOX_SETTING_KEYS: ReadonlySet<keyof NotificationSettings> = new Set([
  "pushNotification",
  "specialOffers",
  "productUpdate",
  "paymentReminder",
  "upcomingEventReminders",
]);

type ToggleRowProps = {
  label: string;
  description?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
};

/**
 * @summary Renders one notification preference row with label, description, and switch.
 * @param label - Primary row title.
 * @param description - Optional helper text under the label.
 * @param value - Current toggle state.
 * @param onValueChange - Called when the user flips the switch.
 * @param disabled - When true, the switch cannot be changed.
 * @throws {never} Presentational component does not throw.
 * @Returns {JSX.Element} Settings row with `Switch`.
 */
function ToggleRow({
  label,
  description,
  value,
  onValueChange,
  disabled,
}: ToggleRowProps) {
  return (
    <View style={styles.rowCard}>
      <View style={styles.labelBlock}>
        <Text style={styles.rowLabel}>{label}</Text>
        {description ? (
          <Text style={styles.rowDescription}>{description}</Text>
        ) : null}
      </View>
      <Switch
        value={value}
        disabled={disabled}
        onValueChange={onValueChange}
        trackColor={{ false: "#D9D9D9", true: colors.primary }}
        thumbColor="#ffffff"
        ios_backgroundColor="#D9D9D9"
      />
    </View>
  );
}

type CategoryToggle = {
  key: keyof NotificationSettings;
  label: string;
  description: string;
};

const DEVICE_TOGGLE: CategoryToggle = {
  key: "pushNotification",
  label: "Alerts on this device",
  description:
    "Phone notifications and booking confirmations. Turn off to stop alerts and unregister this device.",
};

const CATEGORY_TOGGLES: CategoryToggle[] = [
  {
    key: "specialOffers",
    label: "Recommended events",
    description: "Events we think you may like.",
  },
  {
    key: "productUpdate",
    label: "Event updates",
    description: "Changes to events you booked or saved.",
  },
  {
    key: "paymentReminder",
    label: "Membership & payments",
    description: "Subscription and payment confirmations.",
  },
  {
    key: "upcomingEventReminders",
    label: "Booked event reminders",
    description: "Reminders 1–2 days before events you registered for.",
  },
];

/**
 * @summary Renders location-permission status and quick link to system settings.
 * @throws {never} Presentational screen does not throw.
 * @Returns {JSX.Element} Location toggle block embedded in notification settings.
 */
export function LocationSettingsScreen() {
  const { isLocationOn, locationError, refreshLocation } = useAppLocation();

  useFocusEffect(
    useCallback(() => {
      refreshLocation();
    }, [refreshLocation]),
  );

  const handleLocationToggle = () => {
    Linking.sendIntent("android.settings.LOCATION_SOURCE_SETTINGS");
  };

  return (
    <View>
      <View style={Lstyles.section}>
        <Text style={Lstyles.sectionTitle}>Privacy & Permissions</Text>

        <View style={Lstyles.rowCard}>
          <View style={Lstyles.labelContainer}>
            <Text style={Lstyles.rowLabel}>Share My Location</Text>
            <Text style={Lstyles.subLabel}>
              {isLocationOn
                ? "Your location is available for distance sorting."
                : locationError ||
                  "Location sharing is disabled in system settings."}
            </Text>
          </View>

          <Switch
            value={isLocationOn}
            onValueChange={handleLocationToggle}
            trackColor={{ false: "#D9D9D9", true: colors.primary }}
            thumbColor="#ffffff"
          />
        </View>
      </View>

      <View style={Lstyles.infoBox}>
        <Text style={Lstyles.infoText}>
          To protect your privacy, manage location permissions directly in system
          settings.
        </Text>
      </View>
    </View>
  );
}

/**
 * @summary Notification preferences stored on `users/{uid}.notificationSettings`.
 * @throws {never} Save errors surface via `Alert`; component does not throw.
 * @Returns {JSX.Element} Full notification and location settings screen.
 */
export default function NotificationSettingsScreen() {
  const { user } = useAuth();
  const uid = user?.uid;
  const { settings, loading } = useUserNotificationSettings();
  const [savingKey, setSavingKey] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!uid || !settings.pushNotification) return;
      void (async () => {
        if (await isMessagingPermissionGranted()) {
          await registerUserFcmToken(uid);
        }
      })();
    }, [uid, settings.pushNotification]),
  );

  const persist = async (
    key: keyof NotificationSettings,
    value: boolean,
  ) => {
    if (!uid) {
      Alert.alert("Sign in required", "Sign in to change notification settings.");
      return;
    }
    const next: NotificationSettings = { ...settings, [key]: value };
    const wasOff = settings[key] !== true;
    setSavingKey(key);
    try {
      const payload: Record<string, unknown> = { notificationSettings: next };
      if (value && wasOff && INBOX_SETTING_KEYS.has(key)) {
        payload[`notificationSettingsSince.${key}`] = serverTimestamp();
      }
      await updateDoc(doc(db, "users", uid), payload);
      if (key === "pushNotification" && value) {
        void requestMessagingPermission().then((granted) => {
          if (granted) void registerUserFcmToken(uid);
        });
      }
    } catch (e) {
      console.warn("[notificationSettings] save failed:", e);
      Alert.alert("Error", "Could not save your preference. Try again.");
    } finally {
      setSavingKey(null);
    }
  };

  const busy = loading || savingKey !== null;

  return (
    <SafeAreaView style={styles.safe}>
      <AppHeader title="Settings" showBack />

      {!uid ? (
        <View style={styles.centered}>
          <Text style={styles.hint}>
            Sign in to manage notification preferences.
          </Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          {loading ? (
            <View style={styles.loadingRow}>
              <ActivityIndicator color={colors.primary} />
              <Text style={styles.loadingText}>Loading preferences…</Text>
            </View>
          ) : null}

          <LocationSettingsScreen />

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>This device</Text>
            <Text style={styles.syncHint}>
              Saved to your account. Turning a category off hides those alerts;
              turning it on again only shows new ones.
            </Text>

            <ToggleRow
              label={DEVICE_TOGGLE.label}
              description={DEVICE_TOGGLE.description}
              value={settings.pushNotification}
              disabled={busy}
              onValueChange={(v) => void persist(DEVICE_TOGGLE.key, v)}
            />
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Notification categories</Text>

            {CATEGORY_TOGGLES.map((row) => (
              <ToggleRow
                key={row.key}
                label={row.label}
                description={row.description}
                value={settings[row.key]}
                disabled={busy || !settings.pushNotification}
                onValueChange={(v) => void persist(row.key, v)}
              />
            ))}

            {!settings.pushNotification ? (
              <Text style={styles.disabledHint}>
                Turn on alerts on this device to manage categories.
              </Text>
            ) : null}
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: "#ffffff",
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 40,
    gap: 28,
  },
  centered: {
    flex: 1,
    padding: 24,
    justifyContent: "center",
  },
  hint: {
    fontSize: 15,
    color: colors.darkGrey,
    textAlign: "center",
  },
  loadingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 8,
  },
  loadingText: {
    fontSize: 14,
    color: colors.darkGrey,
  },
  section: {
    gap: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: colors.textOnSecondary,
    marginBottom: 4,
  },
  syncHint: {
    fontSize: 13,
    color: "#666",
    marginBottom: 4,
    lineHeight: 18,
  },
  disabledHint: {
    fontSize: 13,
    color: "#888",
    fontStyle: "italic",
    marginTop: 4,
  },
  rowCard: {
    minHeight: 58,
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  labelBlock: {
    flex: 1,
    paddingRight: 12,
  },
  rowLabel: {
    fontSize: 15,
    fontWeight: "600",
    color: colors.textOnSecondary,
  },
  rowDescription: {
    fontSize: 12,
    color: "#666",
    marginTop: 4,
    lineHeight: 17,
  },
});

const Lstyles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#ffffff" },
  section: { gap: 12 },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: colors.textOnSecondary,
  },
  rowCard: {
    minHeight: 80,
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    elevation: 2,
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
  },
  labelContainer: { flex: 1, paddingRight: 10 },
  rowLabel: { fontSize: 16, fontWeight: "600", color: colors.textOnSecondary },
  subLabel: { fontSize: 13, color: "#666", marginTop: 4 },
  infoBox: {
    backgroundColor: "#F8F9FA",
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E9ECEF",
  },
  infoText: {
    fontSize: 13,
    color: colors.darkGrey,
    lineHeight: 20,
    textAlign: "left",
  },
});
