import { and, eq, inArray, lte } from "drizzle-orm";
import { db, offers, serviceRequests } from "@workspace/db";
import { requestCustomerStatus } from "./customerStatus";
import { createNotification, notifyBusinessOwners } from "./notifications";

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

  const { expired, expiredOffers, offerStatuses } = await db.transaction(async (tx) => {
    const expired = await tx
      .update(serviceRequests)
      .set({ status: "expired" })
      .where(and(...conditions))
      .returning();

    const expiredIds = expired.map((request) => request.id);
    if (expiredIds.length === 0) return { expired, expiredOffers: [], offerStatuses: [] };

    const expiredOffers = await tx
      .update(offers)
      .set({ status: "expired" })
      .where(and(inArray(offers.requestId, expiredIds), eq(offers.status, "pending")))
      .returning({ requestId: offers.requestId, businessId: offers.businessId });
    const offerStatuses = await tx
      .select({ requestId: offers.requestId, status: offers.status })
      .from(offers)
      .where(inArray(offers.requestId, expiredIds));

    return { expired, expiredOffers, offerStatuses };
  });

  // The guarded update above expires each request exactly once, so these notifications never repeat.
  for (const request of expired) {
    const label = request.summary ?? request.category;
    const statuses = offerStatuses.filter((o) => o.requestId === request.id).map((o) => o.status);
    const rejected = requestCustomerStatus(request, statuses, null) === "rejected";
    await createNotification(
      request.customerId,
      "request_update",
      rejected ? "Request rejected" : "Request expired",
      rejected
        ? `"${label}" has closed. None of the offers were accepted.`
        : `"${label}" expired before a provider was booked.`,
      { requestId: request.id.toString() },
    );
    await notifyBusinessOwners(
      expiredOffers.filter((o) => o.requestId === request.id).map((o) => o.businessId),
      "request_update",
      "Request expired",
      `"${label}" expired before the customer chose an offer. Your offer is no longer active.`,
      { requestId: request.id.toString() },
    );
  }

  return expired.map((request) => request.id);
}
