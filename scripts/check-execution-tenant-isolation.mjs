import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync("src/index.ts", "utf8");
const start = source.indexOf("async function handleExecutions(");
const end = source.indexOf("async function handleUsagePolicy(", start);
assert.ok(start >= 0 && end > start, "execution API handler must exist");
const handler = source.slice(start, end);

assert.match(handler, /FROM execution_jobs j JOIN projects p ON p\.id = j\.project_id AND p\.organization_id = j\.organization_id[\s\S]*JOIN workflow_runs w ON w\.id = j\.workflow_run_id AND w\.organization_id = j\.organization_id[\s\S]*WHERE \$\{conditions\.join/);
assert.match(handler, /JOIN workflow_runs w ON w\.id = ws\.workflow_run_id AND w\.organization_id = \?[\s\S]*JOIN projects p ON p\.id = w\.project_id AND p\.organization_id = w\.organization_id[\s\S]*WHERE ws\.workflow_run_id = \([\s\S]*execution_jobs WHERE id = \? AND organization_id = \?/);
assert.match(handler, /JOIN workflow_runs w ON w\.id = j\.workflow_run_id AND w\.organization_id = j\.organization_id[\s\S]*JOIN projects p ON p\.id = j\.project_id AND p\.organization_id = j\.organization_id[\s\S]*WHERE j\.id = \? AND j\.organization_id = \?/);
assert.match(handler, /FROM execution_events WHERE execution_job_id = \? AND organization_id = \?/);
assert.match(handler, /FROM execution_attempts WHERE execution_job_id = \? AND organization_id = \?/);

console.log("✓ Execution list, detail, log, event, and attempt reads are bound to the owning organization.");
