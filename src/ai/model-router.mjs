/**
 * Deterministic, provider-safe model routing plan for the central assistant.
 *
 * This only builds a proposed route from the enabled catalog. It never invokes
 * a model, reads credentials, or changes the global execution safety gate.
 */
export const FREE_MODEL_ALLOWLIST = Object.freeze([
  "@cf/zai-org/glm-4.7-flash",
  "@cf/google/gemma-4-26b-a4b-it"
]);

const ALLOWED_PROVIDER = "cloudflare_workers_ai";

export function buildFreeModelRoute(catalog, requestedCapability = "chat") {
  if (!Array.isArray(catalog)) {
    return { ready: false, executionAllowed: false, candidates: [], reason: "INVALID_MODEL_CATALOG" };
  }

  const candidates = catalog
    .filter((entry) =>
      entry &&
      entry.providerAdapterKey === ALLOWED_PROVIDER &&
      FREE_MODEL_ALLOWLIST.includes(entry.modelKey) &&
      entry.enabled === true &&
      Array.isArray(entry.capabilities) &&
      entry.capabilities.includes(requestedCapability)
    )
    .sort((a, b) => FREE_MODEL_ALLOWLIST.indexOf(a.modelKey) - FREE_MODEL_ALLOWLIST.indexOf(b.modelKey))
    .map((entry) => ({
      providerAdapterKey: ALLOWED_PROVIDER,
      modelKey: entry.modelKey,
      capability: requestedCapability
    }));

  return {
    ready: candidates.length > 0,
    executionAllowed: false,
    candidates,
    reason: candidates.length ? "ROUTE_PREPARED_EXECUTION_PAUSED" : "NO_ENABLED_FREE_MODEL",
    message: candidates.length
      ? "A free-model route is prepared, but execution remains paused."
      : "No enabled model in the free-model allowlist supports this capability."
  };
}
