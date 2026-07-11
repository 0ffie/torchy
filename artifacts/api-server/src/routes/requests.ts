import { Router } from "express";
import { z } from "zod";
import { db } from "@workspace/db";
import { serviceRequests, businesses, offers } from "@workspace/db";
import { eq, and, inArray, desc } from "drizzle-orm";
import { requireAuth } from "../middleware/requireAuth";

const router = Router();

const CreateRequestSchema = z.object({
  category: z.string().min(1),
  description: z.string().min(1),
  summary: z.string().optional(),
  urgency: z.enum(["low", "medium", "high", "emergency"]).default("medium"),
  locationLabel: z.string().optional(),
  lat: z.number().optional(),
  lng: z.number().optional(),
});

router.post("/requests", requireAuth, async (req, res) => {
  const parsed = CreateRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request", details: parsed.error.issues });
    return;
  }

  const [request] = await db
    .insert(serviceRequests)
    .values({
      customerId: req.user!.id,
      category: parsed.data.category,
      description: parsed.data.description,
      summary: parsed.data.summary ?? parsed.data.description,
      urgency: parsed.data.urgency,
      locationLabel: parsed.data.locationLabel,
      lat: parsed.data.lat,
      lng: parsed.data.lng,
      status: "open",
    })
    .returning();

  res.status(201).json({ request });
});

router.get("/requests/mine", requireAuth, async (req, res) => {
  const rows = await db
    .select()
    .from(serviceRequests)
    .where(eq(serviceRequests.customerId, req.user!.id))
    .orderBy(desc(serviceRequests.createdAt));

  res.json({ requests: rows });
});

router.get("/requests/available", requireAuth, async (req, res) => {
  const [business] = await db
    .select({ id: businesses.id, categories: businesses.categories })
    .from(businesses)
    .where(eq(businesses.ownerId, req.user!.id))
    .limit(1);

  if (!business) {
    res.status(403).json({ error: "Business profile required" });
    return;
  }

  const cats = (business.categories ?? []) as string[];
  let rows;
  if (cats.length > 0) {
    rows = await db
      .select()
      .from(serviceRequests)
      .where(and(
        inArray(serviceRequests.status, ["open", "receiving_offers"]),
        inArray(serviceRequests.category, cats)
      ))
      .orderBy(desc(serviceRequests.createdAt))
      .limit(50);
  } else {
    rows = await db
      .select()
      .from(serviceRequests)
      .where(inArray(serviceRequests.status, ["open", "receiving_offers"]))
      .orderBy(desc(serviceRequests.createdAt))
      .limit(50);
  }

  const alreadyOfferedOffers = await db
    .select({ requestId: offers.requestId })
    .from(offers)
    .where(eq(offers.businessId, business.id));
  const offeredRequestIds = new Set(alreadyOfferedOffers.map((o) => o.requestId));

  const available = rows.filter((r) => !offeredRequestIds.has(r.id));

  res.json({ requests: available });
});

router.patch("/requests/:id/status", requireAuth, async (req, res) => {
  const id = parseInt(req.params.id as string);
  const { status } = req.body as { status: string };
  const valid = ["open", "receiving_offers", "accepted", "in_progress", "completed", "cancelled"];
  if (!valid.includes(status)) {
    res.status(400).json({ error: "Invalid status" });
    return;
  }

  const [request] = await db
    .select()
    .from(serviceRequests)
    .where(eq(serviceRequests.id, id))
    .limit(1);

  if (!request || request.customerId !== req.user!.id) {
    res.status(404).json({ error: "Request not found" });
    return;
  }

  const [updated] = await db
    .update(serviceRequests)
    .set({ status: status as any })
    .where(eq(serviceRequests.id, id))
    .returning();

  res.json({ request: updated });
});

export default router;
