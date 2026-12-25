import assert from "node:assert/strict";
import {
  estimateWorkersAiNeurons,
  evaluateWorkersAiQuota,
  invokeWorkersAi
} from "../src/ai/workers-ai-adapter.ts";

const now = Date.parse("2026-12-26T12:00:00.000Z");
const freshFree = {
  accountPlan: "free",
  source: "cloudflare_dashboard_verified",
  observedAt: new Date(now - 60_000).toISOString(),
  dailyLimitNeurons: 10_000,
  usedNeurons: 2_000
};
const glmEstimate = estimateWorkersAiNeurons("@cf/zai-org/glm-4.7-flash", "hello world", 2048);
const gemmaEstimate = estimateWorkersAiNeurons("@cf/google/gemma-4-26b-a4b-it", "hello world", 2048);
assert.ok(glmEstimate > 0);
assert.ok(gemmaEstimate > 0);
assert.equal(estimateWorkersAiNeurons("paid-model", "hello", 100), null);
assert.equal(estimateWorkersAiNeurons("@cf/zai-org/glm-4.7-flash", "", 100), null);
assert.equal(estimateWorkersAiNeurons("@cf/zai-org/glm-4.7-flash", "hello", 0), null);

assert.equal(evaluateWorkersAiQuota(freshFree, glmEstimate, now).allowed, true);
assert.equal(evaluateWorkersAiQuota(null, glmEstimate, now).reason, "ACCOUNT_USAGE_SNAPSHOT_UNVERIFIED");
assert.equal(evaluateWorkersAiQuota({ ...freshFree, source: "unverified" }, glmEstimate, now).allowed, false);
assert.equal(evaluateWorkersAiQuota({ ...freshFree, accountPlan: "paid" }, glmEstimate, now).reason, "FREE_PLAN_REQUIRED_NO_PAID_OVERAGE");
assert.equal(evaluateWorkersAiQuota({ ...freshFree, observedAt: new Date(now - 6 * 60_000).toISOString() }, glmEstimate, now).reason, "ACCOUNT_USAGE_SNAPSHOT_STALE");
assert.equal(evaluateWorkersAiQuota({ ...freshFree, dailyLimitNeurons: 20_000 }, glmEstimate, now).reason, "ACCOUNT_USAGE_SNAPSHOT_INVALID");
assert.equal(evaluateWorkersAiQuota({ ...freshFree, usedNeurons: 9_500 }, 1, now).allowed, false);
assert.equal(evaluateWorkersAiQuota(freshFree, null, now).reason, "NEURON_ESTIMATE_REQUIRED");

let calls = 0;
const fakeBinding = { run: async () => { calls++; return { response: "should never run" }; } };
await assert.rejects(
  invokeWorkersAi(fakeBinding, "@cf/zai-org/glm-4.7-flash", { messages: [] }, {
    allowAiExecution: true, allowPaidModels: false, modelEnabled: true
  }),
  /AI_EXECUTION_BLOCKED:GLOBAL_EXECUTION_PAUSED/
);
assert.equal(calls, 0, "hard-disabled production gate must prevent provider invocation");
await assert.rejects(
  invokeWorkersAi(fakeBinding, "paid-model", { messages: [] }, {
    allowAiExecution: true, allowPaidModels: false, modelEnabled: true
  }),
  /AI_EXECUTION_BLOCKED/
);
assert.equal(calls, 0);
console.log("✓ Workers AI adapter is allowlist-only and hard-blocked; neuron preflight rejects stale, unknown, paid, and over-budget states.");
