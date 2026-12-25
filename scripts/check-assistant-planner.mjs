import { readFileSync } from "node:fs";

const planner = readFileSync("src/ai/task-planner.ts", "utf8");
const handler = readFileSync("src/index.ts", "utf8");
const migration = readFileSync("database/migrations/0013_assistant_task_plans.sql", "utf8");

for (const required of [
  'category: "software"',
  'category: "research"',
  'category: "writing"',
  'category: "data"',
  'modelCandidates: ["@cf/zai-org/glm-4.7-flash", "@cf/google/gemma-4-26b-a4b-it"]',
  'execution: "paused"',
  "formatAssistantTaskPlan",
  "completionChecks",
  "requiresApproval",
  "rule-based planning preview"
]) {
  if (!planner.includes(required)) throw new Error("Missing assistant planner capability: " + required);
}
for (const required of [
  "buildAssistantTaskPlan(content)",
  "assistant_task_plans",
  "JSON.stringify(plan)",
  "LEFT JOIN assistant_task_plans",
  "aiExecutionEnabled: false"
]) {
  if (!handler.includes(required)) throw new Error("Assistant API is missing plan persistence/retrieval: " + required);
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
if (/[\u0E00-\u0E7F]/u.test(planner + handler + migration)) {
  throw new Error("Thai script is prohibited.");
}
if (/fetch\s*\(|\.run\s*\(|\.execute\s*\(/.test(planner)) {
  throw new Error("Task planner must remain deterministic and make no external calls.");
}
console.log("✓ Assistant planner categorizes tasks, persists plans by organization, and never calls AI.");
