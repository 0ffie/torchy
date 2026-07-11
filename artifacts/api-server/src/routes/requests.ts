import { Router } from "express";
import { z } from "zod";
import { db, serviceRequests, offers, businesses } from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";
import { requireAuth, requireRole } from "../middleware/requireAuth";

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
  status: z.enum(["open", "receiving_offers", "accepted", "in_progress", "completed", "cancelled"]).optional(),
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
      createdAt: offer.createdAt.toISOString(),
    }));
  }

  return {
    id: req.id.toString(),
    userMessage: req.description,
    serviceType: req.category,
    urgency: req.urgency,
    summary: req.summary ?? req.description,
    followUpQuestion: null,
    status: mapDbStatus(req.status),
    offers: offerList,
    acceptedOfferId: null as string | null,
    createdAt: req.createdAt.toISOString(),
  };
}

router.post("/requests", requireAuth, requireRole("customer"), async (req, res) => {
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
      })
      .returning();

    res.status(201).json(await formatRequest(inserted!));
  } catch (err) {
    req.log.error({ err }, "Failed to create request");
    res.status(500).json({ error: "Failed to create request" });
  }
});

router.get("/requests", requireAuth, requireRole("customer"), async (req, res) => {
  try {
    const rows = await db
      .select()
      .from(serviceRequests)
      .where(eq(serviceRequests.customerId, req.user!.id))
      .orderBy(desc(serviceRequests.createdAt));

    const formatted = await Promise.all(rows.map((r) => formatRequest(r, true)));

    const withAccepted = await Promise.all(
      formatted.map(async (r, i) => {
        const row = rows[i]!;
        const acceptedOffer = (r.offers as { id: string }[]).find(
          (_o) => row.status === "accepted" || row.status === "in_progress" || row.status === "completed"
        );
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
    const [row] = await db.select().from(serviceRequests).where(eq(serviceRequests.id, id)).limit(1);
    if (!row) {
      res.status(404).json({ error: "Request not found" });
      return;
    }

    if (req.user!.role === "customer" && row.customerId !== req.user!.id) {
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

router.patch("/requests/:id", requireAuth, requireRole("customer"), async (req, res) => {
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
    const [existing] = await db.select().from(serviceRequests).where(eq(serviceRequests.id, id)).limit(1);
    if (!existing) {
      res.status(404).json({ error: "Request not found" });
      return;
    }
    if (existing.customerId !== req.user!.id) {
      res.status(403).json({ error: "Forbidden" });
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
      .where(eq(serviceRequests.id, id))
      .returning();

    res.json(await formatRequest(updated!));
  } catch (err) {
    req.log.error({ err }, "Failed to update request");
    res.status(500).json({ error: "Failed to update request" });
  }
});

export default router;
