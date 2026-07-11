import { boolean, integer, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";

import { users } from "./users";

export const pushDevices = pgTable("push_devices", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  pushToken: text("push_token").notNull().unique(),
  platform: text("platform", { enum: ["ios", "android", "web"] }).notNull(),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const insertPushDeviceSchema = createInsertSchema(pushDevices).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type PushDevice = typeof pushDevices.$inferSelect;
export type InsertPushDevice = typeof pushDevices.$inferInsert;
