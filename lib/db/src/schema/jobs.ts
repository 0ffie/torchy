import { date, integer, pgTable, serial, text, time, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";

import { businesses } from "./businesses";
import { offers } from "./offers";
import { serviceRequests } from "./service_requests";
import { users } from "./users";

export const jobs = pgTable("jobs", {
  id: serial("id").primaryKey(),
  requestId: integer("request_id").notNull().references(() => serviceRequests.id),
  offerId: integer("offer_id").notNull().references(() => offers.id),
  customerId: integer("customer_id").notNull().references(() => users.id),
  businessId: integer("business_id").notNull().references(() => businesses.id),
  status: text("status", {
    enum: ["waiting", "accepted", "provider_on_the_way", "arrived", "in_progress", "completed", "cancelled", "declined"],
  }).notNull().default("waiting"),
  // Provider proposes a service date/time; the job only counts as Scheduled once the customer confirms it.
  scheduledDate: date("scheduled_date", { mode: "string" }),
  scheduledTime: time("scheduled_time"),
  scheduleProposedAt: timestamp("schedule_proposed_at", { withTimezone: true }),
  scheduleConfirmedAt: timestamp("schedule_confirmed_at", { withTimezone: true }),
  // Customer-initiated cancellation of an active job requires provider approval.
  cancellationStatus: text("cancellation_status", {
    enum: ["none", "requested", "approved", "rejected"],
  }).notNull().default("none"),
  cancellationReason: text("cancellation_reason"),
  cancellationRequestedAt: timestamp("cancellation_requested_at", { withTimezone: true }),
  cancellationResolvedAt: timestamp("cancellation_resolved_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const jobStatusHistory = pgTable("job_status_history", {
  id: serial("id").primaryKey(),
  jobId: integer("job_id").notNull().references(() => jobs.id, { onDelete: "cascade" }),
  status: text("status").notNull(),
  note: text("note"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const insertJobSchema = createInsertSchema(jobs).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertJobStatusHistorySchema = createInsertSchema(jobStatusHistory).omit({
  id: true,
  createdAt: true,
});

export type Job = typeof jobs.$inferSelect;
export type InsertJob = typeof jobs.$inferInsert;
export type JobStatusHistory = typeof jobStatusHistory.$inferSelect;
