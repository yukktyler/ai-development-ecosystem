PRAGMA foreign_keys = ON;

CREATE TABLE execution_jobs (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  workflow_run_id TEXT NOT NULL REFERENCES workflow_runs(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'queued'
    CHECK(status IN ('queued','running','completed','failed','cancelled')),
  execution_mode TEXT NOT NULL DEFAULT 'dry_run'
    CHECK(execution_mode IN ('dry_run')),
  attempt_count INTEGER NOT NULL DEFAULT 0 CHECK(attempt_count >= 0),
  result_json TEXT,
  error_json TEXT,
  created_by TEXT NOT NULL REFERENCES users(id),
  started_at TEXT,
  finished_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_execution_jobs_org_created
  ON execution_jobs(organization_id, created_at DESC);
CREATE INDEX idx_execution_jobs_status_created
  ON execution_jobs(status, created_at);
CREATE UNIQUE INDEX idx_execution_jobs_active_workflow
  ON execution_jobs(workflow_run_id)
  WHERE status IN ('queued','running');
