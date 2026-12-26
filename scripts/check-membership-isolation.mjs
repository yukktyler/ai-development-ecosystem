import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const handler = readFileSync("src/index.ts", "utf8");
const migration = readFileSync("database/migrations/0016_organization_scoped_membership_status.sql", "utf8");
const sessionMigration = readFileSync("database/migrations/0017_organization_bound_sessions.sql", "utf8");
const loginUi = readFileSync("public/index.html", "utf8");
const appUi = readFileSync("public/app.js", "utf8");

assert.match(migration, /ALTER TABLE memberships[\s\S]*ADD COLUMN status TEXT NOT NULL DEFAULT 'active'/);
assert.match(migration, /UPDATE memberships[\s\S]*SELECT users\.status[\s\S]*WHERE users\.id = memberships\.user_id/);
assert.match(migration, /UPDATE users SET status = 'active'/);
assert.match(migration, /idx_memberships_org_status_role/);

assert.match(handler, /u\.status = 'active' AND m\.status = 'active'/);
assert.match(handler, /CASE WHEN u\.status <> 'active' THEN u\.status ELSE m\.status END AS status/);
assert.match(handler, /SELECT u\.id, m\.status, m\.role FROM users u JOIN memberships m/);
assert.match(handler, /m\.role = 'owner' AND m\.status = 'active' AND u\.status = 'active'/);
assert.match(handler, /UPDATE memberships SET role = \?, status = \? WHERE user_id = \? AND organization_id = \?/);
assert.doesNotMatch(handler, /UPDATE users SET status = \?/);
assert.doesNotMatch(handler, /DELETE FROM auth_sessions WHERE user_id = \?\)\.bind\(target\.id\)/);

// A session is bound to exactly one organization; existing sessions are backfilled.
assert.match(sessionMigration, /ALTER TABLE auth_sessions[\s\S]*ADD COLUMN organization_id TEXT REFERENCES organizations\(id\)/);
assert.match(sessionMigration, /UPDATE auth_sessions[\s\S]*SELECT m\.organization_id[\s\S]*WHERE m\.user_id = auth_sessions\.user_id AND m\.status = 'active'/);
assert.match(sessionMigration, /idx_auth_sessions_org_user_expiry/);
assert.match(handler, /INSERT INTO auth_sessions \(id, user_id, organization_id, token_hash, expires_at\)/);
assert.match(handler, /m\.organization_id = s\.organization_id/);
assert.match(handler, /requiresOrganizationSelection: true/);
assert.match(handler, /candidates\.find\(item => item\.organization_id ===/);
assert.match(handler, /DELETE FROM auth_sessions WHERE user_id = \? AND organization_id = \?/);
assert.match(handler, /DELETE FROM auth_sessions WHERE user_id = \? AND organization_id = \? AND \? <> 'active'/);
assert.match(handler, /UPDATE workflow_runs SET status = \?, finished_at[\s\S]*p\.organization_id = \?/);
assert.match(handler, /UPDATE tasks SET status = 'cancelled'[\s\S]*p\.organization_id = \?/);
assert.match(loginUi, /id="login-organization"/);
assert.match(appUi, /requiresOrganizationSelection/);
assert.match(appUi, /organizationId: \$\("login-organization"\)\.value/);

console.log("✓ Membership suspension and authentication sessions are organization-scoped; workspace selection, session revocation, and workflow decisions are isolated.");
