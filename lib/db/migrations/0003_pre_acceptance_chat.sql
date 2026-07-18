-- Allow pre-acceptance (offer-based) chat conversations
-- job_id: drop NOT NULL and unique constraints (kept for post-acceptance)
ALTER TABLE "chat_conversations" DROP CONSTRAINT IF EXISTS "chat_conversations_job_id_key";
ALTER TABLE "chat_conversations" ALTER COLUMN "job_id" DROP NOT NULL;

-- Add offer_id and request_id for pre-acceptance conversations
ALTER TABLE "chat_conversations" ADD COLUMN IF NOT EXISTS "offer_id" integer REFERENCES "offers"("id") ON DELETE CASCADE;
ALTER TABLE "chat_conversations" ADD COLUMN IF NOT EXISTS "request_id" integer REFERENCES "service_requests"("id") ON DELETE CASCADE;
