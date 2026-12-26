export type UnifiedModelCatalogEntry = {
  model_id?: string;
  name?: string;
  author?: string | null;
  modality?: string;
  providers_json?: string | string[];
  catalog_only?: number;
  enabled?: number;
};

export type UnifiedOperationalModel = {
  providerAdapterKey?: string;
  modelKey?: string;
  enabled?: boolean;
};

export type UnifiedModelRoutingInput = {
  requestText?: string;
  steps?: Array<{ order: number; specialist: string }>;
  publicCatalog?: UnifiedModelCatalogEntry[];
  totalCatalogCandidates?: number;
  operationalModels?: UnifiedOperationalModel[];
  freeRoute?: { ready?: boolean; candidates?: Array<{ modelKey: string }> } | null;
};

export type UnifiedModelRoutingCandidate = {
  modelId: string;
  name: string;
  author: string | null;
  providers: string[];
  modality: string;
  catalogOnly: boolean;
  enabled: boolean;
  executionEligible: false;
};

export type UnifiedModelRoutingPlan = {
  version: 1;
  modality: string;
  totalCatalogCandidates: number;
  catalogCandidates: UnifiedModelRoutingCandidate[];
  taskRoutes: Array<{
    order: number;
    specialist: string;
    modality: string;
    candidateModelIds: string[];
    executionAllowed: false;
  }>;
  preparedFreeCandidates: Array<{ modelKey: string }>;
  routeReady: boolean;
  executionAllowed: false;
  providerCallsAllowed: false;
  paidFallbackAllowed: false;
  reason: string;
};

export function inferRequestedModality(requestText: string): string;
export function buildUnifiedModelRoutingPlan(input?: UnifiedModelRoutingInput): UnifiedModelRoutingPlan;
