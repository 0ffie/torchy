import { useCallback, useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import { useRouter, useSegments } from "expo-router";
import { useAuth } from "@/context/AuthContext";
import { useNotifications } from "@/context/NotificationContext";
import { useBusiness } from "@/context/BusinessContext";
import { useTorchy } from "@/context/TorchyContext";
import { notificationRoute } from "@/lib/notificationRouting";
import {
  configurePushNotifications,
  loadMessaging,
  registerPushDevice,
  watchPushTokenRefresh,
} from "@/lib/pushNotifications";

type PushData = Record<string, unknown>;
type PendingTap = { type?: string; data: PushData };

// Routes the app reaches only after AuthGate has finished redirecting.
const SETTLED_SEGMENTS = new Set(["(tabs)", "business", "tracking", "offers", "chat", "notifications"]);

// One server notification can surface through FCM and expo-notifications; key on its id.
function pushKey(data: PushData, fallback: string | undefined): string | undefined {
  return typeof data.notificationId === "string" ? data.notificationId : fallback;
}

/**
 * Connects FCM job status push notifications to the app:
 * - registers the device's FCM token whenever a user is signed in, and on token refresh,
 * - foreground: shows the push as a local banner and refreshes notifications + jobs,
 * - background / terminated: opens the related job screen when the push is tapped.
 */
export function PushNotificationBridge() {
  const router = useRouter();
  const segments = useSegments();
  const { accessToken, user } = useAuth();
  const { refresh } = useNotifications();
  const { refreshJobs } = useBusiness();
  const { refreshRequests } = useTorchy();
  const pendingTap = useRef<PendingTap | null>(null);
  const [tapCount, setTapCount] = useState(0);
  const handledTaps = useRef(new Set<string>());
  const shownBanners = useRef(new Set<string>());

  // Pull the latest backend state so screens reflect the new job status.
  const syncLatest = useCallback(() => {
    void refresh();
    if (user?.role === "business") void refreshJobs();
    else void refreshRequests();
  }, [refresh, refreshJobs, refreshRequests, user?.role]);
  const syncRef = useRef(syncLatest);
  syncRef.current = syncLatest;

  useEffect(() => {
    if (!accessToken) return;
    let unsubscribe: (() => void) | null = null;
    let cancelled = false;
    void registerPushDevice(accessToken);
    void watchPushTokenRefresh(accessToken).then((stop) => {
      if (cancelled) stop();
      else unsubscribe = stop;
    });
    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [accessToken]);

  useEffect(() => {
    if (Platform.OS === "web" || !user) return;
    let cancelled = false;
    const unsubscribers: (() => void)[] = [];

    const queueTap = (data: PushData, fallbackId?: string) => {
      const key = pushKey(data, fallbackId);
      if (key) {
        if (handledTaps.current.has(key)) return;
        handledTaps.current.add(key);
      }
      pendingTap.current = { type: typeof data.type === "string" ? data.type : undefined, data };
      setTapCount((n) => n + 1);
      syncRef.current();
    };

    (async () => {
      const Notifications = await configurePushNotifications();
      if (!Notifications || cancelled) return;

      // Taps on foreground banners (and on iOS, remote pushes delivered via Expo's delegate).
      const tapSub = Notifications.addNotificationResponseReceivedListener((response) => {
        const content = response.notification.request.content;
        queueTap((content.data ?? {}) as PushData, response.notification.request.identifier);
      });
      unsubscribers.push(() => tapSub.remove());

      const last = await Notifications.getLastNotificationResponseAsync();
      if (last && !cancelled) {
        queueTap((last.notification.request.content.data ?? {}) as PushData, last.notification.request.identifier);
        await Notifications.clearLastNotificationResponseAsync().catch(() => {});
      }

      const fcm = await loadMessaging();
      if (!fcm || cancelled) return;
      const messaging = fcm.getMessaging();

      // Foreground: FCM does not display notification messages itself.
      unsubscribers.push(
        fcm.onMessage(messaging, async (message) => {
          const data = (message.data ?? {}) as PushData;
          syncRef.current();
          const key = pushKey(data, message.messageId);
          if (key) {
            if (shownBanners.current.has(key)) return;
            shownBanners.current.add(key);
          }
          if (!message.notification?.title) return;
          await Notifications.scheduleNotificationAsync({
            content: {
              title: message.notification.title,
              body: message.notification.body ?? "",
              data,
              sound: "default",
            },
            trigger: null,
          });
        }),
      );

      // Background: the user tapped the system notification.
      unsubscribers.push(
        fcm.onNotificationOpenedApp(messaging, (message) => {
          queueTap((message.data ?? {}) as PushData, message.messageId);
        }),
      );

      // Terminated: the app was launched by tapping the notification.
      const initial = await fcm.getInitialNotification(messaging);
      if (initial && !cancelled) queueTap((initial.data ?? {}) as PushData, initial.messageId);
    })();

    return () => {
      cancelled = true;
      unsubscribers.forEach((stop) => stop());
    };
  }, [user]);

  // Navigate only once AuthGate has settled, so its redirects cannot override the tap.
  useEffect(() => {
    const tap = pendingTap.current;
    if (!tap || !user || !SETTLED_SEGMENTS.has(segments[0] ?? "")) return;
    pendingTap.current = null;
    const route = notificationRoute(tap.type, tap.data, user.role);
    if (route) router.push(route);
  }, [tapCount, segments, user, router]);

  return null;
}
