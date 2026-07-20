import { doublePrecision, integer, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";

import { jobs } from "./jobs";

export const payments = pgTable("payments", {
  id: serial("id").primaryKey(),
  jobId: integer("job_id").notNull().references(() => jobs.id).unique(),
  amount: doublePrecision("amount").notNull(),
  currency: text("currency").notNull().default("QAR"),
  status: text("status", { enum: ["pending", "paid", "failed", "refunded"] }).notNull().default("pending"),
  method: text("method", { enum: ["cash", "tap", "apple_pay", "card", "google_pay"] }),
  transactionId: text("transaction_id"),
  provider: text("provider"),
  paidAt: timestamp("paid_at", { withTimezone: true }),
  markedPaidBy: integer("marked_paid_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const insertPaymentSchema = createInsertSchema(payments).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type Payment = typeof payments.$inferSelect;
export type InsertPayment = typeof payments.$inferInsert;
