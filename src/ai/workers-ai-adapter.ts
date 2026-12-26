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
const MAX_WORKERS_AI_INPUT_BYTES = 1_048_576;

/**
 * Create the exact JSON-safe payload used for both quota estimation and the
 * provider call. Passing the original object after measuring JSON.stringify()
 * would allow getters/toJSON hooks to produce a different, larger payload.
 */
export function snapshotWorkersAiInput(input: Record<string, unknown>): {
  serialized: string;
  input: Record<string, unknown>;
} {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new TypeError("Workers AI input must be an object.");
  }
  let serialized: string | undefined;
  try {
    serialized = JSON.stringify(input);
  } catch {
    throw new TypeError("Workers AI input must be serializable.");
  }
  if (typeof serialized !== "string") {
    throw new TypeError("Workers AI input must be serializable.");
  }
  if (new TextEncoder().encode(serialized).byteLength > MAX_WORKERS_AI_INPUT_BYTES) {
    throw new RangeError("Workers AI input exceeds the 1 MiB safety limit.");
  }
  const snapshot: unknown = JSON.parse(serialized);
  if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) {
    throw new TypeError("Workers AI input must serialize to a JSON object.");
  }
  return { serialized, input: snapshot as Record<string, unknown> };
}

/** Serialize a bounded provider payload before quota estimation or execution. */
export function serializeWorkersAiInput(input: Record<string, unknown>): string {
  return snapshotWorkersAiInput(input).serialized;
}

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
  database: WorkersAiQuotaDatabase,
  snapshot: WorkersAiQuotaSnapshot | null,
  modelKey: string,
  input: Record<string, unknown>,
  maxOutputTokens: number,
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
  const payload = snapshotWorkersAiInput(input);
  const estimatedNeurons = estimateWorkersAiNeurons(gate.modelKey, payload.serialized, maxOutputTokens);
  const reservation = await reserveWorkersAiNeurons(database, snapshot, estimatedNeurons);
  if (!reservation.allowed || !reservation.reserved) {
    throw new Error("AI_QUOTA_BLOCKED:" + reservation.reason);
  }
  return binding.run(gate.modelKey, payload.input);
}

export type WorkersAiQuotaDatabase = {
  prepare(query: string): {
    bind(...values: Array<string | number>): {
      first<T>(): Promise<T | null>;
    };
  };
};

export type WorkersAiQuotaReservation = WorkersAiQuotaDecision & {
  reserved: boolean;
  usageDay: string;
  totalReservedNeurons: number | null;
};

const QUOTA_RESERVATION_SQL = `
  INSERT INTO workers_ai_quota_daily_reservations (
    usage_day, account_plan, snapshot_source, snapshot_observed_at,
    daily_limit_neurons, observed_used_neurons, reserved_neurons
  ) VALUES (?, 'free', 'cloudflare_dashboard_verified', ?, ?, ?, ?)
  ON CONFLICT(usage_day) DO UPDATE SET
    snapshot_observed_at = CASE
      WHEN excluded.snapshot_observed_at > workers_ai_quota_daily_reservations.snapshot_observed_at
      THEN excluded.snapshot_observed_at
      ELSE workers_ai_quota_daily_reservations.snapshot_observed_at
    END,
    observed_used_neurons = MAX(
      workers_ai_quota_daily_reservations.observed_used_neurons,
      excluded.observed_used_neurons
    ),
    reserved_neurons = workers_ai_quota_daily_reservations.reserved_neurons + excluded.reserved_neurons,
    updated_at = CURRENT_TIMESTAMP
  WHERE workers_ai_quota_daily_reservations.account_plan = 'free'
    AND workers_ai_quota_daily_reservations.daily_limit_neurons = excluded.daily_limit_neurons
    AND MAX(
      workers_ai_quota_daily_reservations.observed_used_neurons,
      excluded.observed_used_neurons
    ) + workers_ai_quota_daily_reservations.reserved_neurons + excluded.reserved_neurons
      <= excluded.daily_limit_neurons - ${SAFETY_BUFFER_NEURONS}
  RETURNING reserved_neurons
`;

/**
 * Atomically reserves estimated neurons against this app's shared account-wide
 * daily budget. Reservations are intentionally not released during the UTC day:
 * failed/aborted inference may still consume provider quota, so releasing would
 * risk accidental paid overage on a paid account.
 *
 * The external dashboard snapshot remains mandatory because other Workers AI
 * consumers on the same Cloudflare account are outside this app's ledger.
 */
export async function reserveWorkersAiNeurons(
  database: WorkersAiQuotaDatabase,
  snapshot: WorkersAiQuotaSnapshot | null,
  estimatedNeurons: number | null,
  now = Date.now()
): Promise<WorkersAiQuotaReservation> {
  const decision = evaluateWorkersAiQuota(snapshot, estimatedNeurons, now);
  const usageDay = new Date(now).toISOString().slice(0, 10);
  if (!decision.allowed || !snapshot || !Number.isSafeInteger(estimatedNeurons)) {
    return { ...decision, reserved: false, usageDay, totalReservedNeurons: null };
  }
  if (!database || typeof database.prepare !== "function") {
    return {
      allowed: false, estimatedNeurons, remainingNeurons: decision.remainingNeurons,
      reason: "QUOTA_RESERVATION_DATABASE_UNAVAILABLE", reserved: false,
      usageDay, totalReservedNeurons: null
    };
  }
  const row = await database.prepare(QUOTA_RESERVATION_SQL)
    .bind(usageDay, snapshot.observedAt, snapshot.dailyLimitNeurons, snapshot.usedNeurons, estimatedNeurons as number)
    .first<{ reserved_neurons: number }>();
  if (!row || !Number.isSafeInteger(row.reserved_neurons)) {
    return {
      allowed: false, estimatedNeurons, remainingNeurons: decision.remainingNeurons,
      reason: "DAILY_QUOTA_RESERVATION_LIMIT_REACHED", reserved: false,
      usageDay, totalReservedNeurons: null
    };
  }
  return {
    ...decision, reserved: true, usageDay,
    totalReservedNeurons: row.reserved_neurons
  };
}
