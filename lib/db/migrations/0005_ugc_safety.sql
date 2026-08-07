-- UGC safety tables required for Apple Guideline 1.2 compliance
-- content_reports, user_blocks, moderation_actions, user_moderation_status, terms_acceptances

CREATE TABLE IF NOT EXISTS "terms_acceptances" (
  "id" serial PRIMARY KEY,
  "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "terms_version" varchar(20) NOT NULL,
  "accepted_at" timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "user_blocks" (
  "id" serial PRIMARY KEY,
  "blocker_user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "blocked_user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "created_at" timestamp NOT NULL DEFAULT now(),
  UNIQUE ("blocker_user_id", "blocked_user_id")
);

CREATE TABLE IF NOT EXISTS "content_reports" (
  "id" serial PRIMARY KEY,
  "reporter_user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "reported_user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "message_id" integer,
  "conversation_id" integer,
  "reason" varchar(100) NOT NULL,
  "details" text,
  "status" varchar(20) NOT NULL DEFAULT 'open',
  "moderation_notes" text,
  "source" varchar(50) NOT NULL DEFAULT 'user_report',
  "created_at" timestamp NOT NULL DEFAULT now()
);

-- Mark open reports >12 hours as urgent, >22 hours as critical
-- (queried at runtime; no column needed)

CREATE TABLE IF NOT EXISTS "moderation_actions" (
  "id" serial PRIMARY KEY,
  "report_id" integer NOT NULL REFERENCES "content_reports"("id") ON DELETE CASCADE,
  "moderator_id" integer NOT NULL REFERENCES "users"("id"),
  "action" varchar(50) NOT NULL,
  "notes" text,
  "created_at" timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "user_moderation_status" (
  "user_id" integer PRIMARY KEY REFERENCES "users"("id") ON DELETE CASCADE,
  "status" varchar(20) NOT NULL DEFAULT 'active',
  "reason" text,
  "updated_at" timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "idx_user_blocks_blocker" ON "user_blocks" ("blocker_user_id");
CREATE INDEX IF NOT EXISTS "idx_user_blocks_blocked" ON "user_blocks" ("blocked_user_id");
CREATE INDEX IF NOT EXISTS "idx_content_reports_status" ON "content_reports" ("status");
CREATE INDEX IF NOT EXISTS "idx_content_reports_reporter" ON "content_reports" ("reporter_user_id");
CREATE INDEX IF NOT EXISTS "idx_content_reports_reported" ON "content_reports" ("reported_user_id");
CREATE INDEX IF NOT EXISTS "idx_terms_acceptances_user" ON "terms_acceptances" ("user_id", "terms_version");
