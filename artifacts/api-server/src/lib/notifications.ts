import { db, notifications } from "@workspace/db";

type NotificationType =
  | "new_offer"
  | "offer_accepted"
  | "new_message"
  | "provider_arriving"
  | "job_completed"
  | "payment_received"
  | "job_update";

export async function createNotification(
  userId: number,
  type: NotificationType,
  title: string,
  body: string,
  data?: Record<string, unknown>
): Promise<void> {
  try {
    await db.insert(notifications).values({ userId, type, title, body, data });
  } catch (_) {}
}
