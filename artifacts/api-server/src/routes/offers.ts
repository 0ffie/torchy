import { Router } from "express";
import { z } from "zod";
import { db, offers, serviceRequests, businesses, jobs, jobStatusHistory, users, payments } from "@workspace/db";
import { eq, and, ne, inArray, gt, sql } from "drizzle-orm";
import { requireAuth, requireRole } from "../middleware/requireAuth";
import { createNotification, notifyBusinessOwners } from "../lib/notifications";
import { expireOverdueRequests } from "../lib/requestLifecycle";
import { notifyJobStatusChange } from "../lib/jobStatusNotifications";

const router = Router();

const CreateOfferSchema = z.object({
  price: z.number().positive(),
  etaMinutes: z.number().int().positive(),
  // Optional in the app's offer form, so an empty message is valid.
  message: z.string().trim().max(1000).default(""),
  includedServices: z.array(z.string()).default([]),
  currency: z.string().default("USD"),
});

async function formatOffer(offer: typeof offers.$inferSelect, businessName: string) {
  return {
    id: offer.id.toString(),
    businessId: offer.businessId.toString(),
    businessName,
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
  };
}

router.post("/requests/:requestId/offers", requireAuth, requireRole("business"), async (req, res) => {
  const requestId = parseInt(req.params.requestId as string, 10);
  if (isNaN(requestId)) {
    res.status(400).json({ error: "Invalid request ID" });
    return;
  }

  const parsed = CreateOfferSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid offer data", details: parsed.error.issues });
    return;
  }

  try {
    await expireOverdueRequests(requestId);

    const [business] = await db
      .select()
      .from(businesses)
      .where(eq(businesses.ownerId, req.user!.id))
      .limit(1);

    if (!business) {
      res.status(404).json({ error: "Business profile not found. Please create your business first." });
      return;
    }

    const result = await db.transaction(async (tx) => {
      const [existingRequest] = await tx
        .select()
        .from(serviceRequests)
        .where(eq(serviceRequests.id, requestId))
        .limit(1);
      if (!existingRequest) return { kind: "not-found" as const };
      if (business.ownerId === existingRequest.customerId) return { kind: "forbidden" as const };

      const [serviceRequest] = await tx
        .update(serviceRequests)
        .set({ status: "receiving_offers" })
        .where(and(
          eq(serviceRequests.id, requestId),
          inArray(serviceRequests.status, ["open", "receiving_offers"]),
          gt(serviceRequests.expiresAt, new Date()),
        ))
        .returning();
      if (!serviceRequest) return { kind: "unavailable" as const };

      const existingOffer = await tx
        .select({ id: offers.id })
        .from(offers)
        .where(and(eq(offers.requestId, requestId), eq(offers.businessId, business.id)))
        .limit(1);
      if (existingOffer.length > 0) return { kind: "duplicate" as const };

      const [inserted] = await tx
        .insert(offers)
        .values({
          requestId,
          businessId: business.id,
          price: parsed.data.price,
          currency: parsed.data.currency,
          etaMinutes: parsed.data.etaMinutes,
          message: parsed.data.message,
          includedServices: parsed.data.includedServices,
          status: "pending",
        })
        .returning();

      return { kind: "created" as const, serviceRequest, inserted: inserted! };
    });

    if (result.kind === "not-found") {
      res.status(404).json({ error: "Request not found" });
      return;
    }
    if (result.kind === "forbidden") {
      res.status(403).json({ error: "You cannot submit an offer for your own request." });
      return;
    }
    if (result.kind === "unavailable") {
      res.status(409).json({ error: "Request is no longer accepting offers", code: "REQUEST_UNAVAILABLE" });
      return;
    }
    if (result.kind === "duplicate") {
      res.status(409).json({ error: "You have already submitted an offer for this request" });
      return;
    }

    await createNotification(
      result.serviceRequest.customerId,
      "new_offer",
      "New offer received",
      `${business.name} offered ${parsed.data.currency} ${parsed.data.price} for your service request.`,
      { requestId: requestId.toString(), offerId: result.inserted.id.toString() }
    );

    res.status(201).json(await formatOffer(result.inserted, business.name));
  } catch (err) {
    req.log.error({ err }, "Failed to create offer");
    res.status(500).json({ error: "Failed to submit offer" });
  }
});

router.get("/requests/:requestId/offers", requireAuth, async (req, res) => {
  const requestId = parseInt(req.params.requestId as string, 10);
  if (isNaN(requestId)) {
    res.status(400).json({ error: "Invalid request ID" });
    return;
  }

  try {
    await expireOverdueRequests(requestId);
    if (req.user!.role === "customer") {
      const [serviceRequest] = await db
        .select()
        .from(serviceRequests)
        .where(and(eq(serviceRequests.id, requestId), eq(serviceRequests.customerId, req.user!.id)))
        .limit(1);

      if (!serviceRequest) {
        res.status(404).json({ error: "Request not found" });
        return;
      }
    }

    const rows = await db
      .select({ offer: offers, business: businesses })
      .from(offers)
      .leftJoin(businesses, eq(offers.businessId, businesses.id))
      .where(eq(offers.requestId, requestId))
      .orderBy(offers.createdAt);

    const formatted = await Promise.all(
      rows.map(({ offer, business }) => formatOffer(offer, business?.name ?? "Unknown"))
    );
    res.json(formatted);
  } catch (err) {
    req.log.error({ err }, "Failed to fetch offers");
    res.status(500).json({ error: "Failed to fetch offers" });
  }
});

router.get("/businesses/me/offers", requireAuth, requireRole("business"), async (req, res) => {
  try {
    await expireOverdueRequests();
    const [business] = await db
      .select()
      .from(businesses)
      .where(eq(businesses.ownerId, req.user!.id))
      .limit(1);

    if (!business) {
      res.json([]);
      return;
    }

    const rows = await db
      .select()
      .from(offers)
      .where(eq(offers.businessId, business.id))
      .orderBy(offers.createdAt);

    const formatted = await Promise.all(rows.map((o) => formatOffer(o, business.name)));
    res.json(formatted);
  } catch (err) {
    req.log.error({ err }, "Failed to fetch business offers");
    res.status(500).json({ error: "Failed to fetch offers" });
  }
});

router.post("/offers/:id/accept", requireAuth, requireRole("customer"), async (req, res) => {
  const offerId = parseInt(req.params.id as string, 10);
  if (isNaN(offerId)) {
    res.status(400).json({ error: "Invalid offer ID" });
    return;
  }

  try {
    const [initialOffer] = await db.select().from(offers).where(eq(offers.id, offerId)).limit(1);
    if (!initialOffer) {
      res.status(404).json({ error: "Offer not found" });
      return;
    }
    await expireOverdueRequests(initialOffer.requestId);

    const result = await db.transaction(async (tx) => {
      const [offer] = await tx.select().from(offers).where(eq(offers.id, offerId)).limit(1);
      if (!offer) return { kind: "not-found" as const };
      if (offer.status !== "pending") return { kind: "unavailable" as const };

      const [existingRequest] = await tx
        .select()
        .from(serviceRequests)
        .where(eq(serviceRequests.id, offer.requestId))
        .limit(1);
      if (!existingRequest) return { kind: "request-not-found" as const };
      if (existingRequest.customerId !== req.user!.id) return { kind: "forbidden" as const };

      const [serviceRequest] = await tx
        .update(serviceRequests)
        .set({ status: "accepted" })
        .where(and(
          eq(serviceRequests.id, offer.requestId),
          eq(serviceRequests.customerId, req.user!.id),
          inArray(serviceRequests.status, ["open", "receiving_offers"]),
          gt(serviceRequests.expiresAt, new Date()),
        ))
        .returning();
      if (!serviceRequest) return { kind: "unavailable" as const };

      const [acceptedOffer] = await tx
        .update(offers)
        .set({ status: "accepted" })
        .where(and(eq(offers.id, offerId), eq(offers.status, "pending")))
        .returning();
      if (!acceptedOffer) throw new Error("Offer changed while accepting");

      const otherOffers = await tx
        .update(offers)
        .set({ status: "rejected" })
        .where(and(eq(offers.requestId, offer.requestId), ne(offers.id, offerId), eq(offers.status, "pending")))
        .returning({ businessId: offers.businessId });

      const [createdJob] = await tx
        .insert(jobs)
        .values({
          requestId: offer.requestId,
          offerId,
          customerId: serviceRequest.customerId,
          businessId: offer.businessId,
          status: "waiting",
        })
        .returning();

      await tx.insert(jobStatusHistory).values({ jobId: createdJob!.id, status: "waiting", note: "offer accepted" });

      await tx
        .insert(payments)
        .values({
          jobId: createdJob!.id,
          amount: offer.price,
          currency: offer.currency,
          status: "pending",
        });

      return { kind: "accepted" as const, offer, serviceRequest, createdJob: createdJob!, otherOffers };
    });

    if (result.kind === "not-found") {
      res.status(404).json({ error: "Offer not found" });
      return;
    }
    if (result.kind === "request-not-found") {
      res.status(404).json({ error: "Request not found" });
      return;
    }
    if (result.kind === "forbidden") {
      res.status(403).json({ error: "Forbidden" });
      return;
    }
    if (result.kind === "unavailable") {
      res.status(409).json({ error: "Offer is no longer available", code: "REQUEST_UNAVAILABLE" });
      return;
    }

    const { offer, serviceRequest, createdJob, otherOffers } = result;

    const [customer] = await db.select().from(users).where(eq(users.id, serviceRequest.customerId)).limit(1);
    const [business] = await db.select().from(businesses).where(eq(businesses.id, offer.businessId)).limit(1);

    await notifyJobStatusChange(createdJob, "pending");
    await notifyBusinessOwners(
      otherOffers.map((o) => o.businessId),
      "offer_rejected",
      "Offer not selected",
      "The customer chose another provider for this request.",
      { requestId: offer.requestId.toString() },
    );

    res.json({
      job: {
        id: createdJob.id.toString(),
        requestId: createdJob.requestId.toString(),
        offerId: createdJob.offerId.toString(),
        customerId: createdJob.customerId.toString(),
        businessId: createdJob.businessId.toString(),
        customerName: customer?.name ?? "Customer",
        businessName: business?.name ?? "Business",
        title: serviceRequest.summary ?? serviceRequest.description,
        category: serviceRequest.category,
        price: offer.price,
        currency: offer.currency,
        status: "pending",
        displayStatus: "accepted",
        cancellationStatus: createdJob.cancellationStatus,
        isPaid: false,
        createdAt: createdJob.createdAt.toISOString(),
        updatedAt: createdJob.updatedAt.toISOString(),
      },
      acceptedOfferId: offerId.toString(),
    });
  } catch (err) {
    req.log.error({ err }, "Failed to accept offer");
    res.status(500).json({ error: "Failed to accept offer" });
  }
});

router.post("/offers/:id/reject", requireAuth, requireRole("customer"), async (req, res) => {
  const offerId = parseInt(req.params.id as string, 10);
  if (isNaN(offerId)) {
    res.status(400).json({ error: "Invalid offer ID" });
    return;
  }

  try {
    const [initialOffer] = await db.select().from(offers).where(eq(offers.id, offerId)).limit(1);
    if (!initialOffer) {
      res.status(404).json({ error: "Offer not found" });
      return;
    }
    await expireOverdueRequests(initialOffer.requestId);

    const result = await db.transaction(async (tx) => {
      const [offer] = await tx.select().from(offers).where(eq(offers.id, offerId)).limit(1);
      if (!offer) return { kind: "not-found" as const };

      const [existingRequest] = await tx
        .select()
        .from(serviceRequests)
        .where(eq(serviceRequests.id, offer.requestId))
        .limit(1);
      if (!existingRequest) return { kind: "request-not-found" as const };
      if (existingRequest.customerId !== req.user!.id) return { kind: "forbidden" as const };

      const [lockedRequest] = await tx
        .update(serviceRequests)
        .set({ status: sql`${serviceRequests.status}` })
        .where(and(
          eq(serviceRequests.id, offer.requestId),
          eq(serviceRequests.customerId, req.user!.id),
          inArray(serviceRequests.status, ["open", "receiving_offers"]),
          gt(serviceRequests.expiresAt, new Date()),
        ))
        .returning({ id: serviceRequests.id });
      if (!lockedRequest) return { kind: "unavailable" as const };

      const [rejected] = await tx
        .update(offers)
        .set({ status: "rejected" })
        .where(and(eq(offers.id, offerId), eq(offers.status, "pending")))
        .returning({ id: offers.id });
      if (!rejected) return { kind: "unavailable" as const };

      // Only this offer is rejected; the request stays open to other providers.
      return { kind: "rejected" as const, offer };
    });

    if (result.kind === "not-found") {
      res.status(404).json({ error: "Offer not found" });
      return;
    }
    if (result.kind === "request-not-found") {
      res.status(404).json({ error: "Request not found" });
      return;
    }
    if (result.kind === "forbidden") {
      res.status(403).json({ error: "Forbidden" });
      return;
    }
    if (result.kind === "unavailable") {
      res.status(409).json({ error: "Offer is no longer available", code: "REQUEST_UNAVAILABLE" });
      return;
    }

    const [business] = await db.select().from(businesses).where(eq(businesses.id, result.offer.businessId)).limit(1);
    if (business) {
      await createNotification(
        business.ownerId,
        "offer_rejected",
        "Offer declined",
        "The customer declined your offer for this request.",
        { requestId: result.offer.requestId.toString(), offerId: offerId.toString() }
      );
    }

    res.json({ ok: true });
  } catch (err) {
    req.log.error({ err }, "Failed to reject offer");
    res.status(500).json({ error: "Failed to reject offer" });
  }
});

export default router;
