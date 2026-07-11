import { Router } from "express";
import { z } from "zod";
import { db, users } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAuth } from "../middleware/requireAuth";

const router = Router();

const SavedAddressSchema = z.object({
  id: z.string(),
  label: z.string(),
  addressLine1: z.string(),
  city: z.string(),
  country: z.string(),
  isDefault: z.boolean(),
  createdAt: z.string(),
});

const UpdateProfileSchema = z.object({
  firstName: z.string().min(1).optional(),
  lastName: z.string().min(1).optional(),
  email: z.string().email().optional(),
  phone: z.string().optional(),
  city: z.string().optional(),
  country: z.string().optional(),
  latitude: z.number().optional(),
  longitude: z.number().optional(),
  locationCity: z.string().optional(),
  locationRegion: z.string().optional(),
  locationCountry: z.string().optional(),
  locationAddress: z.string().optional(),
  locationSource: z.enum(["device", "manual", "saved_address"]).optional(),
  // Notification preferences
  notificationsEnabled: z.boolean().optional(),
  notifNewOffers: z.boolean().optional(),
  notifProviderMessages: z.boolean().optional(),
  notifJobUpdates: z.boolean().optional(),
  notifPromotions: z.boolean().optional(),
  // Onboarding flags
  personalInfoCompleted: z.boolean().optional(),
  locationStepCompleted: z.boolean().optional(),
  notificationStepCompleted: z.boolean().optional(),
  onboardingCompleted: z.boolean().optional(),
  addresses: z.array(SavedAddressSchema).optional(),
});

function formatProfile(user: typeof users.$inferSelect) {
  return {
    id: user.id.toString(),
    email: user.email,
    name: user.name,
    role: user.role,
    firstName: user.firstName ?? "",
    lastName: user.lastName ?? "",
    phone: user.phone ?? "",
    city: user.city ?? "",
    country: user.country ?? "",
    latitude: user.latitude ?? null,
    longitude: user.longitude ?? null,
    locationCity: user.locationCity ?? null,
    locationRegion: user.locationRegion ?? null,
    locationCountry: user.locationCountry ?? null,
    locationAddress: user.locationAddress ?? null,
    locationSource: user.locationSource ?? null,
    locationUpdatedAt: user.locationUpdatedAt?.toISOString() ?? null,
    notificationsEnabled: user.notificationsEnabled,
    notifNewOffers: user.notifNewOffers,
    notifProviderMessages: user.notifProviderMessages,
    notifJobUpdates: user.notifJobUpdates,
    notifPromotions: user.notifPromotions,
    onboardingCompleted: user.onboardingCompleted,
    personalInfoCompleted: user.personalInfoCompleted,
    locationStepCompleted: user.locationStepCompleted,
    notificationStepCompleted: user.notificationStepCompleted,
    addresses: user.addresses ?? [],
    createdAt: user.createdAt.toISOString(),
  };
}

router.get("/profile", requireAuth, async (req, res) => {
  try {
    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.id, req.user!.id))
      .limit(1);

    if (!user) {
      res.status(404).json({ error: "User not found" });
      return;
    }

    res.json(formatProfile(user));
  } catch (err) {
    req.log.error({ err }, "Failed to fetch profile");
    res.status(500).json({ error: "Failed to fetch profile" });
  }
});

router.patch("/profile", requireAuth, async (req, res) => {
  const parsed = UpdateProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid profile data", details: parsed.error.issues });
    return;
  }

  const data = parsed.data;
  const updateData: Partial<typeof users.$inferInsert> = { updatedAt: new Date() };

  if (data.firstName !== undefined) updateData.firstName = data.firstName;
  if (data.lastName !== undefined) updateData.lastName = data.lastName;
  if (data.email !== undefined) updateData.email = data.email;
  if (data.phone !== undefined) updateData.phone = data.phone;
  if (data.city !== undefined) updateData.city = data.city;
  if (data.country !== undefined) updateData.country = data.country;
  if (data.latitude !== undefined) updateData.latitude = data.latitude;
  if (data.longitude !== undefined) updateData.longitude = data.longitude;
  if (data.locationCity !== undefined) updateData.locationCity = data.locationCity;
  if (data.locationRegion !== undefined) updateData.locationRegion = data.locationRegion;
  if (data.locationCountry !== undefined) updateData.locationCountry = data.locationCountry;
  if (data.locationAddress !== undefined) updateData.locationAddress = data.locationAddress;
  if (data.locationSource !== undefined) updateData.locationSource = data.locationSource;
  if (data.notificationsEnabled !== undefined) updateData.notificationsEnabled = data.notificationsEnabled;
  if (data.notifNewOffers !== undefined) updateData.notifNewOffers = data.notifNewOffers;
  if (data.notifProviderMessages !== undefined) updateData.notifProviderMessages = data.notifProviderMessages;
  if (data.notifJobUpdates !== undefined) updateData.notifJobUpdates = data.notifJobUpdates;
  if (data.notifPromotions !== undefined) updateData.notifPromotions = data.notifPromotions;
  if (data.personalInfoCompleted !== undefined) updateData.personalInfoCompleted = data.personalInfoCompleted;
  if (data.locationStepCompleted !== undefined) updateData.locationStepCompleted = data.locationStepCompleted;
  if (data.notificationStepCompleted !== undefined) updateData.notificationStepCompleted = data.notificationStepCompleted;
  if (data.onboardingCompleted !== undefined) updateData.onboardingCompleted = data.onboardingCompleted;
  if (data.addresses !== undefined) updateData.addresses = data.addresses;

  if (data.latitude !== undefined || data.longitude !== undefined) {
    updateData.locationUpdatedAt = new Date();
  }

  try {
    const [updated] = await db
      .update(users)
      .set(updateData)
      .where(eq(users.id, req.user!.id))
      .returning();

    if (!updated) {
      res.status(404).json({ error: "User not found" });
      return;
    }

    res.json(formatProfile(updated));
  } catch (err) {
    req.log.error({ err }, "Failed to update profile");
    res.status(500).json({ error: "Failed to update profile" });
  }
});

export default router;
