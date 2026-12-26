import assert from "node:assert/strict";
import {
  estimateWorkersAiNeurons,
  evaluateWorkersAiQuota,
  reserveWorkersAiNeurons,
  invokeWorkersAi,
  serializeWorkersAiInput,
  snapshotWorkersAiInput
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

assert.equal(serializeWorkersAiInput({ messages: [{ role: "user", content: "hello" }] }),
  '{"messages":[{"role":"user","content":"hello"}]}');
const mutablePayload = { calls: 0 };
Object.defineProperty(mutablePayload, "message", {
  enumerable: true,
  get() { this.calls++; return this.calls === 1 ? "measured" : "changed-after-measurement"; }
});
const payloadSnapshot = snapshotWorkersAiInput(mutablePayload);
assert.equal(payloadSnapshot.serialized, '{"calls":0,"message":"measured"}');
assert.deepEqual(payloadSnapshot.input, { calls: 0, message: "measured" });
assert.equal(mutablePayload.calls, 1, "input accessors must not be re-evaluated after quota measurement");
const toJsonPayload = { toJSON() { return { prompt: "bounded snapshot" }; } };
assert.deepEqual(snapshotWorkersAiInput(toJsonPayload).input, { prompt: "bounded snapshot" });
assert.throws(() => snapshotWorkersAiInput({ toJSON: () => [] }), /JSON object/);
assert.throws(() => serializeWorkersAiInput({ payload: "x".repeat(1_048_576) }), /1 MiB safety limit/);
const circularInput = {};
circularInput.self = circularInput;
assert.throws(() => serializeWorkersAiInput(circularInput), /must be serializable/);
assert.throws(() => serializeWorkersAiInput([]), /must be an object/);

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
const blockedQuotaDb = fakeQuotaDb({ reserved_neurons: glmEstimate });
await assert.rejects(
  invokeWorkersAi(fakeBinding, blockedQuotaDb, freshFree, "@cf/zai-org/glm-4.7-flash", { messages: [] }, 2048, {
    allowAiExecution: true, allowPaidModels: false, modelEnabled: true
  }),
  /AI_EXECUTION_BLOCKED:GLOBAL_EXECUTION_PAUSED/
);
assert.equal(calls, 0, "hard-disabled production gate must prevent provider invocation");
assert.equal(blockedQuotaDb.calls.length, 0, "global lock must stop before reserving quota");
await assert.rejects(
  invokeWorkersAi(fakeBinding, blockedQuotaDb, freshFree, "paid-model", { messages: [] }, 2048, {
    allowAiExecution: true, allowPaidModels: false, modelEnabled: true
  }),
  /AI_EXECUTION_BLOCKED/
);
assert.equal(calls, 0);

function fakeQuotaDb(returnedRow) {
  const calls = [];
  return {
    calls,
    prepare(sql) {
      calls.push({ sql });
      return {
        bind(...values) {
          calls[calls.length - 1].values = values;
          return { first: async () => returnedRow };
        }
      };
    }
  };
}

const quotaDb = fakeQuotaDb({ reserved_neurons: glmEstimate });
const reserved = await reserveWorkersAiNeurons(quotaDb, freshFree, glmEstimate, now);
assert.equal(reserved.allowed, true);
assert.equal(reserved.reserved, true);
assert.equal(reserved.usageDay, "2026-12-26");
assert.equal(reserved.totalReservedNeurons, glmEstimate);
assert.equal(quotaDb.calls.length, 1);
assert.match(quotaDb.calls[0].sql, /ON CONFLICT\(usage_day\) DO UPDATE/);
assert.match(quotaDb.calls[0].sql, /RETURNING reserved_neurons/);
assert.deepEqual(quotaDb.calls[0].values, [
  "2026-12-26", freshFree.observedAt, 10000, 2000, glmEstimate
]);

const staleDb = fakeQuotaDb({ reserved_neurons: glmEstimate });
const staleReservation = await reserveWorkersAiNeurons(
  staleDb, { ...freshFree, observedAt: new Date(now - 6 * 60_000).toISOString() }, glmEstimate, now
);
assert.equal(staleReservation.reserved, false);
assert.equal(staleDb.calls.length, 0, "stale dashboard snapshots must never reserve quota");

const raceDb = fakeQuotaDb(null);
const exhausted = await reserveWorkersAiNeurons(raceDb, freshFree, glmEstimate, now);
assert.equal(exhausted.allowed, false);
assert.equal(exhausted.reserved, false);
assert.equal(exhausted.reason, "DAILY_QUOTA_RESERVATION_LIMIT_REACHED");

const paidDb = fakeQuotaDb({ reserved_neurons: glmEstimate });
const paidReservation = await reserveWorkersAiNeurons(paidDb, { ...freshFree, accountPlan: "paid" }, glmEstimate, now);
assert.equal(paidReservation.reserved, false);
assert.equal(paidDb.calls.length, 0);

console.log("✓ Workers AI adapter remains hard-blocked; quota estimates, fail-closed snapshots, and atomic daily reservations pass.");
