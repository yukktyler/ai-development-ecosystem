/**
 * Central, fail-closed gate for future AI provider execution.
 *
 * This module deliberately does not call a provider. Live inference remains
 * disabled until the owner explicitly approves free-only execution and the
 * runtime quota guard is implemented and verified.
 */
export const AI_EXECUTION_HARD_DISABLED = true as const;
export const FREE_ONLY_EXECUTION_APPROVED = false as const;

export const FREE_WORKERS_AI_MODELS = [
  "@cf/zai-org/glm-4.7-flash",
  "@cf/google/gemma-4-26b-a4b-it"
] as const;

export type AiExecutionGateInput = {
  providerAdapterKey: string;
  modelKey: string;
  modelEnabled: boolean;
  allowAiExecution: boolean;
  allowPaidModels: boolean;
};

export type AiExecutionGateResult =
  | { allowed: true; mode: "free_only"; modelKey: (typeof FREE_WORKERS_AI_MODELS)[number] }
  | {
      allowed: false;
      code:
        | "GLOBAL_EXECUTION_PAUSED"
        | "FREE_ONLY_APPROVAL_REQUIRED"
        | "AI_POLICY_DISABLED"
        | "PAID_MODELS_FORBIDDEN"
        | "PROVIDER_NOT_ALLOWED"
        | "MODEL_NOT_IN_FREE_ALLOWLIST"
        | "MODEL_DISABLED";
    };

const freeModelSet: ReadonlySet<string> = new Set(FREE_WORKERS_AI_MODELS);

/**
 * Evaluate whether a request may enter a future provider adapter.
 * Fail closed: every prerequisite must pass, and no paid model can pass.
 */
export function evaluateAiExecutionGate(input: AiExecutionGateInput): AiExecutionGateResult {
  if (AI_EXECUTION_HARD_DISABLED) return { allowed: false, code: "GLOBAL_EXECUTION_PAUSED" };
  if (!FREE_ONLY_EXECUTION_APPROVED) return { allowed: false, code: "FREE_ONLY_APPROVAL_REQUIRED" };
  if (!input.allowAiExecution) return { allowed: false, code: "AI_POLICY_DISABLED" };
  if (input.allowPaidModels) return { allowed: false, code: "PAID_MODELS_FORBIDDEN" };
  if (input.providerAdapterKey !== "cloudflare_workers_ai") return { allowed: false, code: "PROVIDER_NOT_ALLOWED" };
  if (!freeModelSet.has(input.modelKey)) return { allowed: false, code: "MODEL_NOT_IN_FREE_ALLOWLIST" };
  if (!input.modelEnabled) return { allowed: false, code: "MODEL_DISABLED" };
  return {
    allowed: true,
    mode: "free_only",
    modelKey: input.modelKey as (typeof FREE_WORKERS_AI_MODELS)[number]
  };
}
