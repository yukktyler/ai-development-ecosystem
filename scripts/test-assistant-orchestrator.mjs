import assert from "node:assert/strict";
import { buildAssistantExecutionGraph } from "../src/ai/task-orchestrator.mjs";

const plan = {
  category: "software",
  steps: [
    { order: 1, specialist: "Architect", objective: "Inspect requirements", deliverable: "Architecture" },
    { order: 2, specialist: "Engineer", objective: "Implement safely", deliverable: "Code" },
    { order: 3, specialist: "QA", objective: "Validate changes", deliverable: "Test report" }
  ]
};
const id = "123e4567-e89b-42d3-a456-426614174000";
const graph = buildAssistantExecutionGraph(plan, id);
assert.equal(graph.status, "paused");
assert.equal(graph.executionAllowed, false);
assert.equal(graph.providerCallsAllowed, false);
assert.equal(graph.paidFallbackAllowed, false);
assert.deepEqual(graph.nextRunnableTaskIds, []);
assert.equal(graph.tasks.length, 3);
assert.deepEqual(graph.tasks[0].dependsOn, []);
assert.deepEqual(graph.tasks[1].dependsOn, [`${id}:task:1`]);
assert.deepEqual(graph.tasks[2].dependsOn, [`${id}:task:2`]);
assert.ok(graph.tasks.every(task => task.status === "blocked" && task.executionAllowed === false));
assert.throws(() => buildAssistantExecutionGraph({ ...plan, steps: [plan.steps[1]] }, id), /ordered/);
assert.throws(() => buildAssistantExecutionGraph(plan, "bad-id"), /identifier/);
assert.throws(() => buildAssistantExecutionGraph({ ...plan, category: "unknown" }, id), /valid assistant task plan/);
assert.throws(() => buildAssistantExecutionGraph({ ...plan, steps: [] }, id), /between 1 and 12/);
console.log("✓ Assistant orchestration graph validates dependencies and remains fail-closed.");
