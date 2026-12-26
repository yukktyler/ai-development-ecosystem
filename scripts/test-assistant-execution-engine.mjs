import assert from "node:assert/strict";
import { buildAssistantExecutionGraph } from "../src/ai/task-orchestrator.mjs";
import {
  aggregateAssistantExecution,
  buildAssistantTaskContext,
  claimNextAssistantTask,
  completeAssistantTask,
  evaluateAssistantExecutionGate
} from "../src/ai/execution-engine.mjs";

const id = "123e4567-e89b-42d3-a456-426614174000";
const plan = { category: "software", steps: [
  { order: 1, specialist: "Architect", objective: "Plan", deliverable: "Architecture" },
  { order: 2, specialist: "Engineer", objective: "Build", deliverable: "Code" },
  { order: 3, specialist: "QA", objective: "Test", deliverable: "QA report" }
] };
const original = buildAssistantExecutionGraph(plan, id);
const locked = evaluateAssistantExecutionGate({
  globalLock: true, ownerApprovedFreeOnly: false, quotaGuardReady: false,
  adapterReady: false, provider: "cloudflare_workers_ai",
  modelKey: "@cf/zai-org/glm-4.7-flash", paidFallbackAllowed: false
});
assert.equal(locked.allowed, false);
assert.ok(locked.blockers.includes("GLOBAL_EXECUTION_LOCKED"));
assert.ok(locked.blockers.includes("OWNER_FREE_ONLY_APPROVAL_REQUIRED"));
assert.ok(locked.blockers.includes("RUNTIME_QUOTA_GUARD_NOT_READY"));
assert.equal(claimNextAssistantTask(original, locked).claimedTask, null);
assert.equal(original.tasks[0].status, "blocked");

const gate = evaluateAssistantExecutionGate({
  globalLock: false, ownerApprovedFreeOnly: true, quotaGuardReady: true,
  adapterReady: true, provider: "cloudflare_workers_ai",
  modelKey: "@cf/zai-org/glm-4.7-flash", paidFallbackAllowed: false
});
assert.equal(gate.allowed, true);
let state = claimNextAssistantTask(original, gate);
assert.equal(state.claimedTask.order, 1);
assert.equal(state.graph.tasks[0].status, "running");
state = completeAssistantTask(state.graph, state.claimedTask.taskId, "Architecture ready", gate);
assert.equal(state.tasks[1].status, "ready");
assert.equal(state.executionAllowed, false);
state = claimNextAssistantTask(state, gate);
assert.equal(state.claimedTask.order, 2);
state = completeAssistantTask(state.graph, state.claimedTask.taskId, "Code ready", gate);
state = claimNextAssistantTask(state, gate);
assert.equal(state.claimedTask.order, 3);
state = completeAssistantTask(state.graph, state.claimedTask.taskId, "QA passed", gate);
assert.equal(state.status, "completed");
const result = aggregateAssistantExecution(state);
assert.equal(result.completed, true);
assert.equal(result.deliverables.length, 3);
assert.deepEqual(result.remainingTaskIds, []);
assert.equal(original.tasks[0].status, "blocked", "state transitions must be immutable");

assert.throws(() => claimNextAssistantTask(original, { ...gate, paidFallbackAllowed: true }), /safety gate/);
const nonAllowlisted = evaluateAssistantExecutionGate({
  globalLock: false, ownerApprovedFreeOnly: true, quotaGuardReady: true,
  adapterReady: true, provider: "openai", modelKey: "paid-model", paidFallbackAllowed: false
});
assert.equal(nonAllowlisted.allowed, false);
assert.ok(nonAllowlisted.blockers.includes("PROVIDER_NOT_ALLOWLISTED"));
assert.ok(nonAllowlisted.blockers.includes("MODEL_NOT_ALLOWLISTED"));
assert.equal(claimNextAssistantTask(original, nonAllowlisted).claimedTask, null);
assert.throws(() => completeAssistantTask(original, original.tasks[0].taskId, "No", gate), /running task/);
assert.throws(() => completeAssistantTask({ ...original, tasks: [{ ...original.tasks[0], status: "running" }, ...original.tasks.slice(1)] }, original.tasks[0].taskId, "", gate), /result/);

const firstContext = buildAssistantTaskContext(state, state.tasks[1].taskId);
assert.equal(firstContext.dependencyResults.length, 1);
assert.equal(firstContext.dependencyResults[0].result, "Architecture ready");
assert.equal(firstContext.providerCallAllowed, false);
assert.match(firstContext.trustBoundary, /untrusted reference data/);
assert.throws(() => buildAssistantTaskContext(original, original.tasks[1].taskId), /dependency tasks must succeed/);
assert.throws(() => buildAssistantTaskContext(state, "missing-task"), /does not exist/);
const oversizedState = { ...state, tasks: state.tasks.map((task, index) => index === 0 ? { ...task, result: "x".repeat(1500) } : task) };
assert.throws(() => buildAssistantTaskContext(oversizedState, state.tasks[1].taskId, 1000), /size limit/);

const graphTask = (taskId, dependsOn = []) => ({
  taskId, order: 1, specialist: "QA", objective: "Validate graph",
  deliverable: "Validation report", dependsOn, status: "blocked"
});
const malformedGraphs = [
  { ...original, tasks: [null] },
  { ...original, tasks: [graphTask("duplicate"), graphTask("duplicate")] },
  { ...original, tasks: [graphTask("self", ["self"])] },
  { ...original, tasks: [graphTask("unknown", ["missing"])] },
  { ...original, tasks: [graphTask("duplicate-dependency"), graphTask("child", ["duplicate-dependency", "duplicate-dependency"])] },
  { ...original, tasks: [graphTask("cycle-a", ["cycle-b"]), graphTask("cycle-b", ["cycle-a"])] }
];
for (const malformed of malformedGraphs) {
  assert.throws(() => claimNextAssistantTask(malformed, gate),
    /Execution graph|dependencies|task data|identifiers/);
}

console.log("✓ Execution state machine enforces approval, free-model allowlist, dependency context handoff, cycle rejection, and result aggregation.");
