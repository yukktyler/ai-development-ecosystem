import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync("src/index.ts", "utf8");
function section(name, nextName) {
  const start = source.indexOf(`async function ${name}(`);
  const end = nextName ? source.indexOf(`\nasync function ${nextName}(`, start + 10) : source.length;
  assert.ok(start >= 0 && end > start, `${name} must exist`);
  return source.slice(start, end);
}

const recovery = section("recoverExpiredExecutions", "executeScheduledDryRunRetries");
assert.match(recovery, /UPDATE tasks[\s\S]*JOIN workflow_runs wr ON wr\.id = ws\.workflow_run_id JOIN projects p ON p\.id = wr\.project_id JOIN tasks t ON t\.id = ws\.task_id AND t\.project_id = p\.id[\s\S]*p\.organization_id = \?/,
  "expired-execution task updates must join the owning organization and project");
assert.match(recovery, /UPDATE workflow_steps[\s\S]*p\.organization_id = \?[\s\S]*UPDATE workflow_runs[\s\S]*p\.organization_id = \?/,
  "expired-execution step and workflow updates must verify the owning project organization");
assert.match(recovery, /\.bind\(job\.workflow_run_id, job\.organization_id, job\.id, job\.organization_id\)/,
  "expired-execution tenant predicates must bind the job organization");

const scheduled = section("executeScheduledDryRunRetries", "scheduleDueExecutionRetries");
assert.match(scheduled, /UPDATE tasks[\s\S]*JOIN workflow_runs wr ON wr\.id = ws\.workflow_run_id JOIN projects p ON p\.id = wr\.project_id JOIN tasks t ON t\.id = ws\.task_id AND t\.project_id = p\.id[\s\S]*p\.organization_id = \?/,
  "scheduled dry-run task updates must join the owning organization and project");
assert.match(scheduled, /UPDATE workflow_steps[\s\S]*p\.organization_id = \?[\s\S]*UPDATE workflow_runs[\s\S]*p\.organization_id = \?/,
  "scheduled dry-run step and workflow updates must verify the owning project organization");
assert.match(scheduled, /\.bind\(preview, job\.workflow_run_id, job\.organization_id, job\.id, job\.organization_id\)/,
  "scheduled dry-run tenant predicates must bind the job organization");
assert.match(scheduled, /WHERE EXISTS \(SELECT 1 FROM execution_attempts\s+WHERE id = \\? AND organization_id = \\?\s+AND execution_job_id = \\? AND status = 'started'\)/,
  "scheduled retry start events must verify attempt organization and owning execution job");
assert.match(scheduled, /attemptId, job\.organization_id, job\.id\)/,
  "scheduled retry start event must bind both organization and execution job identifiers");

const retry = section("scheduleDueExecutionRetries", null);
assert.match(retry, /UPDATE tasks[\s\S]*JOIN workflow_runs wr ON wr\.id = ws\.workflow_run_id JOIN projects p ON p\.id = wr\.project_id JOIN tasks t ON t\.id = ws\.task_id AND t\.project_id = p\.id[\s\S]*p\.organization_id = \?/,
  "retry task updates must join the owning organization and project");
assert.match(retry, /UPDATE workflow_steps[\s\S]*p\.organization_id = \?[\s\S]*UPDATE workflow_runs[\s\S]*p\.organization_id = \?/,
  "retry step and workflow updates must verify the owning project organization");
assert.match(retry, /\.bind\(job\.workflow_run_id, job\.organization_id, job\.id, job\.organization_id, nextRetryCount, eventId, job\.organization_id\)/,
  "retry step and task tenant predicates must bind organization identifiers");
assert.doesNotMatch(source, /[\u0E00-\u0E7F]/u, "Thai script is prohibited repository-wide");

console.log("✓ Scheduled execution recovery, dry-run, and retry updates are organization-bound.");
