import type { AssistantTaskPlan } from "./task-planner";

export type AssistantExecutionTask = {
  taskId: string;
  order: number;
  specialist: string;
  objective: string;
  deliverable: string;
  dependsOn: string[];
  status: "blocked";
  executionAllowed: false;
};

export type AssistantExecutionGraph = {
  version: 1;
  planId: string;
  mode: "sequential";
  status: "paused";
  executionAllowed: false;
  providerCallsAllowed: false;
  paidFallbackAllowed: false;
  tasks: AssistantExecutionTask[];
  nextRunnableTaskIds: string[];
  blockedReason: "OWNER_APPROVAL_AND_RUNTIME_QUOTA_GUARD_REQUIRED";
};

export function buildAssistantExecutionGraph(
  plan: AssistantTaskPlan,
  planId: string
): AssistantExecutionGraph;
