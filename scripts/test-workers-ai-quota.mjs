import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration = await readFile(new URL("../database/migrations/0021_workers_ai_quota_reservation_ledger.sql", import.meta.url), "utf8");
const source = await readFile(new URL("../src/ai/workers-ai-quota.mjs", import.meta.url), "utf8");
const gate = await readFile(new URL("../src/ai/execution-gate.ts", import.meta.url), "utf8");

assert.ok(migration.includes("request_id TEXT NOT NULL UNIQUE"));
assert.ok(migration.includes("REFERENCES workers_ai_quota_daily_reservations"));
assert.ok(migration.includes("actual_neurons BETWEEN 0 AND reserved_neurons"));
assert.ok(source.includes("cloudflare_dashboard_verified"));
assert.ok(source.includes("observed_used_neurons + reserved_neurons + ? <= daily_limit_neurons"));
assert.ok(source.includes("NOT EXISTS"));
assert.ok(source.includes("changes() = 1"));
assert.ok(source.includes("ACTUAL_USAGE_EXCEEDS_RESERVATION"));
assert.ok(source.includes("QUOTA_SNAPSHOT_MISSING_OR_LIMIT_REACHED"));
assert.ok(gate.includes("AI_EXECUTION_HARD_DISABLED = true"));
assert.ok(gate.includes("FREE_ONLY_EXECUTION_APPROVED = false"));
assert.ok(gate.includes('if (input.allowPaidModels) return { allowed: false, code: "PAID_MODELS_FORBIDDEN" }'));
assert.ok(gate.includes('providerAdapterKey !== "cloudflare_workers_ai"'));
console.log("Workers AI quota reservation safety checks passed.");
