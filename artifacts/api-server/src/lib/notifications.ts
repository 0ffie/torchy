import { inArray } from "drizzle-orm";
import { db, businesses, notifications } from "@workspace/db";

export type NotificationType =
  | "new_offer"
  | "offer_accepted"
  | "new_message"
  | "provider_arriving"
  | "job_completed"
  | "payment_received"
  | "job_update"
  | "offer_rejected"
  | "job_scheduled"
  | "cancellation_requested"
  | "cancellation_approved"
  | "cancellation_rejected"
  | "request_update";

/**
 * Inserts an in-app notification. With a dedupeKey, a second insert for the same
 * key is ignored. Returns the new row's id, or null if nothing was inserted.
 */
export async function insertNotification(
  userId: number,
  type: NotificationType,
  title: string,
  body: string,
  data?: Record<string, unknown>,
  dedupeKey?: string,
): Promise<number | null> {
  const [row] = await db
    .insert(notifications)
    .values({ userId, type, title, body, data, dedupeKey })
    .onConflictDoNothing({ target: notifications.dedupeKey })
    .returning({ id: notifications.id });
  return row?.id ?? null;
}

/**
 * In-app notification only. Push notifications are sent exclusively for job
 * status changes; see jobStatusNotifications.ts.
 */
export async function createNotification(
  userId: number,
  type: NotificationType,
  title: string,
  body: string,
  data?: Record<string, unknown>
): Promise<void> {
  try {
    await insertNotification(userId, type, title, body, data);
  } catch (_) {}
}

/** Notifies the owner of each business once, e.g. every provider who had an offer on a request. */
export async function notifyBusinessOwners(
  businessIds: number[],
  type: NotificationType,
  title: string,
  body: string,
  data?: Record<string, unknown>
): Promise<void> {
  if (businessIds.length === 0) return;
  try {
    const owners = await db
      .selectDistinct({ ownerId: businesses.ownerId })
      .from(businesses)
      .where(inArray(businesses.id, [...new Set(businessIds)]));
    await Promise.all(owners.map(({ ownerId }) => createNotification(ownerId, type, title, body, data)));
  } catch (_) {}
}
