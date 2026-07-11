import { Router } from "express";
import { z } from "zod";
<<<<<<< HEAD
import { db } from "@workspace/db";
import { businesses } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAuth } from "../middleware/requireAuth";
=======
import { db, businesses, serviceRequests, offers } from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";
import { requireAuth, requireRole } from "../middleware/requireAuth";
>>>>>>> 61b1713 (Task #2: Replace AsyncStorage mock data with real API-backed flows)

const router = Router();

const CreateBusinessSchema = z.object({
<<<<<<< HEAD
  name: z.string().min(2),
  description: z.string().min(10),
  phone: z.string().min(1),
  email: z.string().email().optional(),
  categories: z.array(z.string()).min(1),
  serviceRadiusKm: z.number().min(1).max(200).default(10),
  city: z.string().min(1),
  country: z.string().min(1),
  currency: z.string().default("USD"),
  contactInfo: z.record(z.string()).optional(),
  workingHours: z.record(z.string()).optional(),
=======
  name: z.string().min(1),
  description: z.string().optional(),
  categories: z.array(z.string()).default([]),
  serviceRadiusKm: z.number().positive().default(10),
  lat: z.number().optional(),
  lng: z.number().optional(),
>>>>>>> 61b1713 (Task #2: Replace AsyncStorage mock data with real API-backed flows)
});

const UpdateBusinessSchema = CreateBusinessSchema.partial();

<<<<<<< HEAD
router.post("/businesses", requireAuth, async (req, res) => {
  const parsed = CreateBusinessSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request", details: parsed.error.issues });
    return;
  }

  const existing = await db
    .select({ id: businesses.id })
    .from(businesses)
    .where(eq(businesses.ownerId, req.user!.id))
    .limit(1);

  if (existing.length > 0) {
    res.status(409).json({ error: "You already have a business profile" });
    return;
  }

  const { name, description, phone, email, categories, serviceRadiusKm, city, country, currency, contactInfo, workingHours } = parsed.data;

  const contactInfoFull: Record<string, string> = {
    phone,
    city,
    country,
    currency,
    ...(email ? { email } : {}),
    ...(contactInfo ?? {}),
  };

  const [business] = await db
    .insert(businesses)
    .values({
      ownerId: req.user!.id,
      name,
      description,
      categories,
      serviceRadiusKm,
      contactInfo: contactInfoFull,
      workingHours: workingHours ?? {},
    })
    .returning();

  res.status(201).json({ business });
});

router.get("/businesses/mine", requireAuth, async (req, res) => {
  const [business] = await db
    .select()
    .from(businesses)
    .where(eq(businesses.ownerId, req.user!.id))
    .limit(1);

  if (!business) {
    res.status(404).json({ error: "No business profile found" });
    return;
  }

  res.json({ business });
});

router.patch("/businesses/mine", requireAuth, async (req, res) => {
  const parsed = UpdateBusinessSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request", details: parsed.error.issues });
    return;
  }

  const [existing] = await db
    .select({ id: businesses.id })
    .from(businesses)
    .where(eq(businesses.ownerId, req.user!.id))
    .limit(1);

  if (!existing) {
    res.status(404).json({ error: "No business profile found" });
    return;
  }

  const data = parsed.data;
  const updateData: Record<string, unknown> = {};
  if (data.name !== undefined) updateData.name = data.name;
  if (data.description !== undefined) updateData.description = data.description;
  if (data.categories !== undefined) updateData.categories = data.categories;
  if (data.serviceRadiusKm !== undefined) updateData.serviceRadiusKm = data.serviceRadiusKm;
  if (data.workingHours !== undefined) updateData.workingHours = data.workingHours;

  const contactUpdate: Record<string, string> = {};
  if (data.phone) contactUpdate.phone = data.phone;
  if (data.email) contactUpdate.email = data.email;
  if (data.city) contactUpdate.city = data.city;
  if (data.country) contactUpdate.country = data.country;
  if (data.currency) contactUpdate.currency = data.currency;
  if (Object.keys(contactUpdate).length > 0) updateData.contactInfo = contactUpdate;

  const [updated] = await db
    .update(businesses)
    .set(updateData as any)
    .where(eq(businesses.id, existing.id))
    .returning();

  res.json({ business: updated });
=======
function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function formatBusiness(b: typeof businesses.$inferSelect) {
  return {
    id: b.id.toString(),
    ownerId: b.ownerId.toString(),
    name: b.name,
    description: b.description ?? "",
    categories: b.categories,
    serviceRadiusKm: b.serviceRadiusKm,
    lat: b.lat,
    lng: b.lng,
    createdAt: b.createdAt.toISOString(),
  };
}

router.get("/businesses/me", requireAuth, requireRole("business"), async (req, res) => {
  try {
    const [business] = await db
      .select()
      .from(businesses)
      .where(eq(businesses.ownerId, req.user!.id))
      .limit(1);

    if (!business) {
      res.status(404).json({ error: "Business not found" });
      return;
    }

    res.json(formatBusiness(business));
  } catch (err) {
    req.log.error({ err }, "Failed to fetch business");
    res.status(500).json({ error: "Failed to fetch business" });
  }
});

router.post("/businesses/me", requireAuth, requireRole("business"), async (req, res) => {
  const parsed = CreateBusinessSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid business data", details: parsed.error.issues });
    return;
  }

  try {
    const existing = await db
      .select()
      .from(businesses)
      .where(eq(businesses.ownerId, req.user!.id))
      .limit(1);

    if (existing.length > 0) {
      res.status(409).json({ error: "Business profile already exists" });
      return;
    }

    const [inserted] = await db
      .insert(businesses)
      .values({
        ownerId: req.user!.id,
        name: parsed.data.name,
        description: parsed.data.description ?? null,
        categories: parsed.data.categories,
        serviceRadiusKm: parsed.data.serviceRadiusKm,
        lat: parsed.data.lat ?? null,
        lng: parsed.data.lng ?? null,
      })
      .returning();

    res.status(201).json(formatBusiness(inserted!));
  } catch (err) {
    req.log.error({ err }, "Failed to create business");
    res.status(500).json({ error: "Failed to create business" });
  }
});

router.patch("/businesses/me", requireAuth, requireRole("business"), async (req, res) => {
  const parsed = UpdateBusinessSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid business data", details: parsed.error.issues });
    return;
  }

  try {
    const [existing] = await db
      .select()
      .from(businesses)
      .where(eq(businesses.ownerId, req.user!.id))
      .limit(1);

    if (!existing) {
      res.status(404).json({ error: "Business not found" });
      return;
    }

    const updates: Partial<typeof businesses.$inferInsert> = {};
    if (parsed.data.name !== undefined) updates.name = parsed.data.name;
    if (parsed.data.description !== undefined) updates.description = parsed.data.description;
    if (parsed.data.categories !== undefined) updates.categories = parsed.data.categories;
    if (parsed.data.serviceRadiusKm !== undefined) updates.serviceRadiusKm = parsed.data.serviceRadiusKm;
    if (parsed.data.lat !== undefined) updates.lat = parsed.data.lat;
    if (parsed.data.lng !== undefined) updates.lng = parsed.data.lng;

    const [updated] = await db
      .update(businesses)
      .set(updates)
      .where(eq(businesses.ownerId, req.user!.id))
      .returning();

    res.json(formatBusiness(updated!));
  } catch (err) {
    req.log.error({ err }, "Failed to update business");
    res.status(500).json({ error: "Failed to update business" });
  }
});

router.get("/businesses/me/requests", requireAuth, requireRole("business"), async (req, res) => {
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

    const category = req.query.category as string | undefined;

    const allOpen = await db
      .select()
      .from(serviceRequests)
      .where(
        and(
          eq(serviceRequests.status, "open"),
        )
      )
      .orderBy(desc(serviceRequests.createdAt));

    const alsoReceiving = await db
      .select()
      .from(serviceRequests)
      .where(eq(serviceRequests.status, "receiving_offers"))
      .orderBy(desc(serviceRequests.createdAt));

    const allRequests = [...allOpen, ...alsoReceiving];

    const alreadyOffered = await db
      .select({ requestId: offers.requestId })
      .from(offers)
      .where(eq(offers.businessId, business.id));

    const offeredIds = new Set(alreadyOffered.map((o) => o.requestId));

    let filtered = allRequests.filter((r) => !offeredIds.has(r.id));

    if (category) {
      filtered = filtered.filter((r) =>
        r.category.toLowerCase().includes(category.toLowerCase())
      );
    }

    if (business.categories.length > 0) {
      filtered = filtered.filter((r) => {
        return business.categories.some(
          (cat) =>
            r.category.toLowerCase().includes(cat.toLowerCase()) ||
            cat.toLowerCase().includes(r.category.toLowerCase())
        );
      });
    }

    if (business.lat && business.lng) {
      filtered = filtered.filter((r) => {
        if (!r.lat || !r.lng) return true;
        const distKm = haversineKm(business.lat!, business.lng!, r.lat, r.lng);
        return distKm <= business.serviceRadiusKm;
      });
    }

    const offerCounts = await Promise.all(
      filtered.map(async (r) => {
        const cnt = await db
          .select({ offerId: offers.id })
          .from(offers)
          .where(eq(offers.requestId, r.id));
        return cnt.length;
      })
    );

    const formatted = filtered.map((r, i) => ({
      id: r.id.toString(),
      userMessage: r.description,
      serviceType: r.category,
      urgency: r.urgency,
      summary: r.summary ?? r.description,
      followUpQuestion: null,
      status: r.status === "open" ? "receiving_offers" : r.status,
      offers: [],
      offerCount: offerCounts[i] ?? 0,
      acceptedOfferId: null,
      createdAt: r.createdAt.toISOString(),
    }));

    res.json(formatted);
  } catch (err) {
    req.log.error({ err }, "Failed to fetch business request feed");
    res.status(500).json({ error: "Failed to fetch requests" });
  }
>>>>>>> 61b1713 (Task #2: Replace AsyncStorage mock data with real API-backed flows)
});

export default router;
