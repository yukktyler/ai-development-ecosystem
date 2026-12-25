CREATE TABLE organization_ai_policies (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL UNIQUE REFERENCES organizations(id) ON DELETE CASCADE,
  allow_ai_execution INTEGER NOT NULL DEFAULT 0 CHECK(allow_ai_execution IN (0,1)),
  allow_paid_models INTEGER NOT NULL DEFAULT 0 CHECK(allow_paid_models IN (0,1)),
  require_approval INTEGER NOT NULL DEFAULT 1 CHECK(require_approval IN (0,1)),
  monthly_budget_usd REAL NOT NULL DEFAULT 0 CHECK(monthly_budget_usd >= 0),
  daily_budget_usd REAL NOT NULL DEFAULT 0 CHECK(daily_budget_usd >= 0),
  max_concurrent_runs INTEGER NOT NULL DEFAULT 1 CHECK(max_concurrent_runs BETWEEN 1 AND 10),
  max_tokens_per_request INTEGER NOT NULL DEFAULT 2048 CHECK(max_tokens_per_request BETWEEN 256 AND 32768),
  updated_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_ai_policies_org ON organization_ai_policies(organization_id);

INSERT INTO organization_ai_policies (id, organization_id)
SELECT lower(hex(randomblob(16))), id FROM organizations;

INSERT INTO d1_migrations(name) VALUES ('0005_ai_usage_policy.sql');
