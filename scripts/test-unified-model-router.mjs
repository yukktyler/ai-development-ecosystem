import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildUnifiedModelRoutingPlan, inferRequestedModality } from "../src/ai/unified-model-router.mjs";

assert.equal(inferRequestedModality("Create a logo image for my app"), "text-to-image");
assert.equal(inferRequestedModality("Make a short product video"), "text-to-video");
assert.equal(inferRequestedModality("Compose background music"), "music-generation");
assert.equal(inferRequestedModality("Transcribe this audio recording"), "speech-to-text");
assert.equal(inferRequestedModality("Generate a voice narration"), "text-to-speech");
assert.equal(inferRequestedModality("Build a secure POS API"), "text-generation");
assert.equal(inferRequestedModality("បង្កើតរូបភាពសម្រាប់កម្មវិធី"), "text-to-image");

const steps = [{ order: 1, specialist: "Research" }, { order: 2, specialist: "Review" }];
const publicCatalog = [
  { model_id: "image/model-a", name: "Image Model A", modality: "text-to-image", providers_json: '["provider-a"]', catalog_only: 1, enabled: 0 },
  { model_id: "image/model-b", name: "Image Model B", modality: "text-to-image", providers_json: '["provider-b"]', catalog_only: 1, enabled: 0 }
];
const preview = buildUnifiedModelRoutingPlan({
  requestText: "Create a logo image",
  steps,
  publicCatalog,
  totalCatalogCandidates: 12,
  operationalModels: [],
  freeRoute: { ready: false, candidates: [] }
});
assert.equal(preview.modality, "text-to-image");
assert.equal(preview.totalCatalogCandidates, 12);
assert.equal(preview.catalogCandidates.length, 2);
assert.equal(preview.taskRoutes.length, 2);
assert.equal(preview.routeReady, false);
assert.equal(preview.executionAllowed, false);
assert.equal(preview.providerCallsAllowed, false);
assert.equal(preview.paidFallbackAllowed, false);
assert.equal(preview.catalogCandidates[0].executionEligible, false);

const app = readFileSync("public/app.js", "utf8");
const source = readFileSync("src/index.ts", "utf8");
const router = readFileSync("src/ai/unified-model-router.mjs", "utf8");
const i18n = readFileSync("public/i18n.js", "utf8");
const css = readFileSync("public/styles.css", "utf8");
for (const token of ["plan?.unifiedRouting", "assistant-routing-preview", "catalogCandidates", "No enabled free model supports this modality."]) assert.ok(app.includes(token), token);
for (const token of ["buildUnifiedModelRoutingPlan", "public_ai_model_catalog", "inferRequestedModality(content)"]) assert.ok(source.includes(token), token);
for (const token of ["providerCallsAllowed: false", "paidFallbackAllowed: false", "executionAllowed: false"]) assert.ok(router.includes(token), token);
for (const token of [".assistant-routing-preview", ".assistant-routing-candidates"]) assert.ok(css.includes(token), token);
for (const token of ["Unified AI routing", "Catalog candidates", "Routing is a preview only. No provider calls or AI execution are allowed."]) assert.ok(i18n.includes(token), token);
if (/[\u0E00-\u0E7F]/u.test(source + app + i18n + css)) throw new Error("Thai script is prohibited.");
console.log("✓ Unified routing previews classify modalities, map specialist tasks, show catalog candidates, and keep every provider call disabled.");
