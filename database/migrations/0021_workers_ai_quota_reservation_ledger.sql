-- Idempotent, auditable reservations for the account-wide Cloudflare Workers AI free quota.
-- This ledger is infrastructure only; it does not enable provider calls.
CREATE TABLE IF NOT EXISTS workers_ai_quota_reservation_ledger (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL UNIQUE,
  usage_day TEXT NOT NULL REFERENCES workers_ai_quota_daily_reservations(usage_day) ON DELETE RESTRICT,
  reserved_neurons INTEGER NOT NULL CHECK(reserved_neurons > 0),
  actual_neurons INTEGER CHECK(actual_neurons IS NULL OR actual_neurons BETWEEN 0 AND reserved_neurons),
  status TEXT NOT NULL DEFAULT 'reserved'
    CHECK(status IN ('reserved', 'consumed', 'released')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_workers_ai_quota_reservations_day_status
  ON workers_ai_quota_reservation_ledger(usage_day, status, created_at);
