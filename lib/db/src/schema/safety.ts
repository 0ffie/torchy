import { integer, pgTable, serial, text, timestamp, varchar } from "drizzle-orm/pg-core";
import { users } from "./users";

export const TERMS_VERSION = "1.0";

/**
 * Tracks which version of the Terms of Use each user has agreed to.
 * When TERMS_VERSION is bumped, users without a matching record are
 * required to accept again before accessing the app.
 */
export const termsAcceptances = pgTable("terms_acceptances", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  termsVersion: varchar("terms_version", { length: 20 }).notNull(),
  acceptedAt: timestamp("accepted_at").notNull().defaultNow(),
});

/**
 * Bidirectional block relationship.
 * A block row means blockerUserId has blocked blockedUserId.
 * The block must be enforced server-side — not just in the UI.
 */
export const userBlocks = pgTable("user_blocks", {
  id: serial("id").primaryKey(),
  blockerUserId: integer("blocker_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  blockedUserId: integer("blocked_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

/**
 * Records of objectionable-content reports submitted by users.
 * Apple Guideline 1.2 requires all reports to be actionable within 24 hours.
 *
 * status: "open" | "reviewing" | "resolved" | "dismissed"
 * source: "user_report" | "user_block"
 */
export const contentReports = pgTable("content_reports", {
  id: serial("id").primaryKey(),
  reporterUserId: integer("reporter_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  reportedUserId: integer("reported_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  // optional references — integer without FK (chat tables are in a separate schema file)
  messageId: integer("message_id"),
  conversationId: integer("conversation_id"),
  reason: varchar("reason", { length: 100 }).notNull(),
  details: text("details"),
  status: varchar("status", { length: 20 }).notNull().default("open"),
  moderationNotes: text("moderation_notes"),
  source: varchar("source", { length: 50 }).notNull().default("user_report"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

/**
 * Moderation actions taken by admins against reported content/users.
 * action: "dismiss" | "warn" | "remove_content" | "suspend" | "ban"
 */
export const moderationActions = pgTable("moderation_actions", {
  id: serial("id").primaryKey(),
  reportId: integer("report_id").notNull().references(() => contentReports.id, { onDelete: "cascade" }),
  moderatorId: integer("moderator_id").notNull().references(() => users.id),
  action: varchar("action", { length: 50 }).notNull(),
  notes: text("notes"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

/**
 * Per-user moderation state. Defaults to active.
 * status: "active" | "suspended" | "banned"
 *
 * If a user has no row here they are considered active.
 * Suspended/banned users are rejected at the API level for content-posting actions.
 */
export const userModerationStatus = pgTable("user_moderation_status", {
  userId: integer("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  status: varchar("status", { length: 20 }).notNull().default("active"),
  reason: text("reason"),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});
