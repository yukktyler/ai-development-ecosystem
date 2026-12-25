PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS execution_attempts (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  execution_job_id TEXT NOT NULL REFERENCES execution_jobs(id) ON DELETE CASCADE,
  attempt_number INTEGER NOT NULL CHECK(attempt_number >= 1),
  idempotency_key TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'started'
    CHECK(status IN ('started','succeeded','failed','cancelled')),
  result_json TEXT,
  error_json TEXT,
  started_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  finished_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(execution_job_id, attempt_number)
);

CREATE INDEX IF NOT EXISTS idx_execution_attempts_org_created
  ON execution_attempts(organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_execution_attempts_job_number
  ON execution_attempts(execution_job_id, attempt_number DESC);

INSERT OR IGNORE INTO d1_migrations(name) VALUES ('0009_execution_attempts.sql');
