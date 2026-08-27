import { and, eq, inArray, lte } from "drizzle-orm";
import { db, offers, serviceRequests } from "@workspace/db";

const ACTIVE_REQUEST_STATUSES = ["open", "receiving_offers"] as const;

export function isActiveRequestStatus(status: string): boolean {
  return ACTIVE_REQUEST_STATUSES.includes(status as (typeof ACTIVE_REQUEST_STATUSES)[number]);
}

export function isRequestAvailable(
  request: Pick<typeof serviceRequests.$inferSelect, "status" | "expiresAt">,
  now = new Date(),
): boolean {
  return isActiveRequestStatus(request.status) && request.expiresAt.getTime() > now.getTime();
}

export async function expireOverdueRequests(requestId?: number): Promise<number[]> {
  const conditions = [
    inArray(serviceRequests.status, [...ACTIVE_REQUEST_STATUSES]),
    lte(serviceRequests.expiresAt, new Date()),
  ];
  if (requestId !== undefined) {
    conditions.push(eq(serviceRequests.id, requestId));
  }

  return db.transaction(async (tx) => {
    const expired = await tx
      .update(serviceRequests)
      .set({ status: "expired" })
      .where(and(...conditions))
      .returning({ id: serviceRequests.id });

    const expiredIds = expired.map((request) => request.id);
    if (expiredIds.length > 0) {
      await tx
        .update(offers)
        .set({ status: "expired" })
        .where(and(inArray(offers.requestId, expiredIds), eq(offers.status, "pending")));
    }

    return expiredIds;
  });
}