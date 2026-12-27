/**
 * Atomic reservation ledger for the account-wide Cloudflare Workers AI free quota.
 *
 * This module only reserves/settles quota. It never calls a model and does not
 * change the global AI execution lock. A dashboard-verified daily snapshot must
 * already exist before a reservation can be granted.
 */

const DAY_PATTERN = /^\\d{4}-\\d{2}-\\d{2}$/;

function validPositiveInteger(value) {
  return Number.isSafeInteger(value) && value > 0;
}

export async function reserveWorkersAiQuota(db, {
  id,
  requestId,
  usageDay,
  neurons
}) {
  if (!db || typeof db.prepare !== "function") throw new TypeError("A D1 database binding is required.");
  if (typeof id !== "string" || !id.trim() || typeof requestId !== "string" || !requestId.trim()) {
    throw new TypeError("Reservation and request IDs are required.");
  }
  if (typeof usageDay !== "string" || !DAY_PATTERN.test(usageDay) || !validPositiveInteger(neurons)) {
    throw new TypeError("A valid UTC usage day and positive neuron reservation are required.");
  }

  const existing = await db.prepare(
    "SELECT id, usage_day, reserved_neurons, status FROM workers_ai_quota_reservation_ledger WHERE request_id = ?"
  ).bind(requestId).first();

  if (existing) {
    const sameRequest = existing.usage_day === usageDay && existing.reserved_neurons === neurons;
    return sameRequest
      ? { allowed: existing.status === "reserved", id: existing.id, idempotent: true, status: existing.status }
      : { allowed: false, code: "REQUEST_ID_CONFLICT" };
  }

  const results = await db.batch([
    db.prepare(
      `UPDATE workers_ai_quota_daily_reservations
       SET reserved_neurons = reserved_neurons + ?, updated_at = CURRENT_TIMESTAMP
       WHERE usage_day = ? AND account_plan = 'free'
         AND snapshot_source = 'cloudflare_dashboard_verified'
         AND observed_used_neurons + reserved_neurons + ? <= daily_limit_neurons
         AND NOT EXISTS (
           SELECT 1 FROM workers_ai_quota_reservation_ledger WHERE request_id = ?
         )`
    ).bind(neurons, usageDay, neurons, requestId),
    db.prepare(
      `INSERT INTO workers_ai_quota_reservation_ledger
       (id, request_id, usage_day, reserved_neurons, status)
       SELECT ?, ?, usage_day, ?, 'reserved'
       FROM workers_ai_quota_daily_reservations
       WHERE usage_day = ? AND changes() = 1
         AND EXISTS (
           SELECT 1 FROM workers_ai_quota_daily_reservations
           WHERE usage_day = ? AND reserved_neurons >= ?
         )`
    ).bind(id, requestId, neurons, usageDay, usageDay, neurons)
  ]);

  if ((results[0]?.meta?.changes || 0) !== 1 || (results[1]?.meta?.changes || 0) !== 1) {
    return { allowed: false, code: "QUOTA_SNAPSHOT_MISSING_OR_LIMIT_REACHED" };
  }
  return { allowed: true, id, idempotent: false, status: "reserved", reservedNeurons: neurons };
}

/**
 * Consume the reservation after a separately authorized provider call, or
 * release it when no provider call was made. This function does not authorize
 * or perform that provider call.
 */
export async function settleWorkersAiQuotaReservation(db, { id, outcome, actualNeurons = 0 }) {
  if (!db || typeof db.prepare !== "function") throw new TypeError("A D1 database binding is required.");
  if (typeof id !== "string" || !id.trim()) throw new TypeError("Reservation ID is required.");
  if (outcome !== "consumed" && outcome !== "released") throw new TypeError("Invalid reservation outcome.");
  if (!Number.isSafeInteger(actualNeurons) || actualNeurons < 0) throw new TypeError("Actual neuron usage must be a non-negative integer.");
  if (outcome === "released" && actualNeurons !== 0) throw new TypeError("Released reservations cannot record usage.");

  const existing = await db.prepare(
    "SELECT reserved_neurons, status FROM workers_ai_quota_reservation_ledger WHERE id = ?"
  ).bind(id).first();
  if (!existing) return { settled: false, code: "RESERVATION_NOT_FOUND" };
  if (existing.status !== "reserved") return { settled: false, code: "RESERVATION_ALREADY_SETTLED", status: existing.status };
  if (actualNeurons > existing.reserved_neurons) return { settled: false, code: "ACTUAL_USAGE_EXCEEDS_RESERVATION" };

  const results = await db.batch([
    db.prepare(
      `UPDATE workers_ai_quota_reservation_ledger
       SET status = ?, actual_neurons = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND status = 'reserved'`
    ).bind(outcome, outcome === "consumed" ? actualNeurons : null, id),
    db.prepare(
      `UPDATE workers_ai_quota_daily_reservations
       SET reserved_neurons = reserved_neurons - (
             SELECT reserved_neurons FROM workers_ai_quota_reservation_ledger WHERE id = ?
           ),
           observed_used_neurons = observed_used_neurons + ?,
           updated_at = CURRENT_TIMESTAMP
       WHERE usage_day = (
             SELECT usage_day FROM workers_ai_quota_reservation_ledger WHERE id = ?
           )
         AND reserved_neurons >= (
             SELECT reserved_neurons FROM workers_ai_quota_reservation_ledger WHERE id = ?
           )
         AND changes() = 1`
    ).bind(id, outcome === "consumed" ? actualNeurons : 0, id, id)
  ]);

  if ((results[0]?.meta?.changes || 0) !== 1 || (results[1]?.meta?.changes || 0) !== 1) {
    throw new Error("Quota reservation settlement did not complete atomically.");
  }
  return { settled: true, status: outcome, actualNeurons };
}
