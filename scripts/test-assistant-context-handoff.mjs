import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildAssistantTaskContext } from "../src/ai/execution-engine.mjs";

const planId = "11111111-1111-4111-8111-111111111111";
const graph = {
  version: 1,
  planId,
  tasks: [
    { taskId: planId + ":task:1", order: 1, specialist: "Research", objective: "Collect facts", deliverable: "Evidence summary", dependsOn: [], status: "succeeded", result: "Source A supports the claim." },
    { taskId: planId + ":task:2", order: 2, specialist: "Analyst", objective: "Evaluate the evidence", deliverable: "Analysis", dependsOn: [planId + ":task:1"], status: "ready" }
  ]
};
const firstTaskPreview = buildAssistantTaskContext({
  version: 1,
  planId,
  tasks: [{ taskId: planId + ":task:1", order: 1, specialist: "Research", objective: "Collect facts", deliverable: "Evidence summary", dependsOn: [], status: "blocked" }]
}, planId + ":task:1");
assert.equal(firstTaskPreview.specialist, "Research");
assert.equal(firstTaskPreview.dependencyResults.length, 0);
assert.equal(firstTaskPreview.providerCallAllowed, false);

const context = buildAssistantTaskContext(graph, planId + ":task:2");
assert.equal(context.specialist, "Analyst");
assert.equal(context.dependencyResults.length, 1);
assert.equal(context.dependencyResults[0].result, "Source A supports the claim.");
assert.match(context.trustBoundary, /untrusted reference data/);
assert.equal(context.providerCallAllowed, false);
assert.throws(
  () => buildAssistantTaskContext({ ...graph, tasks: graph.tasks.map(task => ({ ...task, status: task.order === 1 ? "running" : "ready" })) }, planId + ":task:2"),
  /All direct dependency tasks must succeed/
);
assert.throws(() => buildAssistantTaskContext(graph, planId + ":task:99"), /Task does not exist/);
const oversizedGraph = { ...graph, tasks: graph.tasks.map(task => task.order === 1 ? { ...task, result: "x".repeat(1200) } : task) };
assert.throws(() => buildAssistantTaskContext(oversizedGraph, planId + ":task:2", 1000), /context exceeds/);

const source = readFileSync("src/index.ts", "utf8");
for (const token of [
  'path.match(/^\\/api\\/assistant\\/plans\\/',
  'WHERE id = ? AND organization_id = ?',
  'WHERE task_run_id = ? AND organization_id = ?',
  'buildAssistantTaskContext({ version: 1, planId: run.id, tasks }, task.taskId)',
  'providerCallAllowed: false',
  'aiExecutionEnabled: false',
  'TASK_NOT_READY',
  'const previewOnly = task.status === "blocked" && task.dependsOn.length === 0',
  'run.status === "paused" && run.provider_calls_allowed === 0 && run.paid_fallback_allowed === 0',
  'previewOnly, providerCallAllowed: false'
]) assert.ok(source.includes(token), token);
if (/\u0E00-\u0E7F/u.test(source)) throw new Error("Thai script is prohibited.");
console.log("✓ Specialist context handoff is tenant-scoped, dependency-gated, bounded, and explicitly non-executing.");
