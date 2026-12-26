import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync("src/index.ts", "utf8");
function section(name, nextName) {
  const start = source.indexOf(`async function ${name}(`);
  const end = source.indexOf(`\\nasync function ${nextName}(`, start + 10);
  assert.ok(start >= 0 && end > start, `${name} handler must exist`);
  return source.slice(start, end);
}

const workflows = section("handleWorkflows", "handleExecutions");
assert.match(workflows, /workflow_steps s JOIN workflow_runs wr ON wr\.id = s\.workflow_run_id JOIN projects p ON p\.id = wr\.project_id[\s\S]*t\.project_id = p\.id[\s\S]*a\.organization_id = p\.organization_id[\s\S]*WHERE s\.workflow_run_id = \? AND p\.organization_id = \?/,
  "workflow detail steps, tasks, and agents must be bound to the authenticated organization");
assert.match(workflows, /INSERT INTO execution_jobs[\s\S]*JOIN projects p ON p\.id = w\.project_id[\s\S]*p\.organization_id = \?/,
  "enqueue must only create jobs for a workflow owned by the authenticated organization");
assert.match(workflows, /UPDATE workflow_runs SET status = 'queued'[\s\S]*j\.workflow_run_id = workflow_runs\.id[\s\S]*j\.organization_id = p\.organization_id/,
  "enqueue workflow transition must match the organization's execution job");
assert.match(workflows, /UPDATE tasks SET status = 'queued'[\s\S]*p\.organization_id = \?[\s\S]*j\.organization_id = \?[\s\S]*j\.workflow_run_id = \?/,
  "enqueue task updates must be organization-bound");
assert.match(workflows, /UPDATE workflow_steps SET status = 'queued'[\s\S]*p\.organization_id = \?[\s\S]*j\.organization_id = \?[\s\S]*j\.workflow_run_id = \?/,
  "enqueue step updates must be organization-bound");

const executions = section("handleExecutions", "handleUsagePolicy");
assert.match(executions, /UPDATE tasks SET status = 'review'[\s\S]*p\.organization_id = \?[\s\S]*j\.organization_id = \?[\s\S]*j\.workflow_run_id = \?/,
  "dry-run task updates must match the owning organization and workflow");
assert.match(executions, /UPDATE workflow_steps SET status = 'review'[\s\S]*j\.organization_id = \?[\s\S]*j\.workflow_run_id = workflow_steps\.workflow_run_id[\s\S]*p\.organization_id = j\.organization_id/,
  "dry-run step updates must match the owning organization and workflow");
assert.match(executions, /UPDATE workflow_runs SET status = 'review'[\s\S]*j\.organization_id = \?[\s\S]*j\.workflow_run_id = workflow_runs\.id[\s\S]*j\.organization_id = p\.organization_id/,
  "dry-run workflow updates must match the owning organization");
assert.match(executions, /UPDATE execution_attempts[\s\S]*WHERE id = \? AND organization_id = \? AND status = 'started'[\s\S]*j\.organization_id = \?[\s\S]*p\.organization_id = j\.organization_id/,
  "attempt completion must be organization-bound");
assert.match(executions, /UPDATE tasks SET status = 'queued'[\s\S]*p\.organization_id = \?[\s\S]*j\.organization_id = \?[\s\S]*j\.workflow_run_id = \?/,
  "retry task updates must match the owning organization and workflow");
assert.match(executions, /UPDATE workflow_steps SET status = 'queued'[\s\S]*j\.organization_id = \?[\s\S]*j\.workflow_run_id = workflow_steps\.workflow_run_id[\s\S]*p\.organization_id = j\.organization_id/,
  "retry step updates must match the owning organization and workflow");
assert.match(executions, /UPDATE workflow_runs SET status = 'queued'[\s\S]*j\.organization_id = \?[\s\S]*j\.workflow_run_id = workflow_runs\.id[\s\S]*p\.organization_id = j\.organization_id/,
  "retry workflow updates must match the owning organization");
assert.match(executions, /UPDATE tasks SET status = 'cancelled'[\s\S]*j\.organization_id = e\.organization_id[\s\S]*j\.workflow_run_id = \?[\s\S]*p\.organization_id = e\.organization_id/,
  "cancel task updates must match the owning organization and workflow");
assert.match(executions, /UPDATE workflow_steps SET status = 'cancelled'[\s\S]*j\.organization_id = e\.organization_id[\s\S]*j\.workflow_run_id = workflow_steps\.workflow_run_id[\s\S]*p\.organization_id = e\.organization_id/,
  "cancel step updates must match the owning organization and workflow");
assert.match(executions, /UPDATE workflow_runs SET status = 'cancelled'[\s\S]*j\.organization_id = e\.organization_id[\s\S]*j\.workflow_run_id = workflow_runs\.id[\s\S]*p\.organization_id = e\.organization_id/,
  "cancel workflow updates must match the owning organization and workflow");

console.log("✓ Workflow detail, enqueue, dry-run, retry, and cancel are bound to organization-owned project/workflow records.");
