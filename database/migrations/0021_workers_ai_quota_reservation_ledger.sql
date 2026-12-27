-- Idempotent, auditable reservations for the account-wide Cloudflare Workers AI free quota.
-- Triggers keep the ledger and daily aggregate in the same SQLite statement/transaction.
-- This infrastructure never enables or performs provider calls.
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

CREATE TRIGGER IF NOT EXISTS trg_workers_ai_quota_reservation_before_insert
BEFORE INSERT ON workers_ai_quota_reservation_ledger
BEGIN
  SELECT CASE WHEN NEW.status <> 'reserved' OR NEW.actual_neurons IS NOT NULL
    THEN RAISE(ABORT, 'WORKERS_AI_RESERVATION_MUST_START_RESERVED') END;
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1
    FROM workers_ai_quota_daily_reservations
    WHERE usage_day = NEW.usage_day
      AND account_plan = 'free'
      AND snapshot_source = 'cloudflare_dashboard_verified'
      AND observed_used_neurons + reserved_neurons + NEW.reserved_neurons <= daily_limit_neurons
  ) THEN RAISE(ABORT, 'WORKERS_AI_QUOTA_LIMIT_REACHED') END;
END;

CREATE TRIGGER IF NOT EXISTS trg_workers_ai_quota_reservation_after_insert
AFTER INSERT ON workers_ai_quota_reservation_ledger
BEGIN
  UPDATE workers_ai_quota_daily_reservations
  SET reserved_neurons = reserved_neurons + NEW.reserved_neurons,
      updated_at = CURRENT_TIMESTAMP
  WHERE usage_day = NEW.usage_day;
END;

CREATE TRIGGER IF NOT EXISTS trg_workers_ai_quota_reservation_before_update
BEFORE UPDATE OF usage_day, reserved_neurons, status, actual_neurons ON workers_ai_quota_reservation_ledger
BEGIN
  SELECT CASE WHEN OLD.status <> 'reserved'
    OR NEW.usage_day <> OLD.usage_day
    OR NEW.reserved_neurons <> OLD.reserved_neurons
    OR NEW.status NOT IN ('consumed', 'released')
    OR (NEW.status = 'consumed' AND NEW.actual_neurons IS NULL)
    OR (NEW.status = 'released' AND NEW.actual_neurons IS NOT NULL)
    THEN RAISE(ABORT, 'WORKERS_AI_RESERVATION_IMMUTABLE_OR_SETTLED') END;
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1 FROM workers_ai_quota_daily_reservations
    WHERE usage_day = OLD.usage_day
      AND reserved_neurons >= OLD.reserved_neurons
  ) THEN RAISE(ABORT, 'WORKERS_AI_RESERVATION_AGGREGATE_MISMATCH') END;
END;

CREATE TRIGGER IF NOT EXISTS trg_workers_ai_quota_reservation_after_update
AFTER UPDATE OF status ON workers_ai_quota_reservation_ledger
BEGIN
  UPDATE workers_ai_quota_daily_reservations
  SET reserved_neurons = reserved_neurons - OLD.reserved_neurons,
      observed_used_neurons = observed_used_neurons +
        CASE WHEN NEW.status = 'consumed' THEN NEW.actual_neurons ELSE 0 END,
      updated_at = CURRENT_TIMESTAMP
  WHERE usage_day = OLD.usage_day;
END;
