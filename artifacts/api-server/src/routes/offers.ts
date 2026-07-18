import { Router } from "express";
import { z } from "zod";
import { db, offers, serviceRequests, businesses, jobs, users, payments } from "@workspace/db";
import { eq, and, ne } from "drizzle-orm";
import { requireAuth, requireRole } from "../middleware/requireAuth";
import { createNotification } from "../lib/notifications";

const router = Router();

const CreateOfferSchema = z.object({
  price: z.number().positive(),
  etaMinutes: z.number().int().positive(),
  message: z.string().min(1),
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
    const [serviceRequest] = await db
      .select()
      .from(serviceRequests)
      .where(eq(serviceRequests.id, requestId))
      .limit(1);

    if (!serviceRequest) {
      res.status(404).json({ error: "Request not found" });
      return;
    }

    if (serviceRequest.status !== "open" && serviceRequest.status !== "receiving_offers") {
      res.status(409).json({ error: "Request is no longer accepting offers" });
      return;
    }

    const [business] = await db
      .select()
      .from(businesses)
      .where(eq(businesses.ownerId, req.user!.id))
      .limit(1);

    if (!business) {
      res.status(404).json({ error: "Business profile not found. Please create your business first." });
      return;
    }

    if (business.ownerId === serviceRequest.customerId) {
      res.status(403).json({ error: "You cannot submit an offer for your own request." });
      return;
    }

    const existingOffer = await db
      .select()
      .from(offers)
      .where(and(eq(offers.requestId, requestId), eq(offers.businessId, business.id)))
      .limit(1);

    if (existingOffer.length > 0) {
      res.status(409).json({ error: "You have already submitted an offer for this request" });
      return;
    }

    const [inserted] = await db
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

    if (serviceRequest.status === "open") {
      await db
        .update(serviceRequests)
        .set({ status: "receiving_offers" })
        .where(eq(serviceRequests.id, requestId));
    }

    await createNotification(
      serviceRequest.customerId,
      "new_offer",
      "New offer received",
      `${business.name} offered ${parsed.data.currency} ${parsed.data.price} for your service request.`,
      { requestId: requestId.toString(), offerId: inserted!.id.toString() }
    );

    res.status(201).json(await formatOffer(inserted!, business.name));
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
    const [offer] = await db.select().from(offers).where(eq(offers.id, offerId)).limit(1);
    if (!offer) {
      res.status(404).json({ error: "Offer not found" });
      return;
    }

    const [serviceRequest] = await db
      .select()
      .from(serviceRequests)
      .where(eq(serviceRequests.id, offer.requestId))
      .limit(1);

    if (!serviceRequest) {
      res.status(404).json({ error: "Request not found" });
      return;
    }

    if (serviceRequest.customerId !== req.user!.id) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }

    if (offer.status !== "pending") {
      res.status(409).json({ error: "Offer is no longer available" });
      return;
    }

    await db
      .update(offers)
      .set({ status: "accepted" })
      .where(eq(offers.id, offerId));

    await db
      .update(offers)
      .set({ status: "rejected" })
      .where(and(eq(offers.requestId, offer.requestId), ne(offers.id, offerId), eq(offers.status, "pending")));

    await db
      .update(serviceRequests)
      .set({ status: "accepted" })
      .where(eq(serviceRequests.id, offer.requestId));

    const [createdJob] = await db
      .insert(jobs)
      .values({
        requestId: offer.requestId,
        offerId: offerId,
        customerId: serviceRequest.customerId,
        businessId: offer.businessId,
        status: "waiting",
      })
      .returning();

    await db
      .insert(payments)
      .values({
        jobId: createdJob!.id,
        amount: offer.price,
        currency: offer.currency,
        status: "pending",
      });

    const [customer] = await db.select().from(users).where(eq(users.id, serviceRequest.customerId)).limit(1);
    const [business] = await db.select().from(businesses).where(eq(businesses.id, offer.businessId)).limit(1);

    await createNotification(
      business!.ownerId,
      "offer_accepted",
      "Offer accepted!",
      `${customer?.name ?? "A customer"} accepted your offer. Head to your jobs to get started.`,
      { jobId: createdJob!.id.toString(), requestId: offer.requestId.toString() }
    );

    res.json({
      job: {
        id: createdJob!.id.toString(),
        requestId: createdJob!.requestId.toString(),
        offerId: createdJob!.offerId.toString(),
        customerId: createdJob!.customerId.toString(),
        businessId: createdJob!.businessId.toString(),
        customerName: customer?.name ?? "Customer",
        businessName: business?.name ?? "Business",
        title: serviceRequest.summary ?? serviceRequest.description,
        category: serviceRequest.category,
        price: offer.price,
        currency: offer.currency,
        status: "pending",
        isPaid: false,
        createdAt: createdJob!.createdAt.toISOString(),
        updatedAt: createdJob!.updatedAt.toISOString(),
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
    const [offer] = await db.select().from(offers).where(eq(offers.id, offerId)).limit(1);
    if (!offer) {
      res.status(404).json({ error: "Offer not found" });
      return;
    }

    const [serviceRequest] = await db
      .select()
      .from(serviceRequests)
      .where(eq(serviceRequests.id, offer.requestId))
      .limit(1);

    if (!serviceRequest || serviceRequest.customerId !== req.user!.id) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }

    await db.update(offers).set({ status: "rejected" }).where(eq(offers.id, offerId));

    res.json({ ok: true });
  } catch (err) {
    req.log.error({ err }, "Failed to reject offer");
    res.status(500).json({ error: "Failed to reject offer" });
  }
});

export default router;
