export type WorkersAiModelKey = "@cf/zai-org/glm-4.7-flash" | "@cf/google/gemma-4-26b-a4b-it";
export type WorkersAiBinding = { run(model: WorkersAiModelKey, input: Record<string, unknown>): Promise<unknown> };
export type WorkersAiQuotaSnapshot = {
  accountPlan: "free" | "paid" | "unknown";
  source: "cloudflare_dashboard_verified" | "unverified";
  observedAt: string;
  dailyLimitNeurons: number;
  usedNeurons: number;
};
export type WorkersAiQuotaDecision = { allowed: boolean; estimatedNeurons: number | null; remainingNeurons: number | null; reason: string };
export function estimateWorkersAiNeurons(modelKey: string, input: string, maxOutputTokens: number): number | null;
export function evaluateWorkersAiQuota(snapshot: WorkersAiQuotaSnapshot | null, estimatedNeurons: number | null, now?: number): WorkersAiQuotaDecision;
export function invokeWorkersAi(binding: WorkersAiBinding, database: WorkersAiQuotaDatabase, snapshot: WorkersAiQuotaSnapshot | null, modelKey: string, input: Record<string, unknown>, maxOutputTokens: number, policy: { allowAiExecution: boolean; allowPaidModels: boolean; modelEnabled: boolean }): Promise<unknown>;

export type WorkersAiQuotaDatabase = { prepare(query: string): { bind(...values: Array<string | number>): { first<T>(): Promise<T | null> } } };
export type WorkersAiQuotaReservation = WorkersAiQuotaDecision & { reserved: boolean; usageDay: string; totalReservedNeurons: number | null };
export function reserveWorkersAiNeurons(database: WorkersAiQuotaDatabase, snapshot: WorkersAiQuotaSnapshot | null, estimatedNeurons: number | null, now?: number): Promise<WorkersAiQuotaReservation>;
