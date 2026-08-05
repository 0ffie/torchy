import { integer, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";

import { businesses } from "./businesses";
import { jobs } from "./jobs";
import { offers } from "./offers";
import { serviceRequests } from "./service_requests";
import { users } from "./users";

export const chatConversations = pgTable("chat_conversations", {
  id: serial("id").primaryKey(),
  jobId: integer("job_id").references(() => jobs.id, { onDelete: "cascade" }),
  offerId: integer("offer_id").references(() => offers.id, { onDelete: "cascade" }),
  requestId: integer("request_id").references(() => serviceRequests.id, { onDelete: "cascade" }),
  customerId: integer("customer_id").notNull().references(() => users.id),
  businessId: integer("business_id").notNull().references(() => businesses.id),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const chatMessages = pgTable("chat_messages", {
  id: serial("id").primaryKey(),
  conversationId: integer("conversation_id").notNull().references(() => chatConversations.id, { onDelete: "cascade" }),
  senderId: integer("sender_id").notNull().references(() => users.id),
  senderRole: text("sender_role", { enum: ["customer", "business"] }).notNull(),
  type: text("type", { enum: ["text", "image", "location", "audio"] }).notNull().default("text"),
  body: text("body"),
  imageUrl: text("image_url"),
  audioUrl: text("audio_url"),
  audioDurationMs: integer("audio_duration_ms"),
  locationLat: text("location_lat"),
  locationLng: text("location_lng"),
  locationLabel: text("location_label"),
  readAt: timestamp("read_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const insertChatMessageSchema = createInsertSchema(chatMessages).omit({
  id: true,
  createdAt: true,
});

export type ChatConversation = typeof chatConversations.$inferSelect;
export type ChatMessage = typeof chatMessages.$inferSelect;
export type InsertChatMessage = typeof chatMessages.$inferInsert;
