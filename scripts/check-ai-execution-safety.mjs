import { readFileSync } from "node:fs";

const source = readFileSync("src/ai/execution-gate.ts", "utf8");
const migration = readFileSync("database/migrations/0012_workers_ai_free_model_catalog.sql", "utf8");
const apiSource = readFileSync("src/index.ts", "utf8");

for (const required of [
  "AI_EXECUTION_HARD_DISABLED = true",
  "FREE_ONLY_EXECUTION_APPROVED = false",
  '"@cf/zai-org/glm-4.7-flash"',
  '"@cf/google/gemma-4-26b-a4b-it"',
  'input.allowPaidModels',
  'input.providerAdapterKey !== "cloudflare_workers_ai"',
  "freeModelSet.has(input.modelKey)",
  'code: "GLOBAL_EXECUTION_PAUSED"'
]) {
  if (!source.includes(required)) throw new Error("Missing AI safety gate: " + required);
}

if (!/if \(allowAiExecution \|\| allowPaidModels\)[\s\S]*?return json\([\s\S]*?\}, 423\)/.test(apiSource)) {
  throw new Error("Usage policy API must reject attempts to enable AI or paid execution while the global gate is locked.");
}
for (const token of [
  `key: "free_only_owner_approval", passed: false`,
  `key: "authoritative_quota_telemetry", passed: false`,
  `key: "global_execution_lock", passed: false`,
  "No authoritative real-time Workers AI usage source is available",
  "The global AI execution lock remains hard-disabled."
]) if (!apiSource.includes(token)) throw new Error("Execution preflight must expose every global safety blocker: " + token);
if (/\u0E00-\u0E7F/u.test(source + migration + apiSource)) {
  throw new Error("Thai script is prohibited.");
}
if (/fetch\s*\(|\.run\s*\(|\.execute\s*\(/.test(source)) {
  throw new Error("Execution gate must not make provider or database calls.");
}
if (!/enabled\s*\)\s*\nSELECT[\s\S]*?,\s*0\s*\nFROM providers/i.test(migration)) {
  throw new Error("Free model catalog must remain disabled by default.");
}

console.log("✓ AI execution is fail-closed, free-model-only, and makes no provider calls.");
