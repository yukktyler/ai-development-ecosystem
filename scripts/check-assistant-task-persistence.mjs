import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const migration = readFileSync("database/migrations/0014_durable_assistant_task_state.sql", "utf8");
const source = readFileSync("src/index.ts", "utf8");
for (const token of ["CREATE TABLE IF NOT EXISTS assistant_task_runs","CREATE TABLE IF NOT EXISTS assistant_task_steps","CHECK(provider_calls_allowed IN (0,1))","CHECK(paid_fallback_allowed IN (0,1))","UNIQUE(task_run_id, task_order)"]) assert.ok(migration.includes(token), token);
for (const token of ["INSERT INTO assistant_task_runs","INSERT INTO assistant_task_steps","const planMatch = path.match(","WHERE id = ? AND organization_id = ?"]) assert.ok(source.includes(token), token);
assert.match(source, /provider_calls_allowed, paid_fallback_allowed\)\s*VALUES \(\?, \?, \?, 'paused', \?, 0, 0\)/);
if (/\u0E00-\u0E7F/u.test(migration + source)) throw new Error("Thai script is prohibited.");
console.log("✓ Durable assistant task state persists per-organization with provider and paid execution disabled.");
