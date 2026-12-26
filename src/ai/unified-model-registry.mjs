const MODALITIES = new Set([
  "text-generation", "text-to-image", "text-to-video", "text-to-speech",
  "image-to-image", "image-to-video", "video-to-video", "speech-to-text",
  "music-generation", "websocket", "image-to-document"
]);

function parseStringArray(value) {
  if (Array.isArray(value)) return value.filter(item => typeof item === "string").slice(0, 32);
  if (typeof value !== "string") return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter(item => typeof item === "string").slice(0, 32) : [];
  } catch {
    return [];
  }
}

function normalizeModality(value) {
  return typeof value === "string" && MODALITIES.has(value) ? value : "text-generation";
}

/**
 * Build one canonical, read-only registry from the public metadata catalog and
 * the separately managed operational model table. Catalog metadata can never
 * confer execution eligibility.
 */
export function buildUnifiedModelRegistry({ publicCatalog = [], operationalModels = [] } = {}) {
  if (!Array.isArray(publicCatalog) || !Array.isArray(operationalModels)) {
    throw new TypeError("Unified registry sources must be arrays.");
  }

  const models = new Map();
  for (const entry of publicCatalog) {
    if (!entry || typeof entry.model_id !== "string" || !entry.model_id.trim()) continue;
    const modelId = entry.model_id.trim();
    const providers = parseStringArray(entry.providers_json);
    models.set(modelId.toLowerCase(), {
      id: modelId,
      name: typeof entry.name === "string" && entry.name.trim() ? entry.name.trim() : modelId,
      author: typeof entry.author === "string" ? entry.author : null,
      providers,
      modality: normalizeModality(entry.modality),
      capabilities: [normalizeModality(entry.modality)],
      sources: ["public_catalog"],
      catalogOnly: entry.catalog_only !== 0,
      enabled: entry.enabled === 1,
      providerAdapterKey: null,
      operationalModelKey: null,
      adapterStatus: "metadata_only",
      availability: "unverified",
      pricing: "unknown",
      executionEligible: false
    });
  }

  for (const entry of operationalModels) {
    if (!entry || typeof entry.modelKey !== "string" || !entry.modelKey.trim() ||
        typeof entry.providerAdapterKey !== "string" || !entry.providerAdapterKey.trim()) continue;
    const modelKey = entry.modelKey.trim();
    const providerAdapterKey = entry.providerAdapterKey.trim();
    const canonicalId = modelKey.toLowerCase();
    const existing = models.get(canonicalId);
    const capabilities = parseStringArray(entry.capabilities);
    const operational = {
      id: modelKey,
      name: existing?.name || modelKey,
      author: existing?.author || null,
      providers: [...new Set([...(existing?.providers || []), providerAdapterKey])],
      modality: existing?.modality || (capabilities.includes("chat") ? "text-generation" : "text-generation"),
      capabilities: [...new Set([...(existing?.capabilities || []), ...capabilities])],
      sources: [...new Set([...(existing?.sources || []), "operational_registry"])],
      catalogOnly: false,
      enabled: entry.enabled === true,
      providerAdapterKey,
      operationalModelKey: modelKey,
      adapterStatus: providerAdapterKey === "cloudflare_workers_ai" ? "registered_disabled" : "metadata_only",
      availability: "unverified",
      pricing: "unknown",
      executionEligible: false
    };
    models.set(canonicalId, operational);
  }

  const normalized = [...models.values()].sort((a, b) => a.id.localeCompare(b.id));
  return {
    version: 1,
    models: normalized,
    summary: {
      totalModels: normalized.length,
      publicCatalogModels: normalized.filter(model => model.sources.includes("public_catalog")).length,
      operationalModels: normalized.filter(model => model.sources.includes("operational_registry")).length,
      catalogOnlyModels: normalized.filter(model => model.catalogOnly).length,
      enabledOperationalModels: normalized.filter(model => model.enabled && model.sources.includes("operational_registry")).length,
      executableModels: normalized.filter(model => model.executionEligible).length
    },
    executionAllowed: false,
    providerCallsAllowed: false,
    paidFallbackAllowed: false
  };
}

export { MODALITIES as UNIFIED_MODEL_MODALITIES };
