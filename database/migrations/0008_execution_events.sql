PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS execution_events (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  execution_job_id TEXT NOT NULL REFERENCES execution_jobs(id) ON DELETE CASCADE,
  workflow_run_id TEXT NOT NULL REFERENCES workflow_runs(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  level TEXT NOT NULL DEFAULT 'info'
    CHECK(level IN ('info','warning','error')),
  message TEXT NOT NULL,
  metadata_json TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_execution_events_job_created
  ON execution_events(execution_job_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_execution_events_org_created
  ON execution_events(organization_id, created_at DESC);

INSERT OR IGNORE INTO d1_migrations(name) VALUES ('0008_execution_events.sql');
