PRAGMA foreign_keys = ON;

-- Enforce tenant relationships at the database boundary, not only in API handlers.
-- Existing production data is audited before this migration is applied.

CREATE TRIGGER IF NOT EXISTS trg_projects_org_immutable
BEFORE UPDATE OF organization_id ON projects
WHEN NEW.organization_id <> OLD.organization_id
BEGIN SELECT RAISE(ABORT, 'project organization is immutable'); END;

CREATE TRIGGER IF NOT EXISTS trg_agents_org_immutable
BEFORE UPDATE OF organization_id ON agents
WHEN NEW.organization_id <> OLD.organization_id
BEGIN SELECT RAISE(ABORT, 'agent organization is immutable'); END;

CREATE TRIGGER IF NOT EXISTS trg_tasks_project_immutable
BEFORE UPDATE OF project_id ON tasks
WHEN NEW.project_id <> OLD.project_id
BEGIN SELECT RAISE(ABORT, 'task project is immutable'); END;

CREATE TRIGGER IF NOT EXISTS trg_workflow_project_immutable
BEFORE UPDATE OF project_id ON workflow_runs
WHEN NEW.project_id <> OLD.project_id
BEGIN SELECT RAISE(ABORT, 'workflow project is immutable'); END;

CREATE TRIGGER IF NOT EXISTS trg_membership_identity_immutable
BEFORE UPDATE OF organization_id, user_id ON memberships
WHEN NEW.organization_id <> OLD.organization_id OR NEW.user_id <> OLD.user_id
BEGIN SELECT RAISE(ABORT, 'membership identity is immutable'); END;

CREATE TRIGGER IF NOT EXISTS trg_task_tenant_insert
BEFORE INSERT ON tasks
WHEN
  (NEW.assigned_agent_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM agents a JOIN projects p ON p.id = NEW.project_id
    WHERE a.id = NEW.assigned_agent_id AND a.organization_id = p.organization_id
  ))
  OR (NEW.parent_task_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM tasks parent
    WHERE parent.id = NEW.parent_task_id AND parent.project_id = NEW.project_id
  ))
BEGIN SELECT RAISE(ABORT, 'task tenant relationship mismatch'); END;

CREATE TRIGGER IF NOT EXISTS trg_task_tenant_update
BEFORE UPDATE OF project_id, assigned_agent_id, parent_task_id ON tasks
WHEN
  (NEW.assigned_agent_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM agents a JOIN projects p ON p.id = NEW.project_id
    WHERE a.id = NEW.assigned_agent_id AND a.organization_id = p.organization_id
  ))
  OR (NEW.parent_task_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM tasks parent
    WHERE parent.id = NEW.parent_task_id AND parent.project_id = NEW.project_id
  ))
BEGIN SELECT RAISE(ABORT, 'task tenant relationship mismatch'); END;

CREATE TRIGGER IF NOT EXISTS trg_task_dependency_tenant_insert
BEFORE INSERT ON task_dependencies
WHEN NOT EXISTS (
  SELECT 1 FROM tasks a JOIN tasks b ON b.id = NEW.depends_on_task_id
  WHERE a.id = NEW.task_id AND a.project_id = b.project_id
)
BEGIN SELECT RAISE(ABORT, 'task dependency project mismatch'); END;

CREATE TRIGGER IF NOT EXISTS trg_task_dependency_tenant_update
BEFORE UPDATE OF task_id, depends_on_task_id ON task_dependencies
WHEN NOT EXISTS (
  SELECT 1 FROM tasks a JOIN tasks b ON b.id = NEW.depends_on_task_id
  WHERE a.id = NEW.task_id AND a.project_id = b.project_id
)
BEGIN SELECT RAISE(ABORT, 'task dependency project mismatch'); END;

CREATE TRIGGER IF NOT EXISTS trg_workflow_step_tenant_insert
BEFORE INSERT ON workflow_steps
WHEN NEW.task_id IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM workflow_runs w JOIN tasks t ON t.id = NEW.task_id
  WHERE w.id = NEW.workflow_run_id AND w.project_id = t.project_id
)
BEGIN SELECT RAISE(ABORT, 'workflow step project mismatch'); END;

CREATE TRIGGER IF NOT EXISTS trg_workflow_step_tenant_update
BEFORE UPDATE OF workflow_run_id, task_id ON workflow_steps
WHEN NEW.task_id IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM workflow_runs w JOIN tasks t ON t.id = NEW.task_id
  WHERE w.id = NEW.workflow_run_id AND w.project_id = t.project_id
)
BEGIN SELECT RAISE(ABORT, 'workflow step project mismatch'); END;

CREATE TRIGGER IF NOT EXISTS trg_artifact_tenant_insert
BEFORE INSERT ON artifacts
WHEN NEW.task_id IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM tasks t WHERE t.id = NEW.task_id AND t.project_id = NEW.project_id
)
BEGIN SELECT RAISE(ABORT, 'artifact task project mismatch'); END;

CREATE TRIGGER IF NOT EXISTS trg_artifact_tenant_update
BEFORE UPDATE OF project_id, task_id ON artifacts
WHEN NEW.task_id IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM tasks t WHERE t.id = NEW.task_id AND t.project_id = NEW.project_id
)
BEGIN SELECT RAISE(ABORT, 'artifact task project mismatch'); END;

CREATE TRIGGER IF NOT EXISTS trg_memory_tenant_insert
BEFORE INSERT ON memories
WHEN
  (NEW.project_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM projects p WHERE p.id = NEW.project_id AND p.organization_id = NEW.organization_id
  ))
  OR (NEW.agent_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM agents a WHERE a.id = NEW.agent_id AND a.organization_id = NEW.organization_id
  ))
BEGIN SELECT RAISE(ABORT, 'memory tenant relationship mismatch'); END;

CREATE TRIGGER IF NOT EXISTS trg_memory_tenant_update
BEFORE UPDATE OF organization_id, project_id, agent_id ON memories
WHEN
  (NEW.project_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM projects p WHERE p.id = NEW.project_id AND p.organization_id = NEW.organization_id
  ))
  OR (NEW.agent_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM agents a WHERE a.id = NEW.agent_id AND a.organization_id = NEW.organization_id
  ))
BEGIN SELECT RAISE(ABORT, 'memory tenant relationship mismatch'); END;

CREATE TRIGGER IF NOT EXISTS trg_approval_tenant_insert
BEFORE INSERT ON approvals
WHEN
  (NEW.project_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM projects p WHERE p.id = NEW.project_id AND p.organization_id = NEW.organization_id
  ))
  OR NOT EXISTS (
    SELECT 1 FROM memberships m WHERE m.organization_id = NEW.organization_id
      AND m.user_id = NEW.requested_by AND m.status = 'active'
  )
  OR (NEW.reviewed_by IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM memberships m WHERE m.organization_id = NEW.organization_id
      AND m.user_id = NEW.reviewed_by AND m.status = 'active'
  ))
BEGIN SELECT RAISE(ABORT, 'approval tenant or membership mismatch'); END;

CREATE TRIGGER IF NOT EXISTS trg_approval_tenant_update
BEFORE UPDATE OF organization_id, project_id, requested_by, reviewed_by ON approvals
WHEN
  (NEW.project_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM projects p WHERE p.id = NEW.project_id AND p.organization_id = NEW.organization_id
  ))
  OR NOT EXISTS (
    SELECT 1 FROM memberships m WHERE m.organization_id = NEW.organization_id
      AND m.user_id = NEW.requested_by AND m.status = 'active'
  )
  OR (NEW.reviewed_by IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM memberships m WHERE m.organization_id = NEW.organization_id
      AND m.user_id = NEW.reviewed_by AND m.status = 'active'
  ))
BEGIN SELECT RAISE(ABORT, 'approval tenant or membership mismatch'); END;

CREATE TRIGGER IF NOT EXISTS trg_usage_tenant_insert
BEFORE INSERT ON usage_ledger
WHEN
  (NEW.project_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM projects p WHERE p.id = NEW.project_id AND p.organization_id = NEW.organization_id
  ))
  OR (NEW.provider_id IS NOT NULL AND NEW.model_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM provider_models pm WHERE pm.id = NEW.model_id AND pm.provider_id = NEW.provider_id
  ))
BEGIN SELECT RAISE(ABORT, 'usage tenant or provider mismatch'); END;

CREATE TRIGGER IF NOT EXISTS trg_usage_tenant_update
BEFORE UPDATE OF organization_id, project_id, provider_id, model_id ON usage_ledger
WHEN
  (NEW.project_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM projects p WHERE p.id = NEW.project_id AND p.organization_id = NEW.organization_id
  ))
  OR (NEW.provider_id IS NOT NULL AND NEW.model_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM provider_models pm WHERE pm.id = NEW.model_id AND pm.provider_id = NEW.provider_id
  ))
BEGIN SELECT RAISE(ABORT, 'usage tenant or provider mismatch'); END;

CREATE TRIGGER IF NOT EXISTS trg_execution_job_tenant_insert
BEFORE INSERT ON execution_jobs
WHEN NOT EXISTS (
  SELECT 1 FROM projects p JOIN workflow_runs w ON w.id = NEW.workflow_run_id
  WHERE p.id = NEW.project_id AND p.organization_id = NEW.organization_id
    AND w.project_id = NEW.project_id
)
BEGIN SELECT RAISE(ABORT, 'execution job tenant relationship mismatch'); END;

CREATE TRIGGER IF NOT EXISTS trg_execution_job_tenant_update
BEFORE UPDATE OF organization_id, project_id, workflow_run_id ON execution_jobs
WHEN NOT EXISTS (
  SELECT 1 FROM projects p JOIN workflow_runs w ON w.id = NEW.workflow_run_id
  WHERE p.id = NEW.project_id AND p.organization_id = NEW.organization_id
    AND w.project_id = NEW.project_id
)
BEGIN SELECT RAISE(ABORT, 'execution job tenant relationship mismatch'); END;

CREATE TRIGGER IF NOT EXISTS trg_execution_event_tenant_insert
BEFORE INSERT ON execution_events
WHEN NOT EXISTS (
  SELECT 1 FROM execution_jobs j JOIN workflow_runs w ON w.id = NEW.workflow_run_id
  WHERE j.id = NEW.execution_job_id AND j.organization_id = NEW.organization_id
    AND j.workflow_run_id = NEW.workflow_run_id AND w.project_id = j.project_id
)
BEGIN SELECT RAISE(ABORT, 'execution event tenant relationship mismatch'); END;

CREATE TRIGGER IF NOT EXISTS trg_execution_event_tenant_update
BEFORE UPDATE OF organization_id, execution_job_id, workflow_run_id ON execution_events
WHEN NOT EXISTS (
  SELECT 1 FROM execution_jobs j JOIN workflow_runs w ON w.id = NEW.workflow_run_id
  WHERE j.id = NEW.execution_job_id AND j.organization_id = NEW.organization_id
    AND j.workflow_run_id = NEW.workflow_run_id AND w.project_id = j.project_id
)
BEGIN SELECT RAISE(ABORT, 'execution event tenant relationship mismatch'); END;

CREATE TRIGGER IF NOT EXISTS trg_execution_attempt_tenant_insert
BEFORE INSERT ON execution_attempts
WHEN NOT EXISTS (
  SELECT 1 FROM execution_jobs j
  WHERE j.id = NEW.execution_job_id AND j.organization_id = NEW.organization_id
)
BEGIN SELECT RAISE(ABORT, 'execution attempt tenant relationship mismatch'); END;

CREATE TRIGGER IF NOT EXISTS trg_execution_attempt_tenant_update
BEFORE UPDATE OF organization_id, execution_job_id ON execution_attempts
WHEN NOT EXISTS (
  SELECT 1 FROM execution_jobs j
  WHERE j.id = NEW.execution_job_id AND j.organization_id = NEW.organization_id
)
BEGIN SELECT RAISE(ABORT, 'execution attempt tenant relationship mismatch'); END;

CREATE TRIGGER IF NOT EXISTS trg_assistant_message_tenant_insert
BEFORE INSERT ON assistant_messages
WHEN NOT EXISTS (
  SELECT 1 FROM assistant_conversations c
  WHERE c.id = NEW.conversation_id AND c.organization_id = NEW.organization_id
)
BEGIN SELECT RAISE(ABORT, 'assistant message tenant mismatch'); END;

CREATE TRIGGER IF NOT EXISTS trg_assistant_message_tenant_update
BEFORE UPDATE OF organization_id, conversation_id ON assistant_messages
WHEN NOT EXISTS (
  SELECT 1 FROM assistant_conversations c
  WHERE c.id = NEW.conversation_id AND c.organization_id = NEW.organization_id
)
BEGIN SELECT RAISE(ABORT, 'assistant message tenant mismatch'); END;

CREATE TRIGGER IF NOT EXISTS trg_assistant_plan_tenant_insert
BEFORE INSERT ON assistant_task_plans
WHEN NOT EXISTS (
  SELECT 1 FROM assistant_conversations c
  JOIN assistant_messages u ON u.id = NEW.user_message_id
  JOIN assistant_messages a ON a.id = NEW.assistant_message_id
  WHERE c.id = NEW.conversation_id AND c.organization_id = NEW.organization_id
    AND u.organization_id = NEW.organization_id AND a.organization_id = NEW.organization_id
    AND u.conversation_id = NEW.conversation_id AND a.conversation_id = NEW.conversation_id
    AND u.role = 'user' AND a.role = 'assistant'
)
BEGIN SELECT RAISE(ABORT, 'assistant task plan tenant mismatch'); END;

CREATE TRIGGER IF NOT EXISTS trg_assistant_plan_tenant_update
BEFORE UPDATE OF organization_id, conversation_id, user_message_id, assistant_message_id ON assistant_task_plans
WHEN NOT EXISTS (
  SELECT 1 FROM assistant_conversations c
  JOIN assistant_messages u ON u.id = NEW.user_message_id
  JOIN assistant_messages a ON a.id = NEW.assistant_message_id
  WHERE c.id = NEW.conversation_id AND c.organization_id = NEW.organization_id
    AND u.organization_id = NEW.organization_id AND a.organization_id = NEW.organization_id
    AND u.conversation_id = NEW.conversation_id AND a.conversation_id = NEW.conversation_id
    AND u.role = 'user' AND a.role = 'assistant'
)
BEGIN SELECT RAISE(ABORT, 'assistant task plan tenant mismatch'); END;

CREATE TRIGGER IF NOT EXISTS trg_assistant_run_tenant_insert
BEFORE INSERT ON assistant_task_runs
WHEN NOT EXISTS (
  SELECT 1 FROM assistant_task_plans p
  JOIN assistant_conversations c ON c.id = NEW.conversation_id
  WHERE p.id = NEW.id AND p.organization_id = NEW.organization_id
    AND p.conversation_id = NEW.conversation_id AND c.organization_id = NEW.organization_id
)
BEGIN SELECT RAISE(ABORT, 'assistant task run tenant mismatch'); END;

CREATE TRIGGER IF NOT EXISTS trg_assistant_run_tenant_update
BEFORE UPDATE OF organization_id, conversation_id, id ON assistant_task_runs
WHEN NOT EXISTS (
  SELECT 1 FROM assistant_task_plans p
  JOIN assistant_conversations c ON c.id = NEW.conversation_id
  WHERE p.id = NEW.id AND p.organization_id = NEW.organization_id
    AND p.conversation_id = NEW.conversation_id AND c.organization_id = NEW.organization_id
)
BEGIN SELECT RAISE(ABORT, 'assistant task run tenant mismatch'); END;

CREATE TRIGGER IF NOT EXISTS trg_assistant_step_tenant_insert
BEFORE INSERT ON assistant_task_steps
WHEN NOT EXISTS (
  SELECT 1 FROM assistant_task_runs r
  WHERE r.id = NEW.task_run_id AND r.organization_id = NEW.organization_id
)
BEGIN SELECT RAISE(ABORT, 'assistant task step tenant mismatch'); END;

CREATE TRIGGER IF NOT EXISTS trg_assistant_step_tenant_update
BEFORE UPDATE OF organization_id, task_run_id ON assistant_task_steps
WHEN NOT EXISTS (
  SELECT 1 FROM assistant_task_runs r
  WHERE r.id = NEW.task_run_id AND r.organization_id = NEW.organization_id
)
BEGIN SELECT RAISE(ABORT, 'assistant task step tenant mismatch'); END;

CREATE TRIGGER IF NOT EXISTS trg_provider_credential_membership_insert
BEFORE INSERT ON provider_credentials
WHEN NOT EXISTS (
  SELECT 1 FROM memberships m WHERE m.organization_id = NEW.organization_id
    AND m.user_id = NEW.created_by AND m.status = 'active'
)
BEGIN SELECT RAISE(ABORT, 'provider credential creator is not an active organization member'); END;

CREATE TRIGGER IF NOT EXISTS trg_provider_credential_membership_update
BEFORE UPDATE OF organization_id, created_by ON provider_credentials
WHEN NOT EXISTS (
  SELECT 1 FROM memberships m WHERE m.organization_id = NEW.organization_id
    AND m.user_id = NEW.created_by AND m.status = 'active'
)
BEGIN SELECT RAISE(ABORT, 'provider credential creator is not an active organization member'); END;

CREATE TRIGGER IF NOT EXISTS trg_auth_session_membership_insert
BEFORE INSERT ON auth_sessions
WHEN NEW.organization_id IS NULL OR NOT EXISTS (
  SELECT 1 FROM memberships m WHERE m.organization_id = NEW.organization_id
    AND m.user_id = NEW.user_id AND m.status = 'active'
)
BEGIN SELECT RAISE(ABORT, 'session requires an active organization membership'); END;

CREATE TRIGGER IF NOT EXISTS trg_auth_session_membership_update
BEFORE UPDATE OF organization_id, user_id ON auth_sessions
WHEN NEW.organization_id IS NULL OR NOT EXISTS (
  SELECT 1 FROM memberships m WHERE m.organization_id = NEW.organization_id
    AND m.user_id = NEW.user_id AND m.status = 'active'
)
BEGIN SELECT RAISE(ABORT, 'session requires an active organization membership'); END;

CREATE TRIGGER IF NOT EXISTS trg_membership_revoke_sessions
AFTER UPDATE OF status ON memberships
WHEN NEW.status <> 'active'
BEGIN
  DELETE FROM auth_sessions
  WHERE user_id = NEW.user_id AND organization_id = NEW.organization_id;
END;

CREATE TRIGGER IF NOT EXISTS trg_membership_delete_sessions
AFTER DELETE ON memberships
BEGIN
  DELETE FROM auth_sessions
  WHERE user_id = OLD.user_id AND organization_id = OLD.organization_id;
END;

CREATE TRIGGER IF NOT EXISTS trg_project_creator_membership_insert
BEFORE INSERT ON projects
WHEN NEW.created_by IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM memberships m WHERE m.organization_id = NEW.organization_id
    AND m.user_id = NEW.created_by AND m.status = 'active'
)
BEGIN SELECT RAISE(ABORT, 'project creator is not an active organization member'); END;

CREATE TRIGGER IF NOT EXISTS trg_project_creator_membership_update
BEFORE UPDATE OF organization_id, created_by ON projects
WHEN NEW.created_by IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM memberships m WHERE m.organization_id = NEW.organization_id
    AND m.user_id = NEW.created_by AND m.status = 'active'
)
BEGIN SELECT RAISE(ABORT, 'project creator is not an active organization member'); END;

CREATE TRIGGER IF NOT EXISTS trg_project_updater_membership_insert
BEFORE INSERT ON projects
WHEN NEW.updated_by IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM memberships m WHERE m.organization_id = NEW.organization_id
    AND m.user_id = NEW.updated_by AND m.status = 'active'
)
BEGIN SELECT RAISE(ABORT, 'project updater is not an active organization member'); END;

CREATE TRIGGER IF NOT EXISTS trg_project_updater_membership_update
BEFORE UPDATE OF organization_id, updated_by ON projects
WHEN NEW.updated_by IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM memberships m WHERE m.organization_id = NEW.organization_id
    AND m.user_id = NEW.updated_by AND m.status = 'active'
)
BEGIN SELECT RAISE(ABORT, 'project updater is not an active organization member'); END;

CREATE TRIGGER IF NOT EXISTS trg_assistant_conversation_creator_insert
BEFORE INSERT ON assistant_conversations
WHEN NOT EXISTS (
  SELECT 1 FROM memberships m WHERE m.organization_id = NEW.organization_id
    AND m.user_id = NEW.created_by AND m.status = 'active'
)
BEGIN SELECT RAISE(ABORT, 'assistant conversation creator is not an active organization member'); END;

CREATE TRIGGER IF NOT EXISTS trg_assistant_conversation_creator_update
BEFORE UPDATE OF organization_id, created_by ON assistant_conversations
WHEN NOT EXISTS (
  SELECT 1 FROM memberships m WHERE m.organization_id = NEW.organization_id
    AND m.user_id = NEW.created_by AND m.status = 'active'
)
BEGIN SELECT RAISE(ABORT, 'assistant conversation creator is not an active organization member'); END;

CREATE TRIGGER IF NOT EXISTS trg_assistant_conversation_org_immutable
BEFORE UPDATE OF organization_id ON assistant_conversations
WHEN NEW.organization_id <> OLD.organization_id
BEGIN SELECT RAISE(ABORT, 'assistant conversation organization is immutable'); END;

CREATE TRIGGER IF NOT EXISTS trg_ai_policy_updater_membership_insert
BEFORE INSERT ON organization_ai_policies
WHEN NEW.updated_by IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM memberships m WHERE m.organization_id = NEW.organization_id
    AND m.user_id = NEW.updated_by AND m.status = 'active'
)
BEGIN SELECT RAISE(ABORT, 'AI policy updater is not an active organization member'); END;

CREATE TRIGGER IF NOT EXISTS trg_ai_policy_updater_membership_update
BEFORE UPDATE OF organization_id, updated_by ON organization_ai_policies
WHEN NEW.updated_by IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM memberships m WHERE m.organization_id = NEW.organization_id
    AND m.user_id = NEW.updated_by AND m.status = 'active'
)
BEGIN SELECT RAISE(ABORT, 'AI policy updater is not an active organization member'); END;

INSERT OR IGNORE INTO d1_migrations(name) VALUES ('0018_database_tenant_integrity_triggers.sql');
