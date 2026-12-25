import { readFileSync } from "node:fs";
const adapter = readFileSync("src/ai/workers-ai-adapter.ts", "utf8");
const gate = readFileSync("src/ai/execution-gate.ts", "utf8");
const handler = readFileSync("src/index.ts", "utf8");
const ci = readFileSync(".github/workflows/ci.yml", "utf8");
const pkg = JSON.parse(readFileSync("package.json", "utf8"));
for (const token of [
  "estimateWorkersAiNeurons", "evaluateWorkersAiQuota", "reserveWorkersAiNeurons", "invokeWorkersAi",
  "ACCOUNT_USAGE_SNAPSHOT_UNVERIFIED", "FREE_PLAN_REQUIRED_NO_PAID_OVERAGE",
  "SAFETY_BUFFER_NEURONS = 1000", "ON CONFLICT(usage_day) DO UPDATE", "DAILY_QUOTA_RESERVATION_LIMIT_REACHED", "binding.run(gate.modelKey, input)"
]) if (!adapter.includes(token)) throw new Error("Workers AI adapter/quota contract missing: " + token);
if (!gate.includes("AI_EXECUTION_HARD_DISABLED = true") ||
    !gate.includes("FREE_ONLY_EXECUTION_APPROVED = false")) throw new Error("Global execution hard lock must remain disabled.");
if (!handler.includes("globalLock: true") ||
    !handler.includes("ownerApprovedFreeOnly: false") ||
    !handler.includes("quotaGuardReady: false") ||
    !handler.includes("adapterReady: false")) throw new Error("Central assistant production execution gate must remain closed.");
if (/invokeWorkersAi\s*\(/.test(handler)) throw new Error("Provider adapter must not be connected to production routes.");
if (pkg.scripts?.["test:workers-ai-adapter"] !== "node --experimental-strip-types scripts/test-workers-ai-adapter.mjs && node scripts/check-workers-ai-adapter.mjs") throw new Error("Adapter test command missing.");
if (!ci.includes("npm run test:workers-ai-adapter")) throw new Error("CI must run adapter safety tests.");
if (/\u0E00-\u0E7F/u.test(adapter + handler + ci)) throw new Error("Thai script is prohibited.");
console.log("✓ Workers AI adapter remains disconnected and hard-blocked; no paid fallback or production inference path exists.");
