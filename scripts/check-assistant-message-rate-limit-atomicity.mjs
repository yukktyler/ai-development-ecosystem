import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync("src/index.ts", "utf8");
const start = source.indexOf("async function handleAssistant(");
const end = source.indexOf("\nasync function ", start + 10);
assert.ok(start >= 0 && end > start, "assistant handler must exist");
const handler = source.slice(start, end);

assert.match(handler, /INSERT INTO assistant_messages \(id, conversation_id, organization_id, role, content, status\)[\s\S]*SELECT \?, \?, \?, 'user', \?, 'received'[\s\S]*SELECT COUNT\(\*\) FROM assistant_messages WHERE organization_id = \? AND role = 'user' AND created_at >= datetime\('now', '-1 minute'\)\) < 20/,
  "the one-minute organization message quota must be checked inside the user-message INSERT");
assert.match(handler, /const writeResults = await env\.DB\.batch\(\[[\s\S]*if \(\(writeResults\[0\]\?\.meta\?\.changes \|\| 0\) !== 1\) \{[\s\S]*return json\(\{ error: "Message limit reached[\s\S]*429/,
  "a quota-rejected atomic insert must return HTTP 429");
assert.match(handler, /DELETE FROM assistant_conversations WHERE id = \? AND organization_id = \?[\s\S]*NOT EXISTS \(SELECT 1 FROM assistant_messages/,
  "a conversation created for a rejected first message must be cleaned up if still empty");
assert.match(handler, /assistant', \?, 'blocked'[\s\S]*WHERE EXISTS \(SELECT 1 FROM assistant_messages WHERE id = \? AND organization_id = \? AND role = 'user'\)/,
  "assistant messages must only be written when the quota-checked user message exists");
assert.match(handler, /INSERT INTO assistant_task_plans[\s\S]*WHERE EXISTS \(SELECT 1 FROM assistant_messages WHERE id = \? AND organization_id = \? AND role = 'user'\)/,
  "task plans must not be created when the user message is rejected");
assert.match(handler, /INSERT INTO assistant_task_runs[\s\S]*WHERE EXISTS \(SELECT 1 FROM assistant_messages WHERE id = \? AND organization_id = \? AND role = 'user'\)/,
  "task runs must not be created when the user message is rejected");
assert.match(handler, /INSERT INTO assistant_task_steps[\s\S]*WHERE EXISTS \(SELECT 1 FROM assistant_task_runs WHERE id = \? AND organization_id = \?\)/,
  "specialist steps must depend on successful task-run creation");

console.log("✓ Assistant message rate limit is enforced atomically; rejected requests create no orphan assistant plan or task state.");
