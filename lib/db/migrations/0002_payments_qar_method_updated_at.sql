-- Update payments table: change currency default to QAR, add method and updated_at columns
ALTER TABLE payments
  ADD COLUMN IF NOT EXISTS method text,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

ALTER TABLE payments
  ALTER COLUMN currency SET DEFAULT 'QAR';
