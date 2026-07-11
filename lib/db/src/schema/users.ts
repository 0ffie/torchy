import { boolean, doublePrecision, jsonb, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";

export interface SavedAddressRecord {
  id: string;
  label: string;
  addressLine1: string;
  city: string;
  country: string;
  isDefault: boolean;
  createdAt: string;
}

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: text("role", { enum: ["customer", "business"] }).notNull().default("customer"),
  name: text("name").notNull(),
  // Profile fields
  firstName: text("first_name"),
  lastName: text("last_name"),
  phone: text("phone"),
  city: text("city"),
  country: text("country"),
  // Location
  latitude: doublePrecision("latitude"),
  longitude: doublePrecision("longitude"),
  locationCity: text("location_city"),
  locationRegion: text("location_region"),
  locationCountry: text("location_country"),
  locationAddress: text("location_address"),
  locationSource: text("location_source", { enum: ["device", "manual", "saved_address"] }),
  locationUpdatedAt: timestamp("location_updated_at", { withTimezone: true }),
  // Notification preferences
  notificationsEnabled: boolean("notifications_enabled").notNull().default(true),
  notifNewOffers: boolean("notif_new_offers").notNull().default(true),
  notifProviderMessages: boolean("notif_provider_messages").notNull().default(true),
  notifJobUpdates: boolean("notif_job_updates").notNull().default(true),
  notifPromotions: boolean("notif_promotions").notNull().default(false),
  // Onboarding flags
  onboardingCompleted: boolean("onboarding_completed").notNull().default(false),
  personalInfoCompleted: boolean("personal_info_completed").notNull().default(false),
  locationStepCompleted: boolean("location_step_completed").notNull().default(false),
  notificationStepCompleted: boolean("notification_step_completed").notNull().default(false),
  // Saved addresses
  addresses: jsonb("addresses").$type<SavedAddressRecord[]>().default([]),
  // Reset
  resetTokenHash: text("reset_token_hash"),
  resetTokenExpiresAt: timestamp("reset_token_expires_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const insertUserSchema = createInsertSchema(users).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;
