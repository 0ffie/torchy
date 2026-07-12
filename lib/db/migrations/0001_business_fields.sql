-- Add new business profile fields (all IF NOT EXISTS for idempotency)
ALTER TABLE businesses
  ADD COLUMN IF NOT EXISTS tagline text,
  ADD COLUMN IF NOT EXISTS years_experience integer,
  ADD COLUMN IF NOT EXISTS website text,
  ADD COLUMN IF NOT EXISTS photos_urls jsonb,
  ADD COLUMN IF NOT EXISTS service_area text,
  ADD COLUMN IF NOT EXISTS is_available boolean NOT NULL DEFAULT true;
