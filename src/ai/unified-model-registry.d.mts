export type UnifiedPublicCatalogEntry = {
  model_id?: string;
  name?: string;
  author?: string | null;
  modality?: string;
  providers_json?: string | string[];
  catalog_only?: number;
  enabled?: number;
};
export type UnifiedOperationalRegistryEntry = {
  providerAdapterKey?: string;
  modelKey?: string;
  enabled?: boolean;
  capabilities?: string[] | string;
};
export type UnifiedModelRecord = {
  id: string;
  name: string;
  author: string | null;
  providers: string[];
  modality: string;
  capabilities: string[];
  sources: string[];
  catalogOnly: boolean;
  enabled: boolean;
  providerAdapterKey: string | null;
  operationalModelKey: string | null;
  adapterStatus: string;
  availability: string;
  pricing: string;
  executionEligible: false;
};
export type UnifiedModelRegistry = {
  version: 1;
  models: UnifiedModelRecord[];
  summary: {
    totalModels: number;
    publicCatalogModels: number;
    operationalModels: number;
    catalogOnlyModels: number;
    enabledOperationalModels: number;
    executableModels: 0;
  };
  executionAllowed: false;
  providerCallsAllowed: false;
  paidFallbackAllowed: false;
};
export function buildUnifiedModelRegistry(input?: {
  publicCatalog?: UnifiedPublicCatalogEntry[];
  operationalModels?: UnifiedOperationalRegistryEntry[];
}): UnifiedModelRegistry;
export const UNIFIED_MODEL_MODALITIES: Set<string>;
