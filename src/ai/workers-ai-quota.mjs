/**
 * Atomic reservation ledger for the account-wide Cloudflare Workers AI free quota.
 *
 * Database triggers maintain the daily aggregate in the same SQLite statement
 * as each ledger insert/settlement. This module never calls a model and does not
 * change the global AI execution lock.
 */

function validUsageDay(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const timestamp = Date.parse(`${value}T00:00:00.000Z`);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value;
}

function validPositiveInteger(value) {
  return Number.isSafeInteger(value) && value > 0;
}

async function findByRequestId(db, requestId) {
  return db.prepare(
    "SELECT id, usage_day, reserved_neurons, status FROM workers_ai_quota_reservation_ledger WHERE request_id = ?"
  ).bind(requestId).first();
}

export async function reserveWorkersAiQuota(db, { id, requestId, usageDay, neurons }) {
  if (!db || typeof db.prepare !== "function") throw new TypeError("A D1 database binding is required.");
  if (typeof id !== "string" || !id.trim() || typeof requestId !== "string" || !requestId.trim()) {
    throw new TypeError("Reservation and request IDs are required.");
  }
  if (!validUsageDay(usageDay) || !validPositiveInteger(neurons)) {
    throw new TypeError("A valid UTC usage day and positive neuron reservation are required.");
  }

  const existing = await findByRequestId(db, requestId);
  if (existing) {
    const sameRequest = existing.usage_day === usageDay && existing.reserved_neurons === neurons;
    return sameRequest
      ? { allowed: existing.status === "reserved", id: existing.id, idempotent: true, status: existing.status }
      : { allowed: false, code: "REQUEST_ID_CONFLICT" };
  }

  try {
    const result = await db.prepare(
      `INSERT INTO workers_ai_quota_reservation_ledger
       (id, request_id, usage_day, reserved_neurons, status)
       SELECT ?, ?, usage_day, ?, 'reserved'
       FROM workers_ai_quota_daily_reservations
       WHERE usage_day = ? AND account_plan = 'free'
         AND snapshot_source = 'cloudflare_dashboard_verified'`
    ).bind(id, requestId, neurons, usageDay).run();

    if ((result?.meta?.changes || 0) !== 1) {
      return { allowed: false, code: "QUOTA_SNAPSHOT_MISSING_OR_LIMIT_REACHED" };
    }
    return { allowed: true, id, idempotent: false, status: "reserved", reservedNeurons: neurons };
  } catch (error) {
    const raced = await findByRequestId(db, requestId);
    if (raced) {
      const sameRequest = raced.usage_day === usageDay && raced.reserved_neurons === neurons;
      return sameRequest
        ? { allowed: raced.status === "reserved", id: raced.id, idempotent: true, status: raced.status }
        : { allowed: false, code: "REQUEST_ID_CONFLICT" };
    }
    if (String(error?.message || error).includes("WORKERS_AI_QUOTA_LIMIT_REACHED")) {
      return { allowed: false, code: "QUOTA_SNAPSHOT_MISSING_OR_LIMIT_REACHED" };
    }
    throw error;
  }
}

/**
 * Consume a reservation after a separately authorized provider call, or release
 * it when no provider call was made. This function never performs that call.
 */
export async function settleWorkersAiQuotaReservation(db, { id, outcome, actualNeurons = 0 }) {
  if (!db || typeof db.prepare !== "function") throw new TypeError("A D1 database binding is required.");
  if (typeof id !== "string" || !id.trim()) throw new TypeError("Reservation ID is required.");
  if (outcome !== "consumed" && outcome !== "released") throw new TypeError("Invalid reservation outcome.");
  if (!Number.isSafeInteger(actualNeurons) || actualNeurons < 0) {
    throw new TypeError("Actual neuron usage must be a non-negative integer.");
  }
  if (outcome === "released" && actualNeurons !== 0) {
    throw new TypeError("Released reservations cannot record usage.");
  }

  const existing = await db.prepare(
    "SELECT reserved_neurons, status FROM workers_ai_quota_reservation_ledger WHERE id = ?"
  ).bind(id).first();
  if (!existing) return { settled: false, code: "RESERVATION_NOT_FOUND" };
  if (existing.status !== "reserved") {
    return { settled: false, code: "RESERVATION_ALREADY_SETTLED", status: existing.status };
  }
  if (actualNeurons > existing.reserved_neurons) {
    return { settled: false, code: "ACTUAL_USAGE_EXCEEDS_RESERVATION" };
  }

  try {
    const result = await db.prepare(
      `UPDATE workers_ai_quota_reservation_ledger
       SET status = ?, actual_neurons = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND status = 'reserved' AND reserved_neurons >= ?`
    ).bind(outcome, outcome === "consumed" ? actualNeurons : null, id, actualNeurons).run();

    if ((result?.meta?.changes || 0) !== 1) {
      const latest = await db.prepare(
        "SELECT status FROM workers_ai_quota_reservation_ledger WHERE id = ?"
      ).bind(id).first();
      return latest
        ? { settled: false, code: "RESERVATION_ALREADY_SETTLED", status: latest.status }
        : { settled: false, code: "RESERVATION_NOT_FOUND" };
    }
    return { settled: true, status: outcome, actualNeurons };
  } catch (error) {
    if (String(error?.message || error).includes("CHECK constraint failed")) {
      return { settled: false, code: "ACTUAL_USAGE_EXCEEDS_RESERVATION" };
    }
    throw error;
  }
}
