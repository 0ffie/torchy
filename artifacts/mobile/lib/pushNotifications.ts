import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { buildApiClient } from "@/lib/api";

export const PUSH_TOKEN_KEY = "torchy_push_token";

type NotificationsModule = typeof import("expo-notifications");
type MessagingModule = typeof import("@react-native-firebase/messaging");

// expo-notifications is loaded lazily so it never initialises during app startup.
// It handles permissions, the Android channel and foreground banners; FCM delivers.
let modulePromise: Promise<NotificationsModule> | null = null;
let configured = false;

export function loadNotifications(): Promise<NotificationsModule> {
  if (!modulePromise) modulePromise = import("expo-notifications");
  return modulePromise;
}

let messagingPromise: Promise<MessagingModule | null> | null = null;

/**
 * Loads React Native Firebase Messaging. Resolves to null on web and wherever the
 * native module is missing (e.g. Expo Go), so callers can skip FCM quietly.
 */
export function loadMessaging(): Promise<MessagingModule | null> {
  if (Platform.OS === "web") return Promise.resolve(null);
  if (!messagingPromise) {
    messagingPromise = import("@react-native-firebase/messaging")
      .then((mod) => {
        mod.getMessaging(); // Throws here if the native module is not linked.
        return mod;
      })
      .catch((err) => {
        if (__DEV__) console.warn("[PUSH] Firebase Messaging unavailable", err);
        return null;
      });
  }
  return messagingPromise;
}

/** Foreground presentation + Android channel. Safe to call repeatedly. */
export async function configurePushNotifications(): Promise<NotificationsModule | null> {
  if (Platform.OS === "web") return null;
  const Notifications = await loadNotifications();
  if (configured) return Notifications;

  // Remote (FCM) pushes are never presented by expo-notifications. In the foreground
  // PushNotificationBridge shows each one exactly once as a local banner instead.
  Notifications.setNotificationHandler({
    handleNotification: async (notification) => {
      const trigger = notification.request.trigger as { type?: string } | null;
      const show = trigger?.type !== "push";
      return {
        shouldShowBanner: show,
        shouldShowList: show,
        shouldPlaySound: show,
        shouldSetBadge: false,
      };
    },
  });

  if (Platform.OS === "android") {
    // Must match the channelId the server sends; must exist before a token is requested on Android 13+.
    await Notifications.setNotificationChannelAsync("default", {
      name: "Torchy updates",
      importance: Notifications.AndroidImportance.HIGH,
      sound: "default",
      vibrationPattern: [0, 250, 250, 250],
    });
  }

  configured = true;
  return Notifications;
}

async function saveToken(accessToken: string, token: string): Promise<void> {
  await buildApiClient(accessToken).post("/devices", {
    pushToken: token,
    platform: Platform.OS === "ios" ? "ios" : "android",
  });
  await AsyncStorage.setItem(PUSH_TOKEN_KEY, token);
}

/**
 * Registers this device's FCM registration token for the signed-in user. Never
 * prompts: it only registers when permission was already granted (onboarding or Settings).
 */
export async function registerPushDevice(accessToken: string): Promise<boolean> {
  if (Platform.OS === "web") return false;
  try {
    const Notifications = await configurePushNotifications();
    if (!Notifications) return false;

    const { status } = await Notifications.getPermissionsAsync();
    if (status !== "granted") return false;

    const fcm = await loadMessaging();
    if (!fcm) return false;
    const messaging = fcm.getMessaging();

    if (Platform.OS === "ios" && !fcm.isDeviceRegisteredForRemoteMessages(messaging)) {
      await fcm.registerDeviceForRemoteMessages(messaging);
    }

    const token = await fcm.getToken(messaging);
    if (!token) return false;
    await saveToken(accessToken, token);
    return true;
  } catch (err) {
    if (__DEV__) console.warn("[PUSH] registration failed", err);
    return false;
  }
}

/** Re-registers whenever FCM rotates this device's token. Returns an unsubscribe function. */
export async function watchPushTokenRefresh(accessToken: string): Promise<() => void> {
  const fcm = await loadMessaging();
  if (!fcm) return () => {};
  return fcm.onTokenRefresh(fcm.getMessaging(), (token) => {
    void saveToken(accessToken, token).catch((err) => {
      if (__DEV__) console.warn("[PUSH] token refresh registration failed", err);
    });
  });
}
