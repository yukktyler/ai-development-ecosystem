export type AssistantExecutionGate = {
  allowed: boolean;
  mode: "free_only";
  provider: "cloudflare_workers_ai";
  modelKey: string | null;
  paidFallbackAllowed: false;
  blockers: string[];
};
export function evaluateAssistantExecutionGate(input: {
  globalLock: boolean;
  ownerApprovedFreeOnly: boolean;
  quotaGuardReady: boolean;
  adapterReady: boolean;
  provider: string;
  modelKey: string | null;
  paidFallbackAllowed: boolean;
}): AssistantExecutionGate;
export function claimNextAssistantTask(graph: any, gate: AssistantExecutionGate): {
  graph: any; claimedTask: any | null; blockedReason: string | null;
};
export function completeAssistantTask(graph: any, taskId: string, result: string, gate: AssistantExecutionGate): any;
export function aggregateAssistantExecution(graph: any): {
  completed: boolean; planId: string; status: string; deliverables: any[]; remainingTaskIds: string[];
};

export function buildAssistantTaskContext(graph: any, taskId: string, maxContextChars?: number): {
  taskId: string; order: number; specialist: string; objective: string; deliverable: string;
  dependencyResults: Array<{ taskId: string; specialist: string; deliverable: string; result: string }>;
  trustBoundary: string; providerCallAllowed: false;
};
