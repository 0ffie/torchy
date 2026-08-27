import { doublePrecision, integer, jsonb, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";

import { users } from "./users";

export const serviceRequests = pgTable("service_requests", {
  id: serial("id").primaryKey(),
  customerId: integer("customer_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  category: text("category").notNull(),
  description: text("description").notNull(),
  summary: text("summary"),
  urgency: text("urgency", { enum: ["low", "medium", "high", "emergency"] }).notNull().default("medium"),
  lat: doublePrecision("lat"),
  lng: doublePrecision("lng"),
  locationLabel: text("location_label"),
  imageUrls: jsonb("image_urls").$type<string[]>().notNull().default([]),
  status: text("status", {
    enum: ["open", "receiving_offers", "accepted", "in_progress", "completed", "cancelled", "expired"],
  }).notNull().default("open"),
  expiresAt: timestamp("expires_at", { withTimezone: true })
    .notNull()
    .default(sql`now() + interval '7 days'`),
  cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const insertServiceRequestSchema = createInsertSchema(serviceRequests).omit({
  id: true,
  createdAt: true,
});

export type ServiceRequest = typeof serviceRequests.$inferSelect;
export type InsertServiceRequest = typeof serviceRequests.$inferInsert;
