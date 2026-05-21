import { useAuth } from "@/hooks/useAuth";
import { db, doc } from "@/services/authService";
import {
  DEFAULT_NOTIFICATION_SETTINGS,
  mergeNotificationSettings,
  mergeNotificationSettingsSince,
  type NotificationSettings,
  type NotificationSettingsSince,
} from "@/types/notificationSettings";
import { onSnapshot } from "@react-native-firebase/firestore";
import { useEffect, useMemo, useState } from "react";

type State = {
  settings: NotificationSettings;
  settingsSince: NotificationSettingsSince;
  loading: boolean;
};

/**
 * @summary Subscribes to the signed-in user's notification toggles and re-enable timestamps.
 * @throws {never} Hook does not throw; errors fall back to defaults via snapshot error handler.
 * @Returns {State} `{ settings, settingsSince, loading }` for inbox and settings UI.
 */
export function useUserNotificationSettings(): State {
  const { user } = useAuth();
  const uid = user?.uid;

  const [settings, setSettings] = useState<NotificationSettings>({
    ...DEFAULT_NOTIFICATION_SETTINGS,
  });
  const [settingsSince, setSettingsSince] = useState<NotificationSettingsSince>(
    {},
  );
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!uid) {
      setSettings({ ...DEFAULT_NOTIFICATION_SETTINGS });
      setSettingsSince({});
      setLoading(false);
      return;
    }

    setLoading(true);
    const userRef = doc(db, "users", uid);
    const unsub = onSnapshot(
      userRef,
      (snap) => {
        const data = snap.exists()
          ? (snap.data() as Record<string, unknown>)
          : undefined;
        setSettings(mergeNotificationSettings(data?.notificationSettings));
        setSettingsSince(
          mergeNotificationSettingsSince(data?.notificationSettingsSince),
        );
        setLoading(false);
      },
      () => {
        setSettings({ ...DEFAULT_NOTIFICATION_SETTINGS });
        setSettingsSince({});
        setLoading(false);
      },
    );

    return () => unsub();
  }, [uid]);

  return useMemo(
    () => ({ settings, settingsSince, loading }),
    [settings, settingsSince, loading],
  );
}
