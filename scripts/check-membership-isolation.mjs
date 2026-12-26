import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const handler = readFileSync("src/index.ts", "utf8");
const migration = readFileSync("database/migrations/0016_organization_scoped_membership_status.sql", "utf8");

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

console.log("✓ Membership suspension is organization-scoped; global account status and other organization memberships are preserved.");
