import { boolean, doublePrecision, integer, jsonb, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";

import { users } from "./users";

export const businesses = pgTable("businesses", {
  id: serial("id").primaryKey(),
  ownerId: integer("owner_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description"),
  tagline: text("tagline"),
  yearsExperience: integer("years_experience"),
  website: text("website"),
  serviceArea: text("service_area"),
  photosUrls: jsonb("photos_urls").$type<string[]>(),
  categories: jsonb("categories").$type<string[]>().notNull().default([]),
  serviceRadiusKm: doublePrecision("service_radius_km").notNull().default(10),
  lat: doublePrecision("lat"),
  lng: doublePrecision("lng"),
  phone: text("phone"),
  email: text("email"),
  city: text("city"),
  country: text("country"),
  currency: text("currency").notNull().default("QAR"),
  isAvailable: boolean("is_available").notNull().default(true),
  logoUrl: text("logo_url"),
  workingHours: jsonb("working_hours").$type<Record<string, string>>(),
  contactInfo: jsonb("contact_info").$type<Record<string, string>>(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const insertBusinessSchema = createInsertSchema(businesses).omit({
  id: true,
  createdAt: true,
});

export type Business = typeof businesses.$inferSelect;
export type InsertBusiness = typeof businesses.$inferInsert;
