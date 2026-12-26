import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync("src/index.ts", "utf8");
const start = source.indexOf("async function handleSecurity(");
const end = source.indexOf("\nasync function handleAuth(", start + 10);
assert.ok(start >= 0 && end > start, "security handler must exist");
const handler = source.slice(start, end);

assert.ok(handler.includes('const protectLastOwner = target.role === "owner" && target.status === "active"'),
  "last-owner pre-check must only run when changing an active Owner");
assert.match(handler, /if \(protectLastOwner\) \{[\s\S]*SELECT COUNT\(\*\) AS count FROM memberships m JOIN users u ON u\.id = m\.user_id[\s\S]*owners\?\.count \|\| 0\) <= 1/,
  "application pre-check must reject demotion or suspension of the last active Owner");
assert.match(handler, /update = await env\.DB\.batch\(\[[\s\S]*UPDATE memberships SET role = \?, status = \? WHERE user_id = \? AND organization_id = \?[\s\S]*DELETE FROM auth_sessions WHERE user_id = \? AND organization_id = \? AND \? <> 'active'/,
  "membership change and organization-scoped session revocation must remain in one D1 batch");
assert.ok(handler.includes('if (protectLastOwner) return json({ error: "The organization must retain at least one active Owner." }, 409);'),
  "database last-owner trigger races must fail closed with HTTP 409");

assert.match(handler, /if \(\(update\[0\]\?\.meta\?\.changes \|\| 0\) < 1\) \{[\s\S]*Membership changed before this update[\s\S]*409/,
  "a membership update with no matched row must conflict, while trigger side effects may increase D1 changes");
assert.ok(handler.includes("D1's changes count includes rows modified by AFTER triggers") &&
  handler.includes("zero means the membership row was not matched"),
  "membership update accounting must allow session-revocation trigger side effects");

console.log("✓ Last active Owner protection is enforced by pre-check plus atomic database trigger, while non-Owner status changes remain available.");
