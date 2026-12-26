import assert from "node:assert/strict";
import { buildFreeModelRoute, FREE_MODEL_ALLOWLIST } from "../src/ai/model-router.mjs";

const catalog = [
  { providerAdapterKey: "cloudflare_workers_ai", modelKey: FREE_MODEL_ALLOWLIST[1], enabled: true, capabilities: ["chat"] },
  { providerAdapterKey: "cloudflare_workers_ai", modelKey: FREE_MODEL_ALLOWLIST[0], enabled: true, capabilities: ["chat"] },
  { providerAdapterKey: "openai", modelKey: "gpt-example", enabled: true, capabilities: ["chat"] },
  { providerAdapterKey: "cloudflare_workers_ai", modelKey: "paid-model", enabled: true, capabilities: ["chat"] },
  { providerAdapterKey: "cloudflare_workers_ai", modelKey: FREE_MODEL_ALLOWLIST[0], enabled: false, capabilities: ["chat"] }
];

const route = buildFreeModelRoute(catalog);
assert.equal(route.ready, true);
assert.equal(route.executionAllowed, false);
assert.deepEqual(route.candidates.map((item) => item.modelKey), [...FREE_MODEL_ALLOWLIST]);
assert.equal(route.reason, "ROUTE_PREPARED_EXECUTION_PAUSED");

const empty = buildFreeModelRoute(catalog, "image");
assert.equal(empty.ready, false);
assert.equal(empty.executionAllowed, false);
assert.equal(empty.candidates.length, 0);
assert.equal(empty.reason, "NO_ENABLED_FREE_MODEL");

const invalid = buildFreeModelRoute(null);
assert.equal(invalid.ready, false);
assert.equal(invalid.executionAllowed, false);
assert.equal(invalid.reason, "INVALID_MODEL_CATALOG");

console.log("✓ Free-only route planner selects only enabled allowlisted chat models and never enables execution.");
