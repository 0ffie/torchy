import { doublePrecision, integer, pgTable, serial, text, timestamp, unique } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";

import { businesses } from "./businesses";
import { jobs } from "./jobs";
import { users } from "./users";

export const businessRatings = pgTable(
  "business_ratings",
  {
    id: serial("id").primaryKey(),
    jobId: integer("job_id").notNull().references(() => jobs.id, { onDelete: "cascade" }),
    customerId: integer("customer_id").notNull().references(() => users.id),
    businessId: integer("business_id").notNull().references(() => businesses.id),
    score: integer("score").notNull(),
    review: text("review"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    uniqueJobCustomer: unique("business_ratings_job_customer_unique").on(t.jobId, t.customerId),
  })
);

export const insertBusinessRatingSchema = createInsertSchema(businessRatings).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type BusinessRating = typeof businessRatings.$inferSelect;
export type InsertBusinessRating = typeof businessRatings.$inferInsert;
