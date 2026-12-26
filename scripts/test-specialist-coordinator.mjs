import assert from "node:assert/strict";
import { coordinateAssistantTasks } from "../src/ai/specialist-coordinator.mjs";

const planId = "22222222-2222-4222-8222-222222222222";
const graph = {
  version: 1,
  planId,
  mode: "sequential",
  status: "paused",
  executionAllowed: false,
  providerCallsAllowed: false,
  paidFallbackAllowed: false,
  tasks: [
    { taskId: planId + ":task:1", order: 1, specialist: "Researcher", objective: "Gather evidence", deliverable: "Evidence", dependsOn: [], status: "blocked" },
    { taskId: planId + ":task:2", order: 2, specialist: "Analyst", objective: "Analyze evidence", deliverable: "Analysis", dependsOn: [planId + ":task:1"], status: "blocked" },
    { taskId: planId + ":task:3", order: 3, specialist: "Writer", objective: "Write final result", deliverable: "Final answer", dependsOn: [planId + ":task:2"], status: "blocked" }
  ]
};
const gate = {
  allowed: true,
  mode: "free_only",
  provider: "cloudflare_workers_ai",
  modelKey: "@cf/zai-org/glm-4.7-flash",
  paidFallbackAllowed: false
};
const received = [];
const result = await coordinateAssistantTasks(graph, gate, async ({ task, context, provider, modelKey, signal, idempotencyKey }) => {
  received.push({ specialist: task.specialist, context, provider, modelKey, signal, idempotencyKey });
  return task.order === 1 ? "Verified source findings" :
    task.order === 2 ? "Analysis of verified source findings" : "Final answer grounded in analysis";
});
assert.equal(result.completed, true);
assert.equal(result.graph.status, "completed");
assert.equal(result.deliverables.length, 3);
assert.equal(received.length, 3);
assert.equal(received[0].context.dependencyResults.length, 0);
assert.equal(received[1].context.dependencyResults[0].result, "Verified source findings");
assert.equal(received[2].context.dependencyResults[0].result, "Analysis of verified source findings");
assert.ok(received.every(item => item.provider === "cloudflare_workers_ai"));
assert.ok(received.every(item => item.modelKey === gate.modelKey));
assert.ok(received.every(item => item.idempotencyKey));
assert.equal(result.graph.providerCallsAllowed, false);
assert.equal(result.graph.paidFallbackAllowed, false);

let blockedCalls = 0;
const blocked = await coordinateAssistantTasks(graph, { ...gate, allowed: false }, async () => {
  blockedCalls++;
  return "must not run";
});
assert.equal(blocked.completed, false);
assert.equal(blocked.blockedReason, "EXECUTION_GATE_BLOCKED");
assert.equal(blockedCalls, 0);

let failedCalls = 0;
const failed = await coordinateAssistantTasks(graph, gate, async () => {
  failedCalls++;
  if (failedCalls === 2) throw new Error("mock failure");
  return "first specialist result";
}, { maxAttempts: 1 });
assert.equal(failed.completed, false);
assert.equal(failed.graph.status, "failed");
assert.equal(failed.graph.tasks[1].status, "failed");
assert.equal(failed.failedTaskId, planId + ":task:2");
assert.equal(failedCalls, 2);
assert.equal(failed.graph.providerCallsAllowed, false);
assert.equal(failed.graph.paidFallbackAllowed, false);

const retryAttempts = [];
const retried = await coordinateAssistantTasks(graph, gate, async ({ task, attempt }) => {
  if (task.order === 1) {
    retryAttempts.push(attempt);
    if (attempt === 1) throw new Error("transient mock failure");
  }
  return "success after retry";
}, { maxAttempts: 2, retryDelayMs: 0 });
assert.deepEqual(retryAttempts, [1, 2]);
assert.equal(retried.completed, true);

await assert.rejects(
  coordinateAssistantTasks(graph, { ...gate, paidFallbackAllowed: true }, async () => "bad"),
  /strict free-only execution gate/
);
const invalidOutput = await coordinateAssistantTasks(graph, gate, async () => "x".repeat(20001));
assert.equal(invalidOutput.completed, false);
assert.equal(invalidOutput.blockedReason, "SPECIALIST_OUTPUT_INVALID");
assert.equal(invalidOutput.graph.tasks[0].status, "failed");

let timeoutCalls = 0;
const timedOut = await coordinateAssistantTasks(graph, gate, async ({ signal }) => {
  timeoutCalls++;
  return new Promise((resolve, reject) => {
    signal.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
  });
}, { timeoutMs: 100, maxAttempts: 2 });
assert.equal(timedOut.blockedReason, "SPECIALIST_TIMEOUT");
assert.equal(timedOut.graph.tasks[0].failureCode, "SPECIALIST_TIMEOUT");
assert.equal(timeoutCalls, 1);

const controller = new AbortController();
controller.abort();
let cancelledCalls = 0;
const cancelled = await coordinateAssistantTasks(graph, gate, async () => {
  cancelledCalls++;
  return "must not run";
}, { signal: controller.signal });
assert.equal(cancelled.blockedReason, "SPECIALIST_EXECUTION_CANCELLED");
assert.equal(cancelledCalls, 0);

console.log("✓ Sequential specialist coordination enforces free-only gates, bounded retries/timeouts, cancellation, idempotency keys and output limits.");
