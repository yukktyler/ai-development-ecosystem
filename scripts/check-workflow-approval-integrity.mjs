import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync("src/index.ts", "utf8");
const start = source.indexOf('const decisionMatch = path.match(');
const end = source.indexOf('const enqueueMatch = path.match(', start);
assert.ok(start >= 0 && end > start, "workflow decision route must exist");
const route = source.slice(start, end);

assert.match(route, /status = \?, finished_at = CASE WHEN \? = 'rejected'[\s\S]*status = 'pending_approval'/,
  "only a pending workflow may transition");
assert.match(route, /EXISTS \(SELECT 1 FROM approvals a WHERE a\.id = \? AND a\.organization_id = \? AND a\.status = 'pending'\)/,
  "workflow transition must require its pending organization approval");
assert.match(route, /UPDATE approvals SET status = \?, reviewed_by = \?[\s\S]*AND status = 'pending' AND EXISTS \(SELECT 1 FROM workflow_runs w JOIN projects p ON p\.id = w\.project_id WHERE w\.id = \? AND w\.status = \? AND p\.organization_id = \?\)/,
  "approval resolution must follow the matching workflow transition");
assert.match(route, /const transition = await env\.DB\.batch\(statements\)/,
  "workflow and approval state must be committed in one D1 batch");
assert.match(route, /transition\[0\].*meta\?\.changes.*!== 1[\s\S]*transition\[1\].*meta\?\.changes.*!== 1[\s\S]*return json\(\{ error: .*\}, 409\)/,
  "a stale or concurrent decision must return conflict");
assert.match(route, /a\.status = 'rejected' AND a\.reviewed_by = \?/,
  "rejection cleanup must require the committed rejection by the current reviewer");
assert.doesNotMatch(route, /UPDATE workflow_runs SET status = \?, finished_at = CASE WHEN \? = 'rejected' THEN CURRENT_TIMESTAMP ELSE finished_at END WHERE id = \? AND EXISTS/,
  "workflow state must never be overwritten without a pending-state guard");

console.log("✓ Workflow approvals use atomic pending-state transitions; concurrent or stale decisions conflict and rejection cleanup is gated.");
