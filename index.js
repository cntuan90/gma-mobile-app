import "react-native-gesture-handler";
import "@react-native-firebase/app";
import {
  getMessaging,
  setBackgroundMessageHandler,
} from "@react-native-firebase/messaging";
import { Platform } from "react-native";

setBackgroundMessageHandler(getMessaging(), async () => {
  // Notification payloads are displayed by the OS; data-only messages can be handled here if needed.
});

if (Platform.OS === "android") {
  void import("./src/services/foregroundPushDisplay").then(
    ({ configureForegroundPushDisplay }) => configureForegroundPushDisplay(),
  );
}

import "expo-router/entry";
