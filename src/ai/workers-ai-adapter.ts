import { evaluateAiExecutionGate, FREE_WORKERS_AI_MODELS } from "./execution-gate.ts";

export type WorkersAiModelKey = (typeof FREE_WORKERS_AI_MODELS)[number];
export type WorkersAiBinding = {
  run(model: WorkersAiModelKey, input: Record<string, unknown>): Promise<unknown>;
};
export type WorkersAiQuotaSnapshot = {
  accountPlan: "free" | "paid" | "unknown";
  source: "cloudflare_dashboard_verified" | "unverified";
  observedAt: string;
  dailyLimitNeurons: number;
  usedNeurons: number;
};
export type WorkersAiQuotaDecision = {
  allowed: boolean;
  estimatedNeurons: number | null;
  remainingNeurons: number | null;
  reason: string;
};

const NEURON_RATES: Record<WorkersAiModelKey, { inputPerMillion: number; outputPerMillion: number }> = {
  "@cf/zai-org/glm-4.7-flash": { inputPerMillion: 5500, outputPerMillion: 36400 },
  "@cf/google/gemma-4-26b-a4b-it": { inputPerMillion: 9091, outputPerMillion: 27273 }
};
const MAX_SNAPSHOT_AGE_MS = 5 * 60 * 1000;
const FREE_DAILY_NEURON_LIMIT = 10000;
const SAFETY_BUFFER_NEURONS = 1000;

export function estimateWorkersAiNeurons(
  modelKey: string,
  input: string,
  maxOutputTokens: number
): number | null {
  if (!Object.hasOwn(NEURON_RATES, modelKey)) return null;
  if (typeof input !== "string" || !input.length ||
      !Number.isSafeInteger(maxOutputTokens) || maxOutputTokens < 1 || maxOutputTokens > 32768) return null;
  const rates = NEURON_RATES[modelKey as WorkersAiModelKey];
  // UTF-8 bytes are used as a conservative upper bound for input token count.
  const inputBytes = new TextEncoder().encode(input).byteLength;
  const estimated = Math.ceil(
    (inputBytes * rates.inputPerMillion + maxOutputTokens * rates.outputPerMillion) / 1_000_000
  );
  return Number.isSafeInteger(estimated) && estimated > 0 ? estimated : null;
}

export function evaluateWorkersAiQuota(
  snapshot: WorkersAiQuotaSnapshot | null,
  estimatedNeurons: number | null,
  now = Date.now()
): WorkersAiQuotaDecision {
  if (!snapshot || snapshot.source !== "cloudflare_dashboard_verified") {
    return { allowed: false, estimatedNeurons, remainingNeurons: null, reason: "ACCOUNT_USAGE_SNAPSHOT_UNVERIFIED" };
  }
  if (snapshot.accountPlan !== "free") {
    return { allowed: false, estimatedNeurons, remainingNeurons: null, reason: "FREE_PLAN_REQUIRED_NO_PAID_OVERAGE" };
  }
  const observedAt = Date.parse(snapshot.observedAt);
  if (!Number.isFinite(observedAt) || observedAt > now || now - observedAt > MAX_SNAPSHOT_AGE_MS) {
    return { allowed: false, estimatedNeurons, remainingNeurons: null, reason: "ACCOUNT_USAGE_SNAPSHOT_STALE" };
  }
  if (snapshot.dailyLimitNeurons !== FREE_DAILY_NEURON_LIMIT ||
      !Number.isSafeInteger(snapshot.usedNeurons) || snapshot.usedNeurons < 0 ||
      snapshot.usedNeurons > snapshot.dailyLimitNeurons) {
    return { allowed: false, estimatedNeurons, remainingNeurons: null, reason: "ACCOUNT_USAGE_SNAPSHOT_INVALID" };
  }
  if (!Number.isSafeInteger(estimatedNeurons) || (estimatedNeurons as number) < 1) {
    return { allowed: false, estimatedNeurons, remainingNeurons: null, reason: "NEURON_ESTIMATE_REQUIRED" };
  }
  const remainingNeurons = Math.max(0, snapshot.dailyLimitNeurons - snapshot.usedNeurons);
  const safeRemaining = Math.max(0, remainingNeurons - SAFETY_BUFFER_NEURONS);
  if ((estimatedNeurons as number) > safeRemaining) {
    return { allowed: false, estimatedNeurons, remainingNeurons, reason: "FREE_DAILY_QUOTA_OR_SAFETY_BUFFER_EXCEEDED" };
  }
  return { allowed: true, estimatedNeurons, remainingNeurons, reason: "QUOTA_PREFLIGHT_PASSED" };
}

/**
 * Adapter boundary for the only permitted Workers AI models.
 * The existing execution gate is hard-disabled in production. This function
 * must not be wired to a request route until owner approval and a live quota
 * source are implemented and verified.
 */
export async function invokeWorkersAi(
  binding: WorkersAiBinding,
  modelKey: string,
  input: Record<string, unknown>,
  policy: { allowAiExecution: boolean; allowPaidModels: boolean; modelEnabled: boolean }
): Promise<unknown> {
  const gate = evaluateAiExecutionGate({
    providerAdapterKey: "cloudflare_workers_ai",
    modelKey,
    modelEnabled: policy.modelEnabled,
    allowAiExecution: policy.allowAiExecution,
    allowPaidModels: policy.allowPaidModels
  });
  if (!gate.allowed) throw new Error("AI_EXECUTION_BLOCKED:" + gate.code);
  if (!binding || typeof binding.run !== "function") throw new Error("WORKERS_AI_BINDING_UNAVAILABLE");
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new TypeError("Workers AI input must be an object.");
  return binding.run(gate.modelKey, input);
}
