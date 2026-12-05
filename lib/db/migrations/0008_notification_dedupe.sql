-- Job status push notifications: one notification per user per status change.
ALTER TABLE notifications
  ADD COLUMN IF NOT EXISTS dedupe_key text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'notifications_dedupe_key_unique'
  ) THEN
    ALTER TABLE notifications
      ADD CONSTRAINT notifications_dedupe_key_unique UNIQUE (dedupe_key);
  END IF;
END $$;

-- Push delivery moved from Expo push tokens to FCM registration tokens.
-- Devices register their FCM token again on next launch.
UPDATE push_devices
SET is_active = false, updated_at = now()
WHERE push_token LIKE 'Expo%PushToken[%';
