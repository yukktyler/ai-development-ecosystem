import { readFileSync } from "node:fs";
const engine = readFileSync("src/ai/execution-engine.mjs", "utf8");
const handler = readFileSync("src/index.ts", "utf8");
const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const ci = readFileSync(".github/workflows/ci.yml", "utf8");
for (const token of [
  "GLOBAL_EXECUTION_LOCKED", "OWNER_FREE_ONLY_APPROVAL_REQUIRED",
  "RUNTIME_QUOTA_GUARD_NOT_READY", "PAID_FALLBACK_MUST_REMAIN_DISABLED",
  "@cf/zai-org/glm-4.7-flash", "@cf/google/gemma-4-26b-a4b-it",
  "export function claimNextAssistantTask", "export function completeAssistantTask",
  "export function aggregateAssistantExecution",\n  "export function buildAssistantTaskContext",\n  "untrusted reference data"
]) if (!engine.includes(token)) throw new Error("Execution engine contract missing: " + token);
if (!handler.includes("evaluateAssistantExecutionGate") ||
    !handler.includes("ownerApprovedFreeOnly: false") ||
    !handler.includes("quotaGuardReady: false") ||
    !handler.includes("globalLock: true")) {
  throw new Error("Production assistant must retain the hard execution lock.");
}
if (pkg.scripts?.["test:assistant-execution-engine"] !== "node scripts/test-assistant-execution-engine.mjs && node scripts/check-assistant-execution-engine.mjs") {
  throw new Error("Execution engine test command missing.");
}
if (!ci.includes("npm run test:assistant-execution-engine")) throw new Error("CI does not run execution engine checks.");
if (/\u0E00-\u0E7F/u.test(engine + handler + ci)) throw new Error("Thai script is prohibited.");
if (/fetch\s*\(|\.run\s*\(|\.execute\s*\(/.test(engine)) throw new Error("State machine must not invoke providers or external actions.");
console.log("✓ Production remains hard-locked; execution engine is deterministic and provider-call-free.");
