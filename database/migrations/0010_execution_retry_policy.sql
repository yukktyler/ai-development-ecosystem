PRAGMA foreign_keys = ON;

ALTER TABLE execution_jobs ADD COLUMN retry_count INTEGER NOT NULL DEFAULT 0 CHECK(retry_count >= 0);
ALTER TABLE execution_jobs ADD COLUMN max_attempts INTEGER NOT NULL DEFAULT 3 CHECK(max_attempts BETWEEN 1 AND 10);
ALTER TABLE execution_jobs ADD COLUMN timeout_seconds INTEGER NOT NULL DEFAULT 120 CHECK(timeout_seconds BETWEEN 10 AND 3600);
ALTER TABLE execution_jobs ADD COLUMN next_retry_at TEXT;
ALTER TABLE execution_jobs ADD COLUMN lease_expires_at TEXT;

ALTER TABLE execution_attempts ADD COLUMN duration_ms INTEGER CHECK(duration_ms IS NULL OR duration_ms >= 0);
ALTER TABLE execution_attempts ADD COLUMN retryable INTEGER NOT NULL DEFAULT 0 CHECK(retryable IN (0,1));

CREATE INDEX IF NOT EXISTS idx_execution_jobs_retry_due
  ON execution_jobs(status, next_retry_at);
CREATE INDEX IF NOT EXISTS idx_execution_jobs_lease_expiry
  ON execution_jobs(status, lease_expires_at);

INSERT OR IGNORE INTO d1_migrations(name) VALUES ('0010_execution_retry_policy.sql');
