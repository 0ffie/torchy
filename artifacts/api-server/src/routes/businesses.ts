import { Router } from "express";
import { z } from "zod";
import { db, businesses, serviceRequests, offers, jobs, payments, chatConversations, chatMessages, users, notifications } from "@workspace/db";
import { eq, and, ne, desc, inArray, isNull, sum, count } from "drizzle-orm";
import { requireAuth, requireRole } from "../middleware/requireAuth";
import { openai } from "@workspace/integrations-openai-ai-server";

const router = Router();

const CreateBusinessSchema = z.object({
  name: z.string().min(1),
  description: z.string().min(30),
  tagline: z.string().optional(),
  yearsExperience: z.number().int().nonnegative().optional(),
  website: z.string().optional(),
  serviceArea: z.string().optional(),
  photosUrls: z.array(z.string()).optional(),
  categories: z.array(z.string()).default([]),
  serviceRadiusKm: z.number().positive().default(10),
  lat: z.number().optional(),
  lng: z.number().optional(),
  phone: z.string().optional(),
  email: z.string().email().optional(),
  city: z.string().optional(),
  country: z.string().optional(),
  isAvailable: z.boolean().optional(),
  currency: z.string().default("QAR"),
  workingHours: z.record(z.string()).optional(),
});

const UpdateBusinessSchema = CreateBusinessSchema.partial();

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
  const ci = (b.contactInfo ?? {}) as Record<string, string>;
  return {
    id: b.id.toString(),
    ownerId: b.ownerId.toString(),
    name: b.name,
    description: b.description ?? "",
    tagline: b.tagline ?? null,
    yearsExperience: b.yearsExperience ?? null,
    website: b.website ?? null,
    serviceArea: b.serviceArea ?? null,
    photosUrls: b.photosUrls ?? null,
    categories: b.categories,
    serviceRadiusKm: b.serviceRadiusKm,
    lat: b.lat,
    lng: b.lng,
    phone: b.phone ?? ci.phone ?? null,
    email: b.email ?? ci.email ?? null,
    city: b.city ?? ci.city ?? null,
    country: b.country ?? ci.country ?? null,
    currency: b.currency ?? "QAR",
    isAvailable: b.isAvailable ?? true,
    workingHours: b.workingHours ?? null,
    verificationStatus: "unverified" as const,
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
        tagline: parsed.data.tagline ?? null,
        yearsExperience: parsed.data.yearsExperience ?? null,
        website: parsed.data.website ?? null,
        serviceArea: parsed.data.serviceArea ?? null,
        photosUrls: parsed.data.photosUrls ?? null,
        categories: parsed.data.categories,
        serviceRadiusKm: parsed.data.serviceRadiusKm,
        lat: parsed.data.lat ?? null,
        lng: parsed.data.lng ?? null,
        phone: parsed.data.phone ?? null,
        email: parsed.data.email ?? null,
        city: parsed.data.city ?? null,
        country: parsed.data.country ?? null,
        currency: parsed.data.currency,
        isAvailable: parsed.data.isAvailable ?? true,
        workingHours: parsed.data.workingHours ?? null,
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
    if (parsed.data.tagline !== undefined) updates.tagline = parsed.data.tagline;
    if (parsed.data.yearsExperience !== undefined) updates.yearsExperience = parsed.data.yearsExperience;
    if (parsed.data.website !== undefined) updates.website = parsed.data.website;
    if (parsed.data.serviceArea !== undefined) updates.serviceArea = parsed.data.serviceArea;
    if (parsed.data.photosUrls !== undefined) updates.photosUrls = parsed.data.photosUrls;
    if (parsed.data.categories !== undefined) updates.categories = parsed.data.categories;
    if (parsed.data.serviceRadiusKm !== undefined) updates.serviceRadiusKm = parsed.data.serviceRadiusKm;
    if (parsed.data.lat !== undefined) updates.lat = parsed.data.lat;
    if (parsed.data.lng !== undefined) updates.lng = parsed.data.lng;
    if (parsed.data.phone !== undefined) updates.phone = parsed.data.phone;
    if (parsed.data.email !== undefined) updates.email = parsed.data.email;
    if (parsed.data.city !== undefined) updates.city = parsed.data.city;
    if (parsed.data.country !== undefined) updates.country = parsed.data.country;
    if (parsed.data.currency !== undefined) updates.currency = parsed.data.currency;
    if (parsed.data.isAvailable !== undefined) updates.isAvailable = parsed.data.isAvailable;
    if (parsed.data.workingHours !== undefined) updates.workingHours = parsed.data.workingHours;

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

router.get("/businesses/me/stats", requireAuth, requireRole("business"), async (req, res) => {
  try {
    const [business] = await db
      .select()
      .from(businesses)
      .where(eq(businesses.ownerId, req.user!.id))
      .limit(1);

    if (!business) {
      res.json({ activeJobs: 0, pendingRequests: 0, totalEarnings: 0, currency: "QAR", unreadMessages: 0 });
      return;
    }

    const allBusinessJobs = await db
      .select()
      .from(jobs)
      .where(eq(jobs.businessId, business.id));

    const activeJobs = allBusinessJobs.filter(
      (j) => !["completed", "cancelled"].includes(j.status)
    ).length;

    const allOpen = await db
      .select({ id: serviceRequests.id })
      .from(serviceRequests)
      .where(and(eq(serviceRequests.status, "open")));

    const alsoReceiving = await db
      .select({ id: serviceRequests.id })
      .from(serviceRequests)
      .where(eq(serviceRequests.status, "receiving_offers"));

    const allOpenRequests = [...allOpen, ...alsoReceiving];

    const alreadyOffered = await db
      .select({ requestId: offers.requestId })
      .from(offers)
      .where(eq(offers.businessId, business.id));
    const offeredIds = new Set(alreadyOffered.map((o) => o.requestId));

    const pendingRequests = allOpenRequests.filter((r) => !offeredIds.has(r.id));

    const completedJobs = allBusinessJobs.filter((j) => j.status === "completed");
    let totalEarnings = 0;

    if (completedJobs.length > 0) {
      const completedOfferIds = completedJobs.map((j) => j.offerId);
      const completedOffers = await db
        .select({ id: offers.id, price: offers.price })
        .from(offers)
        .where(inArray(offers.id, completedOfferIds));
      totalEarnings = completedOffers.reduce((sum, o) => sum + o.price, 0);
    }

    const businessConversations = await db
      .select({ id: chatConversations.id })
      .from(chatConversations)
      .where(eq(chatConversations.businessId, business.id));

    let unreadMessages = 0;
    if (businessConversations.length > 0) {
      const convIds = businessConversations.map((c) => c.id);
      const unreadRows = await db
        .select({ id: chatMessages.id })
        .from(chatMessages)
        .where(and(
          inArray(chatMessages.conversationId, convIds),
          eq(chatMessages.senderRole, "customer"),
          isNull(chatMessages.readAt),
        ));
      unreadMessages = unreadRows.length;
    }

    res.json({
      activeJobs,
      pendingRequests: pendingRequests.length,
      totalEarnings,
      currency: business.currency ?? "QAR",
      unreadMessages,
    });
  } catch (err) {
    req.log.error({ err }, "Failed to fetch business stats");
    res.status(500).json({ error: "Failed to fetch stats" });
  }
});

router.get("/businesses/me/earnings", requireAuth, requireRole("business"), async (req, res) => {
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

    const completedJobs = await db
      .select()
      .from(jobs)
      .where(and(eq(jobs.businessId, business.id), eq(jobs.status, "completed")))
      .orderBy(desc(jobs.updatedAt));

    if (completedJobs.length === 0) {
      res.json([]);
      return;
    }

    const result = await Promise.all(
      completedJobs.map(async (job) => {
        const [offer] = await db.select().from(offers).where(eq(offers.id, job.offerId)).limit(1);
        const [customer] = await db.select({ name: users.name }).from(users).where(eq(users.id, job.customerId)).limit(1);
        const [request] = await db.select({ category: serviceRequests.category, summary: serviceRequests.summary }).from(serviceRequests).where(eq(serviceRequests.id, job.requestId)).limit(1);
        const [payment] = await db.select().from(payments).where(eq(payments.jobId, job.id)).limit(1);

        return {
          jobId: job.id.toString(),
          customerName: customer?.name ?? "Customer",
          serviceType: request?.category ?? "General Service",
          amount: offer?.price ?? 0,
          currency: offer?.currency ?? business.currency ?? "QAR",
          paymentStatus: payment?.status ?? "pending",
          paymentMethod: payment?.method ?? null,
          completedAt: job.updatedAt.toISOString(),
        };
      })
    );

    res.json(result);
  } catch (err) {
    req.log.error({ err }, "Failed to fetch earnings");
    res.status(500).json({ error: "Failed to fetch earnings" });
  }
});

async function aiSemanticMatch(
  businessDescription: string,
  requests: Array<{ id: number; description: string; category: string; summary?: string | null }>
): Promise<Set<number>> {
  if (requests.length === 0) return new Set();

  try {
    const requestList = requests
      .map((r, i) => `${i + 1}. [id:${r.id}] ${r.category}: ${r.summary ?? r.description}`)
      .join("\n");

    const completion = await openai.chat.completions.create({
      model: "gpt-5.4-mini",
      max_completion_tokens: 512,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: `You are a service-matching assistant. Given a business description and a list of customer service requests, score how relevant each request is to the business (0–100). A score ≥ 50 means the business can likely fulfill the request.

Return ONLY a JSON object: { "scores": [ { "id": <number>, "score": <0-100> }, ... ] }
Include every request in the scores array.`,
        },
        {
          role: "user",
          content: `Business description: "${businessDescription}"\n\nService requests:\n${requestList}`,
        },
      ],
    });

    const content = completion.choices[0]?.message?.content;
    if (!content) return new Set(requests.map((r) => r.id));

    const parsed = JSON.parse(content) as { scores: Array<{ id: number; score: number }> };
    return new Set(
      parsed.scores.filter((s) => s.score >= 50).map((s) => s.id)
    );
  } catch {
    return new Set(requests.map((r) => r.id));
  }
}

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

    const allOpen = await db
      .select()
      .from(serviceRequests)
      .where(eq(serviceRequests.status, "open"))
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

    if (business.lat && business.lng) {
      filtered = filtered.filter((r) => {
        if (!r.lat || !r.lng) return true;
        const distKm = haversineKm(business.lat!, business.lng!, r.lat, r.lng);
        return distKm <= business.serviceRadiusKm;
      });
    }

    const businessDesc = [business.description, business.tagline]
      .filter(Boolean)
      .join(". ");

    if (businessDesc.trim().length > 0 && filtered.length > 0) {
      const matchIds = await aiSemanticMatch(
        businessDesc,
        filtered.map((r) => ({
          id: r.id,
          description: r.description,
          category: r.category,
          summary: r.summary,
        }))
      );
      filtered = filtered.filter((r) => matchIds.has(r.id));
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
});

export default router;
