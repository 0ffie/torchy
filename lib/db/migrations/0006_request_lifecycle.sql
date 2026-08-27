-- Add durable request expiration and cancellation history.
ALTER TABLE service_requests
  ADD COLUMN IF NOT EXISTS expires_at timestamp with time zone,
  ADD COLUMN IF NOT EXISTS cancelled_at timestamp with time zone;

UPDATE service_requests
SET expires_at = created_at + interval '7 days'
WHERE expires_at IS NULL;

UPDATE service_requests
SET status = 'expired'
WHERE status IN ('open', 'receiving_offers')
  AND expires_at <= now();

UPDATE offers
SET status = 'expired'
WHERE status = 'pending'
  AND request_id IN (
    SELECT id
    FROM service_requests
    WHERE status = 'expired'
  );

UPDATE offers
SET status = 'cancelled'
WHERE status = 'pending'
  AND request_id IN (
    SELECT id
    FROM service_requests
    WHERE status = 'cancelled'
  );

ALTER TABLE service_requests
  ALTER COLUMN expires_at SET DEFAULT (now() + interval '7 days'),
  ALTER COLUMN expires_at SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_service_requests_active_expiry
  ON service_requests (status, expires_at, created_at DESC);