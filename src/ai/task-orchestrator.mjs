/**
 * Converts a deterministic assistant plan into a dependency-aware task graph.
 * This module only prepares orchestration metadata. It never executes tasks,
 * invokes providers, accesses credentials, or enables AI inference.
 */

const VALID_CATEGORIES = new Set(["software", "research", "writing", "data", "general"]);

export function buildAssistantExecutionGraph(plan, planId) {
  if (!plan || typeof plan !== "object" || !VALID_CATEGORIES.has(plan.category)) {
    throw new TypeError("A valid assistant task plan is required.");
  }
  if (typeof planId !== "string" || !/^[0-9a-f-]{36}$/i.test(planId)) {
    throw new TypeError("A valid plan identifier is required.");
  }
  if (!Array.isArray(plan.steps) || plan.steps.length < 1 || plan.steps.length > 12) {
    throw new TypeError("The task plan must contain between 1 and 12 steps.");
  }

  const seenOrders = new Set();
  const tasks = plan.steps.map((step, index) => {
    if (!step || !Number.isInteger(step.order) || step.order !== index + 1 ||
        typeof step.specialist !== "string" || !step.specialist.trim() ||
        typeof step.objective !== "string" || !step.objective.trim() ||
        typeof step.deliverable !== "string" || !step.deliverable.trim()) {
      throw new TypeError("Task steps must be complete and ordered without gaps.");
    }
    if (seenOrders.has(step.order)) throw new TypeError("Duplicate task order.");
    seenOrders.add(step.order);
    return {
      taskId: `${planId}:task:${step.order}`,
      order: step.order,
      specialist: step.specialist,
      objective: step.objective,
      deliverable: step.deliverable,
      dependsOn: index === 0 ? [] : [`${planId}:task:${step.order - 1}`],
      status: "blocked",
      executionAllowed: false
    };
  });

  return {
    version: 1,
    planId,
    mode: "sequential",
    status: "paused",
    executionAllowed: false,
    providerCallsAllowed: false,
    paidFallbackAllowed: false,
    tasks,
    nextRunnableTaskIds: [],
    blockedReason: "OWNER_APPROVAL_AND_RUNTIME_QUOTA_GUARD_REQUIRED"
  };
}
