PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS assistant_task_runs (
  id TEXT PRIMARY KEY REFERENCES assistant_task_plans(id) ON DELETE CASCADE,
  organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  conversation_id TEXT NOT NULL REFERENCES assistant_conversations(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'paused'
    CHECK(status IN ('paused','ready','running','completed','failed','cancelled')),
  execution_gate_json TEXT NOT NULL CHECK(json_valid(execution_gate_json)),
  provider_calls_allowed INTEGER NOT NULL DEFAULT 0 CHECK(provider_calls_allowed IN (0,1)),
  paid_fallback_allowed INTEGER NOT NULL DEFAULT 0 CHECK(paid_fallback_allowed IN (0,1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_assistant_task_runs_org_created
  ON assistant_task_runs(organization_id, created_at DESC);

CREATE TABLE IF NOT EXISTS assistant_task_steps (
  id TEXT PRIMARY KEY,
  task_run_id TEXT NOT NULL REFERENCES assistant_task_runs(id) ON DELETE CASCADE,
  organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  task_order INTEGER NOT NULL CHECK(task_order BETWEEN 1 AND 12),
  specialist TEXT NOT NULL CHECK(length(specialist) BETWEEN 1 AND 100),
  objective TEXT NOT NULL CHECK(length(objective) BETWEEN 1 AND 4000),
  deliverable TEXT NOT NULL CHECK(length(deliverable) BETWEEN 1 AND 2000),
  depends_on_json TEXT NOT NULL CHECK(json_valid(depends_on_json)),
  status TEXT NOT NULL DEFAULT 'blocked'
    CHECK(status IN ('blocked','ready','running','succeeded','failed','cancelled')),
  result_text TEXT CHECK(result_text IS NULL OR length(result_text) <= 20000),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(task_run_id, task_order),
  UNIQUE(task_run_id, id)
);
CREATE INDEX IF NOT EXISTS idx_assistant_task_steps_run_order
  ON assistant_task_steps(task_run_id, task_order);
CREATE INDEX IF NOT EXISTS idx_assistant_task_steps_org_status
  ON assistant_task_steps(organization_id, status, updated_at DESC);
