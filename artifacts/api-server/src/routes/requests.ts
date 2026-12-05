import { Router } from "express";
import { z } from "zod";
import { db, serviceRequests, offers, businesses, jobs } from "@workspace/db";
import { eq, and, desc, inArray, gt } from "drizzle-orm";
import { requireAuth } from "../middleware/requireAuth";
import { expireOverdueRequests } from "../lib/requestLifecycle";
import { requestCustomerStatus } from "../lib/customerStatus";
import { notifyBusinessOwners } from "../lib/notifications";

const router = Router();

const CreateRequestSchema = z.object({
  description: z.string().min(1),
  category: z.string().min(1).default("General Service"),
  urgency: z.enum(["low", "medium", "high", "emergency"]).default("medium"),
  summary: z.string().optional(),
  lat: z.number().optional(),
  lng: z.number().optional(),
  locationLabel: z.string().optional(),
});

const UpdateRequestSchema = z.object({
  category: z.string().optional(),
  summary: z.string().optional(),
  urgency: z.enum(["low", "medium", "high", "emergency"]).optional(),
  status: z.literal("receiving_offers").optional(),
});

function mapDbStatus(dbStatus: string): string {
  switch (dbStatus) {
    case "open": return "receiving_offers";
    default: return dbStatus;
  }
}

async function formatRequest(req: typeof serviceRequests.$inferSelect, includeOffers = false) {
  let offerList: unknown[] = [];
  if (includeOffers) {
    const offerRows = await db
      .select({
        offer: offers,
        business: businesses,
      })
      .from(offers)
      .leftJoin(businesses, eq(offers.businessId, businesses.id))
      .where(eq(offers.requestId, req.id))
      .orderBy(desc(offers.createdAt));

    offerList = offerRows.map(({ offer, business }) => ({
      id: offer.id.toString(),
      businessId: offer.businessId.toString(),
      businessName: business?.name ?? "Unknown Business",
      price: offer.price,
      currency: offer.currency,
      etaMinutes: offer.etaMinutes,
      rating: 0,
      reviewCount: 0,
      message: offer.message,
      isVerified: false,
      services: offer.includedServices,
      status: offer.status,
      createdAt: offer.createdAt.toISOString(),
    }));
  }

  const offerStatuses = (
    await db.select({ status: offers.status }).from(offers).where(eq(offers.requestId, req.id))
  ).map((o) => o.status);
  const [job] = await db
    .select()
    .from(jobs)
    .where(eq(jobs.requestId, req.id))
    .orderBy(desc(jobs.createdAt))
    .limit(1);

  return {
    id: req.id.toString(),
    userMessage: req.description,
    serviceType: req.category,
    urgency: req.urgency,
    summary: req.summary ?? req.description,
    followUpQuestion: null,
    status: mapDbStatus(req.status),
    displayStatus: requestCustomerStatus(req, offerStatuses, job ?? null),
    jobId: job?.id.toString() ?? null,
    offers: offerList,
    acceptedOfferId: null as string | null,
    expiresAt: req.expiresAt.toISOString(),
    cancelledAt: req.cancelledAt?.toISOString() ?? null,
    createdAt: req.createdAt.toISOString(),
  };
}

router.post("/requests", requireAuth, async (req, res) => {
  const parsed = CreateRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request body", details: parsed.error.issues });
    return;
  }

  const { description, category, urgency, summary, lat, lng, locationLabel } = parsed.data;

  try {
    const [inserted] = await db
      .insert(serviceRequests)
      .values({
        customerId: req.user!.id,
        description,
        category,
        urgency,
        summary: summary ?? null,
        lat: lat ?? null,
        lng: lng ?? null,
        locationLabel: locationLabel ?? null,
        status: "open",
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      })
      .returning();

    res.status(201).json(await formatRequest(inserted!));
  } catch (err) {
    req.log.error({ err }, "Failed to create request");
    res.status(500).json({ error: "Failed to create request" });
  }
});

router.get("/requests", requireAuth, async (req, res) => {
  try {
    await expireOverdueRequests();
    const rows = await db
      .select()
      .from(serviceRequests)
      .where(eq(serviceRequests.customerId, req.user!.id))
      .orderBy(desc(serviceRequests.createdAt));

    const formatted = await Promise.all(rows.map((r) => formatRequest(r, true)));

    const withAccepted = await Promise.all(
      formatted.map(async (r, i) => {
        const row = rows[i]!;
        const acceptedRow = await db
          .select()
          .from(offers)
          .where(and(eq(offers.requestId, row.id), eq(offers.status, "accepted")))
          .limit(1);
        return {
          ...r,
          acceptedOfferId: acceptedRow[0]?.id.toString() ?? null,
        };
      })
    );

    res.json(withAccepted);
  } catch (err) {
    req.log.error({ err }, "Failed to fetch requests");
    res.status(500).json({ error: "Failed to fetch requests" });
  }
});

router.get("/requests/:id", requireAuth, async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid request ID" });
    return;
  }

  try {
    await expireOverdueRequests(id);
    const [row] = await db.select().from(serviceRequests).where(eq(serviceRequests.id, id)).limit(1);
    if (!row) {
      res.status(404).json({ error: "Request not found" });
      return;
    }

    if (row.customerId !== req.user!.id) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }

    const formatted = await formatRequest(row, true);
    const acceptedRow = await db
      .select()
      .from(offers)
      .where(and(eq(offers.requestId, id), eq(offers.status, "accepted")))
      .limit(1);

    res.json({ ...formatted, acceptedOfferId: acceptedRow[0]?.id.toString() ?? null });
  } catch (err) {
    req.log.error({ err }, "Failed to fetch request");
    res.status(500).json({ error: "Failed to fetch request" });
  }
});

router.patch("/requests/:id", requireAuth, async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid request ID" });
    return;
  }

  const parsed = UpdateRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request body" });
    return;
  }

  try {
    await expireOverdueRequests(id);
    const [existing] = await db.select().from(serviceRequests).where(eq(serviceRequests.id, id)).limit(1);
    if (!existing) {
      res.status(404).json({ error: "Request not found" });
      return;
    }
    if (existing.customerId !== req.user!.id) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }
    if (!["open", "receiving_offers"].includes(existing.status) || existing.expiresAt <= new Date()) {
      res.status(409).json({ error: "Request is no longer active", code: "REQUEST_UNAVAILABLE" });
      return;
    }

    const updates: Partial<typeof serviceRequests.$inferInsert> = {};
    if (parsed.data.category !== undefined) updates.category = parsed.data.category;
    if (parsed.data.summary !== undefined) updates.summary = parsed.data.summary;
    if (parsed.data.urgency !== undefined) updates.urgency = parsed.data.urgency;
    if (parsed.data.status !== undefined) updates.status = parsed.data.status;

    const [updated] = await db
      .update(serviceRequests)
      .set(updates)
      .where(and(
        eq(serviceRequests.id, id),
        eq(serviceRequests.customerId, req.user!.id),
        inArray(serviceRequests.status, ["open", "receiving_offers"]),
        gt(serviceRequests.expiresAt, new Date()),
      ))
      .returning();

    if (!updated) {
      res.status(409).json({ error: "Request is no longer active", code: "REQUEST_UNAVAILABLE" });
      return;
    }

    res.json(await formatRequest(updated!));
  } catch (err) {
    req.log.error({ err }, "Failed to update request");
    res.status(500).json({ error: "Failed to update request" });
  }
});

router.post("/requests/:id/cancel", requireAuth, async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid request ID" });
    return;
  }

  try {
    await expireOverdueRequests(id);
    const cancelled = await db.transaction(async (tx) => {
      const now = new Date();
      const [updated] = await tx
        .update(serviceRequests)
        .set({ status: "cancelled", cancelledAt: now })
        .where(and(
          eq(serviceRequests.id, id),
          eq(serviceRequests.customerId, req.user!.id),
          inArray(serviceRequests.status, ["open", "receiving_offers"]),
          gt(serviceRequests.expiresAt, now),
        ))
        .returning();

      if (!updated) return null;

      const cancelledOffers = await tx
        .update(offers)
        .set({ status: "cancelled" })
        .where(and(eq(offers.requestId, id), eq(offers.status, "pending")))
        .returning({ businessId: offers.businessId });

      return { ...updated, cancelledOffers };
    });

    if (!cancelled) {
      const [existing] = await db
        .select({ customerId: serviceRequests.customerId })
        .from(serviceRequests)
        .where(eq(serviceRequests.id, id))
        .limit(1);
      if (!existing) {
        res.status(404).json({ error: "Request not found" });
      } else if (existing.customerId !== req.user!.id) {
        res.status(403).json({ error: "Forbidden" });
      } else {
        res.status(409).json({ error: "Request can no longer be cancelled", code: "REQUEST_UNAVAILABLE" });
      }
      return;
    }

    const { cancelledOffers, ...cancelledRequest } = cancelled;
    await notifyBusinessOwners(
      cancelledOffers.map((o) => o.businessId),
      "request_update",
      "Request cancelled",
      `The customer cancelled "${cancelledRequest.summary ?? cancelledRequest.category}". Your offer is no longer active.`,
      { requestId: id.toString() },
    );

    res.json(await formatRequest(cancelledRequest, true));
  } catch (err) {
    req.log.error({ err }, "Failed to cancel request");
    res.status(500).json({ error: "Failed to cancel request" });
  }
});

export default router;
