import assert from "node:assert/strict";
import { buildUnifiedModelRegistry } from "../src/ai/unified-model-registry.mjs";
import { buildProviderAdapterRegistry, createDisabledProviderAdapter } from "../src/ai/provider-adapter-contract.mjs";

const registry = buildUnifiedModelRegistry({
  publicCatalog: [
    { model_id: "shared/model", name: "Shared Model", modality: "text-to-image", providers_json: '["vendor-a"]', catalog_only: 1, enabled: 0 },
    { model_id: "catalog/model", name: "Catalog Model", modality: "text-to-video", providers_json: '["vendor-b"]', catalog_only: 1, enabled: 0 }
  ],
  operationalModels: [
    { providerAdapterKey: "cloudflare_workers_ai", modelKey: "shared/model", enabled: true, capabilities: ["chat", "text-generation"] },
    { providerAdapterKey: "cloudflare_workers_ai", modelKey: "@cf/google/gemma-4-26b-a4b-it", enabled: false, capabilities: ["chat"] }
  ]
});
assert.equal(registry.summary.totalModels, 3);
assert.equal(registry.summary.publicCatalogModels, 2);
assert.equal(registry.summary.operationalModels, 2);
assert.equal(registry.summary.executableModels, 0);
assert.equal(registry.models.filter(model => model.id === "shared/model").length, 1);
const merged = registry.models.find(model => model.id === "shared/model");
assert.deepEqual(merged.sources.sort(), ["operational_registry", "public_catalog"]);
assert.equal(merged.executionEligible, false);
assert.equal(merged.adapterStatus, "registered_disabled");
assert.equal(registry.models.find(model => model.id === "catalog/model").pricing, "unknown");
assert.equal(registry.executionAllowed, false);
assert.equal(registry.providerCallsAllowed, false);
assert.equal(registry.paidFallbackAllowed, false);

const adapters = buildProviderAdapterRegistry();
assert.equal(adapters.cloudflare_workers_ai.canExecute, false);
assert.equal(adapters.providerCallsAllowed, false);
assert.equal(adapters.cloudflare_workers_ai.validate({ prompt: "hello" }), true);
assert.equal(adapters.cloudflare_workers_ai.validate([]), false);
await assert.rejects(() => adapters.cloudflare_workers_ai.execute({ prompt: "hello" }), /PROVIDER_EXECUTION_DISABLED/);
assert.equal(createDisabledProviderAdapter("openai").status, "metadata_only");
console.log("✓ Canonical registry merges duplicate sources, separates metadata from operational models, and keeps all provider adapters disabled.");
