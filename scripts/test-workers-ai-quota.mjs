import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration = await readFile(new URL("../database/migrations/0021_workers_ai_quota_reservation_ledger.sql", import.meta.url), "utf8");
const source = await readFile(new URL("../src/ai/workers-ai-quota.mjs", import.meta.url), "utf8");
const gate = await readFile(new URL("../src/ai/execution-gate.ts", import.meta.url), "utf8");

assert.ok(migration.includes("request_id TEXT NOT NULL UNIQUE"));
assert.ok(migration.includes("REFERENCES workers_ai_quota_daily_reservations"));
assert.ok(migration.includes("WORKERS_AI_QUOTA_LIMIT_REACHED"));
assert.ok(migration.includes("trg_workers_ai_quota_reservation_after_insert"));
assert.ok(migration.includes("trg_workers_ai_quota_reservation_after_update"));
assert.ok(source.includes("const DAY_PATTERN = /^\\d{4}-\\d{2}-\\d{2}$/;"));
assert.ok(source.includes("INSERT INTO workers_ai_quota_reservation_ledger"));
assert.ok(source.includes("WORKERS_AI_QUOTA_LIMIT_REACHED"));
assert.ok(!source.includes("db.batch("));
assert.ok(gate.includes("AI_EXECUTION_HARD_DISABLED = true"));
assert.ok(gate.includes("FREE_ONLY_EXECUTION_APPROVED = false"));
assert.ok(gate.includes('if (input.allowPaidModels) return { allowed: false, code: "PAID_MODELS_FORBIDDEN" }'));
assert.ok(gate.includes('providerAdapterKey !== "cloudflare_workers_ai"'));
console.log("Workers AI quota reservation safety checks passed.");
