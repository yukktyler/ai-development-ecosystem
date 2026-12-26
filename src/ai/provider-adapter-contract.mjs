const ALLOWED_KEYS = new Set(["cloudflare_workers_ai"]);

/**
 * Adapter contract placeholder. The default adapter is deliberately inert:
 * it validates shape but cannot access a provider or make a network request.
 */
export function createDisabledProviderAdapter(providerAdapterKey, capabilities = []) {
  if (typeof providerAdapterKey !== "string" || !providerAdapterKey.trim()) {
    throw new TypeError("A provider adapter key is required.");
  }
  const normalizedCapabilities = Array.isArray(capabilities)
    ? [...new Set(capabilities.filter(value => typeof value === "string"))]
    : [];
  return Object.freeze({
    providerAdapterKey,
    status: ALLOWED_KEYS.has(providerAdapterKey) ? "registered_disabled" : "metadata_only",
    capabilities: normalizedCapabilities,
    canExecute: false,
    validate(input) {
      return Boolean(input && typeof input === "object" && !Array.isArray(input));
    },
    async execute() {
      throw new Error("PROVIDER_EXECUTION_DISABLED");
    }
  });
}

export function buildProviderAdapterRegistry() {
  return Object.freeze({
    cloudflare_workers_ai: createDisabledProviderAdapter("cloudflare_workers_ai", ["text-generation"]),
    executionAllowed: false,
    providerCallsAllowed: false,
    paidFallbackAllowed: false
  });
}
