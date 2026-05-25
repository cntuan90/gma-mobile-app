import "dotenv/config";

export default ({ config }) => {
  return {
    ...config,
    android: {
      ...config.android,
      notification: {
        icon: "./assets/images/gma-in-app-white-logo.png",
        color: "#5E0A3D",
      },
    },
    plugins: [
      [
        "react-native-fbsdk-next",
        {
          appID: "2197146364354785",
          clientToken: process.env.FB_CLIENT_TOKEN,
          displayName: "GMA Connect",
          scheme: "fb2197146364354785",
        },
      ],
      "@react-native-firebase/app",
      "@react-native-firebase/messaging",
      [
        "expo-notifications",
        {
          icon: "./assets/images/gma-in-app-white-logo.png",
          color: "#5E0A3D",
          defaultChannel: "gma-default",
        },
      ],
      "./plugins/withFirebaseNotificationManifest.js",
      "expo-build-properties",
      "expo-video",
      "expo-web-browser",
      "react-native-iap",
      [
        "@stripe/stripe-react-native",
        {
          merchantIdentifier: process.env.EXPO_PUBLIC_STRIPE_MERCHANT_IDENTIFIER,
          enableGooglePay: true,
        },
      ],
    ],
  };
};
