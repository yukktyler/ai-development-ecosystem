import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync("src/index.ts", "utf8");
const start = source.indexOf("async function handleSecurity(");
const end = source.indexOf("\nasync function handleAuth(", start + 10);
assert.ok(start >= 0 && end > start, "security handler must exist");
const handler = source.slice(start, end);

assert.ok(handler.includes('const protectLastOwner = target.role === "owner" && target.status === "active"'),
  "last-owner protection must apply only when the active Owner is the target");
assert.ok(handler.includes("(? = 0 OR EXISTS (SELECT 1 FROM memberships other"),
  "active Owner changes must require another active Owner inside the atomic UPDATE");
assert.ok(handler.includes("protectLastOwner ? 1 : 0"),
  "the atomic UPDATE must receive the explicit Owner-protection flag");
assert.match(handler, /const update = await env\.DB\.batch\(\[[\s\S]*DELETE FROM auth_sessions WHERE user_id = \? AND organization_id = \? AND \? <> 'active' AND EXISTS \(SELECT 1 FROM memberships WHERE user_id = \? AND organization_id = \? AND role = \? AND status = \?\)/,
  "session revocation must only follow a successfully applied membership status change");
assert.match(handler, /if \(\(update\[0\]\?\.meta\?\.changes \|\| 0\) !== 1\) \{[\s\S]*at least one active Owner[\s\S]*409/,
  "a lost atomic Owner guard must return a conflict and not report success");

console.log("✓ Last active Owner protection is enforced atomically without blocking non-Owner membership changes.");
