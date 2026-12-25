import { readFileSync } from "node:fs";

const graph = readFileSync("src/ai/task-orchestrator.mjs", "utf8");
const handler = readFileSync("src/index.ts", "utf8");
const packageJson = JSON.parse(readFileSync("package.json", "utf8"));
const workflow = readFileSync(".github/workflows/ci.yml", "utf8");

for (const required of [
  'status: "paused"',
  'executionAllowed: false',
  'providerCallsAllowed: false',
  'paidFallbackAllowed: false',
  'status: "blocked"',
  "dependsOn",
  "nextRunnableTaskIds: []",
  "OWNER_APPROVAL_AND_RUNTIME_QUOTA_GUARD_REQUIRED"
]) {
  if (!graph.includes(required)) throw new Error("Orchestrator safety contract missing: " + required);
}
for (const required of [
  "buildAssistantExecutionGraph(plan, planId)",
  "orchestration",
  "JSON.stringify(persistedPlan)"
]) {
  if (!handler.includes(required)) throw new Error("Assistant API is not persisting the orchestration graph: " + required);
}
if (packageJson.scripts?.["test:assistant-orchestrator"] !== "node scripts/test-assistant-orchestrator.mjs && node scripts/check-assistant-orchestrator.mjs") {
  throw new Error("Missing assistant orchestrator test script.");
}
if (!workflow.includes("npm run test:assistant-orchestrator")) {
  throw new Error("CI does not run assistant orchestrator tests.");
}
if (/[\u0E00-\u0E7F]/u.test(graph + handler + packageJson.name + workflow)) {
  throw new Error("Thai script is prohibited.");
}
if (/fetch\s*\(|\.run\s*\(|\.execute\s*\(/.test(graph)) {
  throw new Error("Orchestrator metadata builder must not perform external execution.");
}
console.log("✓ Central task orchestration is connected, persisted, tested, and fail-closed.");
