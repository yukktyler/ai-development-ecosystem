import { FREE_MODEL_ALLOWLIST } from "./model-router.mjs";
import { buildUnifiedModelRegistry } from "./unified-model-registry.mjs";

const MODALITIES = new Set([
  "text-generation", "text-to-image", "text-to-video", "text-to-speech",
  "speech-to-text", "music-generation"
]);

export function inferRequestedModality(requestText) {
  const text = String(requestText || "");
  if (/\b(transcribe|speech[- ]to[- ]text|speech recognition|audio transcription)\b|បម្លែងសំឡេងទៅអត្ថបទ/i.test(text)) return "speech-to-text";
  if (/\b(text[- ]to[- ]speech|voiceover|voice narration|generate (?:a )?voice|spoken audio)\b|បង្កើតសំឡេង/i.test(text)) return "text-to-speech";
  if (/\b(music|song|soundtrack|melody|compose music)\b|តន្ត្រី|ចម្រៀង/i.test(text)) return "music-generation";
  if (/\b(video|film|clip|animation|text[- ]to[- ]video)\b|វីដេអូ/i.test(text)) return "text-to-video";
  if (/\b(image|picture|photo|illustration|logo|artwork|text[- ]to[- ]image)\b|រូបភាព|រូបថត|ឡូហ្គោ/i.test(text)) return "text-to-image";
  return "text-generation";
}

/**
 * Creates a read-only routing preview from the public catalog and the
 * separately maintained operational model registry. It never invokes a model.
 */
export function buildUnifiedModelRoutingPlan({
  requestText,
  steps = [],
  publicCatalog = [],
  totalCatalogCandidates = publicCatalog.length,
  operationalModels = [],
  freeRoute = null
} = {}) {
  if (!Array.isArray(steps) || !Array.isArray(publicCatalog) || !Array.isArray(operationalModels)) {
    throw new TypeError("Unified model routing inputs must be arrays.");
  }
  const modality = inferRequestedModality(requestText);
  const unifiedRegistry = buildUnifiedModelRegistry({ publicCatalog, operationalModels });
  if (!MODALITIES.has(modality)) throw new TypeError("Unsupported requested modality.");
  const operationalFreeModels = new Set(operationalModels
    .filter(model => model && model.providerAdapterKey === "cloudflare_workers_ai" &&
      FREE_MODEL_ALLOWLIST.includes(model.modelKey) && model.enabled === true)
    .map(model => model.modelKey));
  const preparedFreeCandidates = modality === "text-generation" && freeRoute?.ready === true
    ? (freeRoute.candidates || []).filter(candidate => operationalFreeModels.has(candidate.modelKey))
    : [];
  const candidates = publicCatalog
    .filter(model => model && model.modality === modality)
    .slice(0, 6)
    .map(model => {
      let providers = [];
      try {
        const parsed = typeof model.providers_json === "string" ? JSON.parse(model.providers_json) : model.providers_json;
        if (Array.isArray(parsed)) providers = parsed.filter(value => typeof value === "string").slice(0, 5);
      } catch (_) {}
      return {
        modelId: String(model.model_id || ""),
        name: String(model.name || model.model_id || "Unnamed model"),
        author: typeof model.author === "string" ? model.author : null,
        providers,
        modality,
        catalogOnly: model.catalog_only !== 0,
        enabled: model.enabled === 1,
        executionEligible: false
      };
    });
  const taskRoutes = steps.map(step => ({
    order: step.order,
    specialist: step.specialist,
    modality,
    candidateModelIds: candidates.slice(0, 3).map(candidate => candidate.modelId),
    executionAllowed: false
  }));
  return {
    version: 1,
    modality,
    totalCatalogCandidates: Math.max(0, Number(totalCatalogCandidates) || 0),
    catalogCandidates: candidates,
    registrySummary: unifiedRegistry.summary,
    registryCandidates: unifiedRegistry.models.filter(model => model.modality === modality).slice(0, 12),
    taskRoutes,
    preparedFreeCandidates,
    routeReady: preparedFreeCandidates.length > 0,
    executionAllowed: false,
    providerCallsAllowed: false,
    paidFallbackAllowed: false,
    registryExecutionAllowed: unifiedRegistry.executionAllowed,
    registryProviderCallsAllowed: unifiedRegistry.providerCallsAllowed,
    reason: preparedFreeCandidates.length
      ? "FREE_ROUTE_PREPARED_EXECUTION_PAUSED"
      : "NO_ENABLED_FREE_MODEL_FOR_MODALITY"
  };
}
