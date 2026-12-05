import { Platform } from "react-native";

// React Native Firebase requires a background handler to be registered before the
// app mounts so FCM messages received while the app is backgrounded or terminated
// can be processed headlessly. The OS displays job status notifications itself,
// so the handler has nothing to do. Skipped on web and where the native module is
// missing (e.g. Expo Go).
if (Platform.OS !== "web") {
  try {
    const messaging = require("@react-native-firebase/messaging");
    messaging.setBackgroundMessageHandler(messaging.getMessaging(), async () => {});
  } catch (_) {}
}

// require (not import) so the handler above is registered before the app entry runs.
require("expo-router/entry");
