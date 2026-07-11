import { Router } from "express";
import { z } from "zod";
import { db } from "@workspace/db";
import { businesses } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAuth } from "../middleware/requireAuth";

const router = Router();

const CreateBusinessSchema = z.object({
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
});

const UpdateBusinessSchema = CreateBusinessSchema.partial();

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
});

export default router;
