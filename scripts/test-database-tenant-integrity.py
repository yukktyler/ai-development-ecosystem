from pathlib import Path
import sqlite3

ROOT = Path(__file__).resolve().parents[1]
MIGRATIONS = ROOT / "database" / "migrations"
DB = sqlite3.connect(":memory:")
DB.execute("PRAGMA foreign_keys = ON")
DB.execute("CREATE TABLE d1_migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)")

for migration in sorted(MIGRATIONS.glob("*.sql")):
    DB.executescript(migration.read_text(encoding="utf-8"))

def run(sql, params=()):
    return DB.execute(sql, params)

def must_reject(label, sql, params=()):
    try:
        run(sql, params)
    except sqlite3.IntegrityError as error:
        if not any(word in str(error).lower() for word in ("tenant", "membership", "member", "project", "immutable", "owner")):
            raise AssertionError(f"{label}: unexpected integrity error: {error}") from error
        return
    raise AssertionError(f"{label}: invalid cross-tenant write was accepted")

# Two isolated organizations with one active member each.
run("INSERT INTO users (id, username, password_hash) VALUES ('u1','user-one','hash'),('u2','user-two','hash')")
run("INSERT INTO organizations (id,name,owner_user_id) VALUES ('o1','Org One','u1'),('o2','Org Two','u2')")
run("INSERT INTO memberships (id,organization_id,user_id,role,status) VALUES ('m1','o1','u1','owner','active'),('m2','o2','u2','owner','active')")
run("INSERT INTO projects (id,organization_id,name,created_by) VALUES ('p1','o1','Project One','u1'),('p2','o2','Project Two','u2')")
run("INSERT INTO agents (id,organization_id,name,department) VALUES ('a1','o1','Agent One','build'),('a2','o2','Agent Two','build')")
run("INSERT INTO tasks (id,project_id,assigned_agent_id,title) VALUES ('t1','p1','a1','Task One'),('t2','p2','a2','Task Two')")
run("INSERT INTO workflow_runs (id,project_id,workflow_type,status) VALUES ('w1','p1','build','pending_approval'),('w2','p2','build','pending_approval')")
run("INSERT INTO workflow_steps (id,workflow_run_id,task_id,step_name) VALUES ('ws1','w1','t1','Step One'),('ws2','w2','t2','Step Two')")
run("INSERT INTO task_dependencies (task_id,depends_on_task_id) VALUES ('t1','t1')") if False else None
run("INSERT INTO artifacts (id,project_id,task_id,object_key,filename) VALUES ('art1','p1','t1','o1/key','one.txt')")
run("INSERT INTO memories (id,organization_id,project_id,agent_id,memory_type,content) VALUES ('mem1','o1','p1','a1','project','valid')")
run("INSERT INTO approvals (id,organization_id,project_id,action_type,action_payload,requested_by) VALUES ('ap1','o1','p1','workflow_run','{}','u1')")
run("INSERT INTO usage_ledger (id,organization_id,project_id,usage_status) VALUES ('use1','o1','p1','dry_run')")
run("INSERT INTO execution_jobs (id,organization_id,project_id,workflow_run_id,created_by) VALUES ('job1','o1','p1','w1','u1'),('job2','o2','p2','w2','u2')")
run("INSERT INTO execution_events (id,organization_id,execution_job_id,workflow_run_id,event_type,message) VALUES ('ev1','o1','job1','w1','queued','queued')")
run("INSERT INTO execution_attempts (id,organization_id,execution_job_id,attempt_number,idempotency_key) VALUES ('att1','o1','job1',1,'key-one')")
run("INSERT INTO assistant_conversations (id,organization_id,created_by,title) VALUES ('c1','o1','u1','Conversation One'),('c2','o2','u2','Conversation Two')")
run("INSERT INTO assistant_messages (id,conversation_id,organization_id,role,content) VALUES ('um1','c1','o1','user','Build a project'),('am1','c1','o1','assistant','Planning preview'),('um2','c2','o2','user','Other request'),('am2','c2','o2','assistant','Other preview')")
run("INSERT INTO assistant_task_plans (id,organization_id,conversation_id,user_message_id,assistant_message_id,plan_json) VALUES ('plan1','o1','c1','um1','am1','{}')")
run("INSERT INTO assistant_task_runs (id,organization_id,conversation_id,execution_gate_json) VALUES ('plan1','o1','c1','{}')")
run("INSERT INTO assistant_task_steps (id,task_run_id,organization_id,task_order,specialist,objective,deliverable,depends_on_json) VALUES ('as1','plan1','o1',1,'planner','Plan safely','Plan','[]')")
run("INSERT INTO provider_credentials (id,organization_id,provider_id,label,encrypted_secret,secret_iv,secret_hint,created_by) VALUES ('cred1','o1','openai','test','cipher','iv','hint','u1')")
run("INSERT INTO auth_sessions (id,user_id,organization_id,token_hash,expires_at) VALUES ('sess1','u1','o1','hash-one','2099-01-01T00:00:00Z')")

# Parent-child, agent, workflow, artifact, memory, approval and usage relationships.
must_reject("cross-organization task agent", "INSERT INTO tasks (id,project_id,assigned_agent_id,title) VALUES ('bad-task-agent','p1','a2','Bad')")
must_reject("cross-project parent task", "INSERT INTO tasks (id,project_id,parent_task_id,title) VALUES ('bad-parent','p1','t2','Bad')")
must_reject("cross-project task dependency", "INSERT INTO task_dependencies (task_id,depends_on_task_id) VALUES ('t1','t2')")
must_reject("cross-project workflow step", "INSERT INTO workflow_steps (id,workflow_run_id,task_id,step_name) VALUES ('bad-ws','w1','t2','Bad')")
must_reject("cross-project artifact", "INSERT INTO artifacts (id,project_id,task_id,object_key,filename) VALUES ('bad-art','p1','t2','bad','bad.txt')")
must_reject("cross-organization memory", "INSERT INTO memories (id,organization_id,project_id,memory_type,content) VALUES ('bad-mem','o1','p2','project','Bad')")
must_reject("cross-organization approval", "INSERT INTO approvals (id,organization_id,project_id,action_type,action_payload,requested_by) VALUES ('bad-ap','o1','p2','workflow_run','{}','u1')")
must_reject("cross-organization usage", "INSERT INTO usage_ledger (id,organization_id,project_id,usage_status) VALUES ('bad-use','o1','p2','bad')")
must_reject("cross-organization execution job", "INSERT INTO execution_jobs (id,organization_id,project_id,workflow_run_id,created_by) VALUES ('bad-job','o1','p2','w2','u1')")
must_reject("cross-organization execution event", "INSERT INTO execution_events (id,organization_id,execution_job_id,workflow_run_id,event_type,message) VALUES ('bad-ev','o2','job1','w1','bad','bad')")
must_reject("cross-organization execution attempt", "INSERT INTO execution_attempts (id,organization_id,execution_job_id,attempt_number,idempotency_key) VALUES ('bad-att','o2','job1',1,'bad-key')")
must_reject("cross-organization assistant message", "INSERT INTO assistant_messages (id,conversation_id,organization_id,role,content) VALUES ('bad-msg','c1','o2','user','Bad')")
must_reject("cross-organization assistant plan", "INSERT INTO assistant_task_plans (id,organization_id,conversation_id,user_message_id,assistant_message_id,plan_json) VALUES ('bad-plan','o1','c1','um1','am2','{}')")
must_reject("cross-organization assistant run", "INSERT INTO assistant_task_runs (id,organization_id,conversation_id,execution_gate_json) VALUES ('plan1','o2','c2','{}')")
must_reject("cross-organization assistant step", "INSERT INTO assistant_task_steps (id,task_run_id,organization_id,task_order,specialist,objective,deliverable,depends_on_json) VALUES ('bad-as','plan1','o2',2,'planner','Bad','Bad','[]')")
must_reject("credential created by non-member", "INSERT INTO provider_credentials (id,organization_id,provider_id,label,encrypted_secret,secret_iv,secret_hint,created_by) VALUES ('bad-cred','o1','openai','bad','cipher','iv','hint','u2')")
must_reject("session for non-member", "INSERT INTO auth_sessions (id,user_id,organization_id,token_hash,expires_at) VALUES ('bad-session','u2','o1','bad-session-hash','2099-01-01T00:00:00Z')")

# A single active Owner cannot be demoted, suspended, deleted, or account-disabled.
must_reject("last active owner demotion", "UPDATE memberships SET role='admin' WHERE id='m1'")
must_reject("last active owner suspension", "UPDATE memberships SET status='suspended' WHERE id='m1'")
must_reject("last active owner deletion", "DELETE FROM memberships WHERE id='m1'")
must_reject("last active owner account disable", "UPDATE users SET status='disabled' WHERE id='u1'")

# A second active Owner allows a safe handoff or suspension of the first Owner.
run("INSERT INTO users (id, username, password_hash) VALUES ('u3','user-three','hash')")
run("INSERT INTO memberships (id,organization_id,user_id,role,status) VALUES ('m3','o1','u3','owner','active')")
run("UPDATE memberships SET role='admin' WHERE id='m1'")
run("UPDATE memberships SET role='owner' WHERE id='m1'")

must_reject("cross-organization task reassignment", "UPDATE tasks SET assigned_agent_id='a2' WHERE id='t1'")
must_reject("project tenant reassignment", "UPDATE projects SET organization_id='o2' WHERE id='p1'")
must_reject("agent tenant reassignment", "UPDATE agents SET organization_id='o2' WHERE id='a1'")
must_reject("workflow project reassignment", "UPDATE workflow_runs SET project_id='p2' WHERE id='w1'")

# Membership suspension must revoke only that organization's sessions.
run("INSERT INTO auth_sessions (id,user_id,organization_id,token_hash,expires_at) VALUES ('sess2','u2','o2','hash-two','2099-01-01T00:00:00Z')")
run("UPDATE memberships SET status='suspended' WHERE id='m1'")
assert run("SELECT COUNT(*) FROM auth_sessions WHERE id='sess1'").fetchone()[0] == 0
assert run("SELECT COUNT(*) FROM auth_sessions WHERE id='sess2'").fetchone()[0] == 1

# The repository-wide Thai-script prohibition remains enforced.
for path in ROOT.rglob("*"):
    if path.is_file() and ".git" not in path.parts:
        try:
            text = path.read_text(encoding="utf-8")
        except (UnicodeDecodeError, OSError):
            continue
        if any("\u0e00" <= char <= "\u0e7f" for char in text):
            raise AssertionError(f"Thai script found in {path.relative_to(ROOT)}")

print("✓ D1 tenant integrity and last-owner migrations apply to the full migration history.")
print("✓ Cross-organization and cross-project writes are rejected.")
print("✓ Membership suspension revokes only matching organization sessions.")
print("✓ The final active Owner cannot be demoted, suspended, deleted, or account-disabled.")
print("✓ Repository Thai-script prohibition remains intact.")
