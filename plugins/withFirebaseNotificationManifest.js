const { withAndroidManifest, AndroidConfig } = require("@expo/config-plugins");

/**
 * Resolves manifest merge clash between expo-notifications and @react-native-firebase/messaging
 * for `com.google.firebase.messaging.default_notification_color`.
 */
function withFirebaseNotificationManifest(config) {
  return withAndroidManifest(config, (cfg) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(cfg.modResults);
    const metaData = app["meta-data"] ?? [];

    for (const item of metaData) {
      if (
        item.$?.["android:name"] ===
        "com.google.firebase.messaging.default_notification_color"
      ) {
        item.$["tools:replace"] = "android:resource";
      }
    }

    return cfg;
  });
}

module.exports = withFirebaseNotificationManifest;
