import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync("src/index.ts", "utf8");
const start = source.indexOf("async function handleAgents(");
const end = source.indexOf("\nasync function handleWorkflows(", start + 10);
assert.ok(start >= 0 && end > start, "agent API handler must exist");
const handler = source.slice(start, end);

assert.match(
  handler,
  /\(SELECT COUNT\(\*\) FROM tasks t JOIN projects tp ON tp\.id = t\.project_id WHERE t\.assigned_agent_id = a\.id AND tp\.organization_id = a\.organization_id\) AS assigned_task_count/,
  "agent task counts must include only tasks belonging to the agent's organization"
);
assert.match(
  handler,
  /FROM agents a\s+WHERE a\.organization_id = \?/,
  "agent listing must remain scoped to the authenticated organization"
);
assert.match(
  handler,
  /const user = await currentUser\(request, env\)[\s\S]*if \(!user\) return json\(\{ error: "Authentication required" \}, 401\)/,
  "agent API must require a server-side authenticated session"
);
assert.doesNotMatch(source, /[\u0E00-\u0E7F]/u, "Thai script is prohibited repository-wide");

console.log("✓ Agent task counts are scoped through the owning project's organization.");
