import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration = await readFile(new URL("../database/migrations/0021_workers_ai_quota_reservation_ledger.sql", import.meta.url), "utf8");
const source = await readFile(new URL("../src/ai/workers-ai-quota.mjs", import.meta.url), "utf8");
const gate = await readFile(new URL("../src/ai/execution-gate.ts", import.meta.url), "utf8");

assert.match(migration, /request_id TEXT NOT NULL UNIQUE/);
assert.match(migration, /REFERENCES workers_ai_quota_daily_reservations/);
assert.match(migration, /CHECK\\(actual_neurons IS NULL OR actual_neurons BETWEEN 0 AND reserved_neurons\\)/);
assert.match(source, /cloudflare_dashboard_verified/);
assert.match(source, /observed_used_neurons \\+ reserved_neurons \\+ \\? <= daily_limit_neurons/);
assert.match(source, /NOT EXISTS \\([\\s\\S]*request_id = \\?/);
assert.match(source, /changes\\(\\) = 1/);
assert.match(source, /ACTUAL_USAGE_EXCEEDS_RESERVATION/);
assert.match(source, /QUOTA_SNAPSHOT_MISSING_OR_LIMIT_REACHED/);
assert.match(gate, /AI_EXECUTION_HARD_DISABLED = true/);
assert.match(gate, /FREE_ONLY_EXECUTION_APPROVED = false/);
assert.match(gate, /if \\(input\\.allowPaidModels\\) return \\{ allowed: false, code: "PAID_MODELS_FORBIDDEN" \}/);
assert.match(gate, /providerAdapterKey !== "cloudflare_workers_ai"/);
console.log("Workers AI quota reservation safety checks passed.");
