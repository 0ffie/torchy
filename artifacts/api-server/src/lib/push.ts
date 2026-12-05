import { and, eq, inArray } from "drizzle-orm";
import { db, pushDevices } from "@workspace/db";
import type { App } from "firebase-admin/app";
import type { Messaging } from "firebase-admin/messaging";
import { logger } from "./logger";

// Rows registered before the move to FCM hold Expo tokens, which FCM cannot deliver to.
const LEGACY_EXPO_TOKEN = /^Expo(nent)?PushToken\[.+\]$/;

// FCM errors that mean the token will never work again.
const DEAD_TOKEN_ERRORS = new Set([
  "messaging/registration-token-not-registered",
  "messaging/invalid-registration-token",
]);

let messagingPromise: Promise<Messaging | null> | null = null;

/**
 * Lazily initialises firebase-admin from the FIREBASE_SERVICE_ACCOUNT env var
 * (the service-account JSON). Returns null, once logged, when it is not configured.
 */
function getMessaging(): Promise<Messaging | null> {
  if (!messagingPromise) {
    messagingPromise = (async () => {
      const raw = process.env["FIREBASE_SERVICE_ACCOUNT"];
      if (!raw) {
        logger.warn("FIREBASE_SERVICE_ACCOUNT is not set; push notifications are disabled");
        return null;
      }
      try {
        const { cert, getApps, initializeApp } = await import("firebase-admin/app");
        const { getMessaging: messagingFor } = await import("firebase-admin/messaging");
        const app: App = getApps()[0] ?? initializeApp({ credential: cert(JSON.parse(raw)) });
        return messagingFor(app);
      } catch (err) {
        logger.error({ err }, "Failed to initialise Firebase Admin; push notifications are disabled");
        return null;
      }
    })();
  }
  return messagingPromise;
}

/**
 * Delivers a push notification through Firebase Cloud Messaging to every active
 * iOS/Android device of a user. `collapseKey` makes the OS replace, not stack, a
 * repeat of the same notification. Never throws.
 */
export async function sendPushToUser(
  userId: number,
  title: string,
  body: string,
  data: Record<string, string>,
  collapseKey: string,
): Promise<void> {
  try {
    const devices = await db
      .select({ pushToken: pushDevices.pushToken, platform: pushDevices.platform })
      .from(pushDevices)
      .where(and(eq(pushDevices.userId, userId), eq(pushDevices.isActive, true)));

    const tokens = devices
      .filter((d) => d.platform !== "web" && !LEGACY_EXPO_TOKEN.test(d.pushToken))
      .map((d) => d.pushToken);
    if (tokens.length === 0) return;

    const messaging = await getMessaging();
    if (!messaging) return;

    const response = await messaging.sendEachForMulticast({
      tokens,
      notification: { title, body },
      data,
      android: {
        priority: "high",
        notification: { channelId: "default", sound: "default", tag: collapseKey },
      },
      apns: {
        headers: { "apns-priority": "10", "apns-collapse-id": collapseKey },
        // contentAvailable lets React Native Firebase receive the message in the foreground on iOS.
        payload: { aps: { sound: "default", contentAvailable: true } },
      },
    });

    const dead: string[] = [];
    response.responses.forEach((result, i) => {
      if (result.success) return;
      const code = result.error?.code;
      if (code && DEAD_TOKEN_ERRORS.has(code)) dead.push(tokens[i]!);
      else logger.warn({ userId, code, message: result.error?.message }, "FCM delivery failed");
    });

    if (dead.length > 0) {
      await db
        .update(pushDevices)
        .set({ isActive: false, updatedAt: new Date() })
        .where(inArray(pushDevices.pushToken, dead));
    }
  } catch (err) {
    logger.warn({ err, userId }, "Failed to send push notification");
  }
}
