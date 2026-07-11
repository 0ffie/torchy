import { Router } from "express";
import { z } from "zod";
import { db } from "@workspace/db";
import { offers, serviceRequests, businesses, jobs } from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";
import { requireAuth } from "../middleware/requireAuth";

const router = Router();

const CreateOfferSchema = z.object({
  requestId: z.number().int().positive(),
  price: z.number().positive(),
  currency: z.string().default("USD"),
  etaMinutes: z.number().int().positive(),
  message: z.string().min(1),
  includedServices: z.array(z.string()).optional(),
});

router.post("/offers", requireAuth, async (req, res) => {
  const parsed = CreateOfferSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request", details: parsed.error.issues });
    return;
  }

  const [business] = await db
    .select({ id: businesses.id })
    .from(businesses)
    .where(eq(businesses.ownerId, req.user!.id))
    .limit(1);

  if (!business) {
    res.status(403).json({ error: "Business profile required" });
    return;
  }

  const [request] = await db
    .select({ id: serviceRequests.id, status: serviceRequests.status })
    .from(serviceRequests)
    .where(eq(serviceRequests.id, parsed.data.requestId))
    .limit(1);

  if (!request || !["open", "receiving_offers"].includes(request.status)) {
    res.status(400).json({ error: "Request is not accepting offers" });
    return;
  }

  const [existing] = await db
    .select({ id: offers.id })
    .from(offers)
    .where(and(eq(offers.requestId, parsed.data.requestId), eq(offers.businessId, business.id)))
    .limit(1);

  if (existing) {
    res.status(409).json({ error: "You already sent an offer for this request" });
    return;
  }

  const [offer] = await db
    .insert(offers)
    .values({
      requestId: parsed.data.requestId,
      businessId: business.id,
      price: parsed.data.price,
      currency: parsed.data.currency,
      etaMinutes: parsed.data.etaMinutes,
      message: parsed.data.message,
      includedServices: parsed.data.includedServices ?? [],
      status: "pending",
    })
    .returning();

  await db
    .update(serviceRequests)
    .set({ status: "receiving_offers" })
    .where(and(eq(serviceRequests.id, parsed.data.requestId), eq(serviceRequests.status, "open")));

  res.status(201).json({ offer });
});

router.get("/offers/mine", requireAuth, async (req, res) => {
  const [business] = await db
    .select({ id: businesses.id })
    .from(businesses)
    .where(eq(businesses.ownerId, req.user!.id))
    .limit(1);

  if (!business) {
    res.status(403).json({ error: "Business profile required" });
    return;
  }

  const rows = await db
    .select()
    .from(offers)
    .where(eq(offers.businessId, business.id))
    .orderBy(desc(offers.createdAt));

  res.json({ offers: rows });
});

router.get("/offers/request/:requestId", requireAuth, async (req, res) => {
  const requestId = parseInt(req.params.requestId as string);

  const [request] = await db
    .select({ customerId: serviceRequests.customerId })
    .from(serviceRequests)
    .where(eq(serviceRequests.id, requestId))
    .limit(1);

  if (!request || request.customerId !== req.user!.id) {
    res.status(404).json({ error: "Request not found" });
    return;
  }

  const rows = await db
    .select({
      offer: offers,
      businessName: businesses.name,
    })
    .from(offers)
    .innerJoin(businesses, eq(offers.businessId, businesses.id))
    .where(eq(offers.requestId, requestId))
    .orderBy(offers.price);

  res.json({ offers: rows });
});

router.post("/offers/:id/accept", requireAuth, async (req, res) => {
  const offerId = parseInt(req.params.id as string);

  const [offer] = await db
    .select()
    .from(offers)
    .where(eq(offers.id, offerId))
    .limit(1);

  if (!offer || offer.status !== "pending") {
    res.status(404).json({ error: "Offer not found or already processed" });
    return;
  }

  const [request] = await db
    .select()
    .from(serviceRequests)
    .where(eq(serviceRequests.id, offer.requestId))
    .limit(1);

  if (!request || request.customerId !== req.user!.id) {
    res.status(403).json({ error: "Not authorized" });
    return;
  }

  await db
    .update(offers)
    .set({ status: "accepted" })
    .where(eq(offers.id, offerId));

  await db
    .update(offers)
    .set({ status: "rejected" })
    .where(and(eq(offers.requestId, offer.requestId), eq(offers.status, "pending")));

  await db
    .update(serviceRequests)
    .set({ status: "accepted" })
    .where(eq(serviceRequests.id, offer.requestId));

  const [job] = await db
    .insert(jobs)
    .values({
      requestId: offer.requestId,
      offerId: offer.id,
      customerId: request.customerId,
      businessId: offer.businessId,
    })
    .returning();

  res.json({ job });
});

export default router;
