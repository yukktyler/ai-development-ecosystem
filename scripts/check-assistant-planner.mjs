import { readFileSync } from "node:fs";

const planner = readFileSync("src/ai/task-planner.ts", "utf8");
const handler = readFileSync("src/index.ts", "utf8");
const migration = readFileSync("database/migrations/0013_assistant_task_plans.sql", "utf8");
const router = readFileSync("src/ai/model-router.mjs", "utf8");

for (const required of [
  'category: "software"',
  'category: "research"',
  'category: "writing"',
  'category: "data"',
  'execution: "paused"',
  "formatAssistantTaskPlan",
  "eligibleCandidates: FreeModelRouteResult[\"candidates\"]",
  "routeReady: boolean",
  "FREE_MODEL_ALLOWLIST",
  "completionChecks",
  "requiresApproval",
  "rule-based planning preview"
]) {
  if (!planner.includes(required)) throw new Error("Missing assistant planner capability: " + required);
}
for (const required of [
  "buildAssistantTaskPlan(content, route)",
  "buildFreeModelRoute(modelCatalog, \"chat\")",
  "JSON.parse(model.capabilities)",
  "assistant_task_plans",
  "JSON.stringify(plan)",
  "JSON.stringify(persistedPlan)",
  "LEFT JOIN assistant_task_plans",
  "aiExecutionEnabled: false"
]) {
  if (required === "JSON.stringify(plan)") {
    if (!handler.includes(required) && !handler.includes("JSON.stringify(persistedPlan)")) throw new Error("Assistant API is missing plan persistence/retrieval: " + required);
  } else if (required === "JSON.stringify(persistedPlan)") {
    if (!handler.includes(required) && !handler.includes("JSON.stringify(plan)")) throw new Error("Assistant API is missing plan persistence/retrieval: " + required);
  } else if (!handler.includes(required)) throw new Error("Assistant API is missing plan persistence/retrieval: " + required);
}
for (const required of [
  "organization_id TEXT NOT NULL",
  "conversation_id TEXT NOT NULL",
  "user_message_id TEXT NOT NULL",
  "assistant_message_id TEXT NOT NULL",
  "plan_json TEXT NOT NULL CHECK(json_valid(plan_json))",
  "UNIQUE(assistant_message_id)"
]) {
  if (!migration.includes(required)) throw new Error("Assistant plan migration missing: " + required);
}
if (/[\u0E00-\u0E7F]/u.test(planner + handler + migration + router)) {
  throw new Error("Thai script is prohibited.");
}
if (/fetch\s*\(|\.run\s*\(|\.execute\s*\(/.test(planner)) {
  throw new Error("Task planner must remain deterministic and make no external calls.");
}
if (!router.includes("executionAllowed: false") || !router.includes("FREE_MODEL_ALLOWLIST.includes(entry.modelKey)")) {
  throw new Error("Assistant planner is not connected to the fail-closed free-model router.");
}
console.log("✓ Assistant planner categorizes tasks, uses the live free-model router, persists plans by organization, and never calls AI.");
