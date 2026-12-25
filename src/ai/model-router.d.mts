export type FreeModelRouteCandidate = {
  providerAdapterKey: string;
  modelKey: string;
  capability: string;
};

export type FreeModelRouteResult = {
  ready: boolean;
  executionAllowed: false;
  candidates: FreeModelRouteCandidate[];
  reason: string;
  message?: string;
};

export const FREE_MODEL_ALLOWLIST: readonly string[];
export function buildFreeModelRoute(
  catalog: unknown,
  requestedCapability?: string
): FreeModelRouteResult;
