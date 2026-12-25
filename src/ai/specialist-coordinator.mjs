import {
  aggregateAssistantExecution,
  buildAssistantTaskContext,
  claimNextAssistantTask,
  completeAssistantTask
} from "./execution-engine.mjs";

/**
 * Sequentially coordinates specialists using an injected executor.
 * This module contains no network/provider implementation. Production callers
 * must pass the separately evaluated execution gate; the production gate
 * remains hard-disabled and this coordinator is not connected to a route.
 */
export async function coordinateAssistantTasks(graph, gate, executeSpecialist) {
  if (typeof executeSpecialist !== "function") {
    throw new TypeError("A specialist executor callback is required.");
  }
  if (!gate || gate.allowed !== true) {
    return {
      graph,
      completed: false,
      blockedReason: "EXECUTION_GATE_BLOCKED",
      failedTaskId: null,
      deliverables: []
    };
  }
  if (gate.mode !== "free_only" || gate.provider !== "cloudflare_workers_ai" ||
      gate.paidFallbackAllowed !== false || typeof gate.modelKey !== "string") {
    throw new Error("Specialist coordination requires the strict free-only execution gate.");
  }

  let current = graph;
  const maxSteps = Math.min(Array.isArray(graph?.tasks) ? graph.tasks.length : 0, 12);
  for (let index = 0; index < maxSteps; index++) {
    const claim = claimNextAssistantTask(current, gate);
    current = claim.graph;
    if (!claim.claimedTask) {
      const summary = aggregateAssistantExecution(current);
      return {
        graph: current,
        completed: summary.completed,
        blockedReason: claim.blockedReason,
        failedTaskId: null,
        deliverables: summary.deliverables
      };
    }

    const task = claim.claimedTask;
    try {
      const context = buildAssistantTaskContext(current, task.taskId);
      const output = await executeSpecialist({
        task,
        context,
        provider: gate.provider,
        modelKey: gate.modelKey
      });
      if (typeof output !== "string" || !output.trim() || output.length > 20000) {
        throw new TypeError("SPECIALIST_OUTPUT_INVALID");
      }
      current = completeAssistantTask(current, task.taskId, output, gate);
    } catch {
      const tasks = current.tasks.map(candidate => candidate.taskId === task.taskId
        ? { ...candidate, status: "failed", executionAllowed: false }
        : { ...candidate });
      current = {
        ...current,
        tasks,
        status: "failed",
        executionAllowed: false,
        providerCallsAllowed: false,
        paidFallbackAllowed: false,
        nextRunnableTaskIds: [],
        blockedReason: "SPECIALIST_EXECUTION_FAILED"
      };
      return {
        graph: current,
        completed: false,
        blockedReason: "SPECIALIST_EXECUTION_FAILED",
        failedTaskId: task.taskId,
        deliverables: []
      };
    }
  }

  const summary = aggregateAssistantExecution(current);
  return {
    graph: current,
    completed: summary.completed,
    blockedReason: summary.completed ? null : "COORDINATOR_STEP_LIMIT_REACHED",
    failedTaskId: null,
    deliverables: summary.deliverables
  };
}
