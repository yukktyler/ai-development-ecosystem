CREATE TABLE IF NOT EXISTS assistant_task_plans (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  conversation_id TEXT NOT NULL REFERENCES assistant_conversations(id) ON DELETE CASCADE,
  user_message_id TEXT NOT NULL REFERENCES assistant_messages(id) ON DELETE CASCADE,
  assistant_message_id TEXT NOT NULL REFERENCES assistant_messages(id) ON DELETE CASCADE,
  plan_json TEXT NOT NULL CHECK(json_valid(plan_json)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(assistant_message_id),
  UNIQUE(user_message_id)
);

CREATE INDEX IF NOT EXISTS idx_assistant_task_plans_org_created
  ON assistant_task_plans(organization_id, created_at DESC);
