import {
  aggregateAssistantExecution,
  buildAssistantTaskContext,
  claimNextAssistantTask,
  completeAssistantTask
} from "./execution-engine.mjs";

const DEFAULT_TIMEOUT_MS = 30000;
const MAX_TIMEOUT_MS = 60000;
const MAX_OUTPUT_CHARS = 20000;

function validateOptions(options) {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxAttempts = options.maxAttempts ?? 2;
  const retryDelayMs = options.retryDelayMs ?? 100;
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > MAX_TIMEOUT_MS ||
      !Number.isSafeInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 2 ||
      !Number.isSafeInteger(retryDelayMs) || retryDelayMs < 0 || retryDelayMs > 1000) {
    throw new TypeError("Specialist execution bounds are invalid.");
  }
  return { timeoutMs, maxAttempts, retryDelayMs, signal: options.signal };
}

function abortError(reason = "SPECIALIST_EXECUTION_CANCELLED") {
  const error = new Error(reason);
  error.code = reason;
  return error;
}

async function executeBounded(executeSpecialist, payload, options) {
  const controller = new AbortController();
  let timer;
  let externalAbort;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(abortError("SPECIALIST_TIMEOUT"));
    }, options.timeoutMs);
  });
  const cancelled = new Promise((_, reject) => {
    if (!options.signal) return;
    externalAbort = () => {
      controller.abort();
      reject(abortError());
    };
    if (options.signal.aborted) externalAbort();
    else options.signal.addEventListener("abort", externalAbort, { once: true });
  });
  try {
    return await Promise.race([
      Promise.resolve().then(() => executeSpecialist({
        ...payload,
        signal: controller.signal
      })),
      timeout,
      cancelled
    ]);
  } finally {
    clearTimeout(timer);
    if (externalAbort && options.signal) {
      options.signal.removeEventListener("abort", externalAbort);
    }
  }
}

function failedGraph(graph, taskId, reason, attempts) {
  return {
    ...graph,
    tasks: graph.tasks.map(task => task.taskId === taskId
      ? { ...task, status: "failed", executionAllowed: false, attempts, failureCode: reason }
      : { ...task }),
    status: "failed",
    executionAllowed: false,
    providerCallsAllowed: false,
    paidFallbackAllowed: false,
    nextRunnableTaskIds: [],
    blockedReason: reason
  };
}

/**
 * Sequential specialist coordinator with bounded timeout, one safe retry,
 * cancellation propagation, stable idempotency keys and output limits.
 * It contains no provider/network implementation and is not wired to a route.
 */
export async function coordinateAssistantTasks(graph, gate, executeSpecialist, rawOptions = {}) {
  if (typeof executeSpecialist !== "function") {
    throw new TypeError("A specialist executor callback is required.");
  }
  const options = validateOptions(rawOptions);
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
    if (options.signal?.aborted) {
      return {
        graph: { ...current, status: "paused", executionAllowed: false, providerCallsAllowed: false, paidFallbackAllowed: false },
        completed: false,
        blockedReason: "SPECIALIST_EXECUTION_CANCELLED",
        failedTaskId: null,
        deliverables: []
      };
    }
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
    let output;
    let failureCode = "SPECIALIST_EXECUTION_FAILED";
    let attempts = 0;
    for (let attempt = 1; attempt <= options.maxAttempts; attempt++) {
      attempts = attempt;
      try {
        const context = buildAssistantTaskContext(current, task.taskId);
        output = await executeBounded(executeSpecialist, {
          task,
          context,
          provider: gate.provider,
          modelKey: gate.modelKey,
          attempt,
          idempotencyKey: task.taskId
        }, options);
        if (typeof output !== "string" || !output.trim() || output.length > MAX_OUTPUT_CHARS) {
          failureCode = "SPECIALIST_OUTPUT_INVALID";
          break;
        }
        failureCode = null;
        break;
      } catch (error) {
        failureCode = error?.code === "SPECIALIST_TIMEOUT"
          ? "SPECIALIST_TIMEOUT"
          : error?.code === "SPECIALIST_EXECUTION_CANCELLED"
            ? "SPECIALIST_EXECUTION_CANCELLED"
            : "SPECIALIST_EXECUTION_FAILED";
        if (failureCode === "SPECIALIST_EXECUTION_CANCELLED" ||
            failureCode === "SPECIALIST_TIMEOUT" || attempt === options.maxAttempts) break;
        if (options.retryDelayMs) {
          await new Promise(resolve => setTimeout(resolve, options.retryDelayMs));
        }
      }
    }

    if (failureCode) {
      const failed = failedGraph(current, task.taskId, failureCode, attempts);
      return {
        graph: failed,
        completed: false,
        blockedReason: failureCode,
        failedTaskId: task.taskId,
        deliverables: []
      };
    }
    current = completeAssistantTask(current, task.taskId, output, gate);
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
