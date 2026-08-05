-- Add audio message support to chat_messages
ALTER TABLE "chat_messages" ADD COLUMN IF NOT EXISTS "audio_url" text;
ALTER TABLE "chat_messages" ADD COLUMN IF NOT EXISTS "audio_duration_ms" integer;
