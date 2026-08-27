import { doublePrecision, integer, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";

import { businesses } from "./businesses";
import { serviceRequests } from "./service_requests";

export const offers = pgTable("offers", {
  id: serial("id").primaryKey(),
  requestId: integer("request_id").notNull().references(() => serviceRequests.id, { onDelete: "cascade" }),
  businessId: integer("business_id").notNull().references(() => businesses.id, { onDelete: "cascade" }),
  price: doublePrecision("price").notNull(),
  currency: text("currency").notNull().default("USD"),
  etaMinutes: integer("eta_minutes").notNull(),
  message: text("message").notNull(),
  includedServices: text("included_services").array().notNull().default([]),
  status: text("status", {
    enum: ["pending", "accepted", "rejected", "cancelled", "expired"],
  }).notNull().default("pending"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const insertOfferSchema = createInsertSchema(offers).omit({
  id: true,
  createdAt: true,
});

export type Offer = typeof offers.$inferSelect;
export type InsertOffer = typeof offers.$inferInsert;
