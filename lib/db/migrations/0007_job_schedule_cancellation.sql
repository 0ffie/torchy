-- Confirmed service scheduling and customer cancellation approval for jobs.
-- Development database only until the release is approved.
ALTER TABLE jobs
  ADD COLUMN IF NOT EXISTS scheduled_date date,
  ADD COLUMN IF NOT EXISTS scheduled_time time,
  ADD COLUMN IF NOT EXISTS schedule_proposed_at timestamp with time zone,
  ADD COLUMN IF NOT EXISTS schedule_confirmed_at timestamp with time zone,
  ADD COLUMN IF NOT EXISTS cancellation_status text NOT NULL DEFAULT 'none',
  ADD COLUMN IF NOT EXISTS cancellation_reason text,
  ADD COLUMN IF NOT EXISTS cancellation_requested_at timestamp with time zone,
  ADD COLUMN IF NOT EXISTS cancellation_resolved_at timestamp with time zone;

-- Requests previously stayed "accepted" while their job progressed. Bring them in line.
UPDATE service_requests sr
SET status = j.status
FROM jobs j
WHERE j.request_id = sr.id
  AND j.status IN ('in_progress', 'completed')
  AND sr.status IN ('accepted', 'in_progress');

UPDATE service_requests sr
SET status = 'cancelled',
    cancelled_at = COALESCE(sr.cancelled_at, j.updated_at)
FROM jobs j
WHERE j.request_id = sr.id
  AND j.status = 'cancelled'
  AND sr.status IN ('accepted', 'in_progress');

-- Seed history for jobs created before status history was recorded.
INSERT INTO job_status_history (job_id, status, note, created_at)
SELECT j.id, j.status, 'backfill', j.updated_at
FROM jobs j
WHERE NOT EXISTS (
  SELECT 1 FROM job_status_history h WHERE h.job_id = j.id
);

CREATE INDEX IF NOT EXISTS idx_jobs_request_id ON jobs (request_id);
CREATE INDEX IF NOT EXISTS idx_job_status_history_job_id ON job_status_history (job_id, created_at);
