import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync("src/index.ts", "utf8");
const start = source.indexOf("async function handleSecurity(");
const end = source.indexOf("\nasync function handleExecutions(", start + 10);
assert.ok(start >= 0 && end > start, "security handler must exist");
const handler = source.slice(start, end);

assert.match(handler, /UPDATE memberships SET role = \?, status = \? WHERE user_id = \? AND organization_id = \? AND \(role <> 'owner' OR status <> 'active' OR \(\? = 'owner' AND \? = 'active'\) OR \(SELECT COUNT\(\*\) FROM memberships other JOIN users owner_user ON owner_user\.id = other\.user_id WHERE other\.organization_id = memberships\.organization_id AND other\.user_id <> memberships\.user_id AND other\.role = 'owner' AND other\.status = 'active' AND owner_user\.status = 'active'\) >= 1\)/,
  "last active Owner demotion/suspension must be guarded inside the atomic UPDATE");
assert.match(handler, /const update = await env\.DB\.batch\(\[[\s\S]*DELETE FROM auth_sessions WHERE user_id = \? AND organization_id = \? AND \? <> 'active' AND EXISTS \(SELECT 1 FROM memberships WHERE user_id = \? AND organization_id = \? AND role = \? AND status = \?\)/,
  "session revocation must only follow a successfully applied membership status change");
assert.match(handler, /if \(\(update\[0\]\?\.meta\?\.changes \|\| 0\) !== 1\) \{[\s\S]*at least one active Owner[\s\S]*409/,
  "a lost atomic Owner guard must return a conflict and not report success");

console.log("✓ Last active Owner protection is enforced atomically with organization-scoped session revocation.");
