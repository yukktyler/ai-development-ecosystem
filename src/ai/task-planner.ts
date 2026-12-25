import { FREE_MODEL_ALLOWLIST, type FreeModelRouteResult } from "./model-router.mjs";

export type AssistantPlanCategory = "software" | "research" | "writing" | "data" | "general";

export type AssistantPlanStep = {
  order: number;
  specialist: string;
  objective: string;
  deliverable: string;
};

export type AssistantTaskPlan = {
  version: 1;
  category: AssistantPlanCategory;
  requestSummary: string;
  routing: {
    provider: "Cloudflare Workers AI";
    modelCandidates: string[];
    eligibleCandidates: FreeModelRouteResult["candidates"];
    routeReady: boolean;
    execution: "paused";
    reason: string;
  };
  steps: AssistantPlanStep[];
  completionChecks: string[];
  requiresApproval: string[];
};

const categories: Array<{ category: AssistantPlanCategory; pattern: RegExp }> = [
  { category: "software", pattern: /(?:\b(code|app|website|web site|software|bug|debug|fix|build|develop|program|api|database|deploy|repository|repo|frontend|backend)\b|កម្មវិធី|គេហទំព័រ|កូដ|ជួសជុល|បង្កើតប្រព័ន្ធ)/i },
  { category: "research", pattern: /(?:\b(research|compare|analy[sz]e|investigate|find out|evaluate|market|competitor)\b|ស្រាវជ្រាវ|វិភាគ|ប្រៀបធៀប)/i },
  { category: "writing", pattern: /(?:\b(write|draft|rewrite|translate|summari[sz]e|document|content|email)\b|សរសេរ|បកប្រែ|សង្ខេប)/i },
  { category: "data", pattern: /(?:\b(data|spreadsheet|excel|csv|report|chart|dashboard|calculate|dataset)\b|ទិន្នន័យ|របាយការណ៍|គណនា)/i }
];

const workflowTemplates: Record<AssistantPlanCategory, AssistantPlanStep[]> = {
  software: [
    { order: 1, specialist: "Requirements & Architecture", objective: "Clarify the requested outcome, inspect the existing system, and map dependencies before changing anything.", deliverable: "Requirements and implementation plan" },
    { order: 2, specialist: "Engineering", objective: "Implement the smallest complete change while preserving existing behavior, access controls, and data.", deliverable: "Working code changes" },
    { order: 3, specialist: "QA & Security", objective: "Run static checks, targeted tests, regression checks, and security review.", deliverable: "Test results and issue list" },
    { order: 4, specialist: "Release", objective: "Prepare deployment, verify the deployed commit and health checks, and report any remaining blocker.", deliverable: "Verified release report" }
  ],
  research: [
    { order: 1, specialist: "Research", objective: "Break the question into verifiable sub-questions and gather reliable evidence.", deliverable: "Evidence set with sources" },
    { order: 2, specialist: "Analysis", objective: "Compare findings, test assumptions, and identify uncertainty or conflicting evidence.", deliverable: "Comparative analysis" },
    { order: 3, specialist: "Synthesis", objective: "Convert the evidence into a concise answer with practical conclusions.", deliverable: "Final research brief" },
    { order: 4, specialist: "Quality Review", objective: "Check factual support, freshness, completeness, and citation quality.", deliverable: "Reviewed report" }
  ],
  writing: [
    { order: 1, specialist: "Brief Analyst", objective: "Identify audience, purpose, tone, language, and required facts.", deliverable: "Writing brief" },
    { order: 2, specialist: "Writer", objective: "Prepare the requested draft while preserving supplied facts and intent.", deliverable: "Complete draft" },
    { order: 3, specialist: "Editor & Localization", objective: "Improve clarity, consistency, grammar, and requested language quality.", deliverable: "Edited draft" },
    { order: 4, specialist: "Final Review", objective: "Check requirements, factual claims, formatting, and readiness to use.", deliverable: "Final copy" }
  ],
  data: [
    { order: 1, specialist: "Data Analyst", objective: "Inspect the data structure, definitions, completeness, and quality constraints.", deliverable: "Data quality assessment" },
    { order: 2, specialist: "Analytics", objective: "Perform the requested calculations and analysis with reproducible methods.", deliverable: "Analysis and calculations" },
    { order: 3, specialist: "Visualization", objective: "Present key patterns in suitable tables, charts, or a report.", deliverable: "Readable results" },
    { order: 4, specialist: "Validation", objective: "Reconcile totals, test edge cases, and explain limitations.", deliverable: "Validated report" }
  ],
  general: [
    { order: 1, specialist: "Task Analyst", objective: "Understand the desired outcome, constraints, and what constitutes completion.", deliverable: "Task definition" },
    { order: 2, specialist: "Execution Planner", objective: "Break the work into ordered, independently verifiable steps.", deliverable: "Action plan" },
    { order: 3, specialist: "Delivery Specialist", objective: "Prepare the requested result or artifact using approved tools.", deliverable: "Requested output" },
    { order: 4, specialist: "Quality Reviewer", objective: "Check the result against the request and report anything unfinished.", deliverable: "Completion review" }
  ]
};

export function buildAssistantTaskPlan(content: string, route: FreeModelRouteResult): AssistantTaskPlan {
  const category = categories.find(item => item.pattern.test(content))?.category || "general";
  const normalized = content.replace(/\s+/g, " ").trim();
  const requestSummary = normalized.length > 180 ? normalized.slice(0, 177) + "…" : normalized;
  return {
    version: 1,
    category,
    requestSummary,
    routing: {
      provider: "Cloudflare Workers AI",
      modelCandidates: [...FREE_MODEL_ALLOWLIST],
      eligibleCandidates: route.candidates,
      routeReady: route.ready,
      execution: "paused",
      reason: route.message || route.reason
    },
    steps: workflowTemplates[category].map(step => ({ ...step })),
    completionChecks: [
      "All requested deliverables are present.",
      "Relevant tests and quality checks pass.",
      "No unauthorized external action or paid service is used.",
      "Any remaining limitation is clearly reported."
    ],
    requiresApproval: [
      "Enable free-only AI inference and consume Workers AI quota.",
      "Any paid model, paid fallback, or billable external service.",
      "External side effects such as publishing, sending, deleting, or deploying."
    ]
  };
}

export function formatAssistantTaskPlan(plan: AssistantTaskPlan): string {
  const title = plan.category[0].toUpperCase() + plan.category.slice(1);
  const steps = plan.steps.map(step => `${step.order}. ${step.specialist}: ${step.objective} Deliverable: ${step.deliverable}.`).join("\n");
  return [
    "I prepared a draft execution plan for your request.",
    `Task type: ${title}.`,
    "This is a rule-based planning preview, not an AI-generated analysis. No AI model was called.",
    "Planned work:",
    steps,
    "Completion checks:",
    ...plan.completionChecks.map(check => `- ${check}`),
    "AI execution remains paused. The model router checks the live enabled catalog, but no model is invoked.",
    "Explicit approval is still required before consuming free AI quota, using any paid service, or performing external actions."
  ].join("\n");
}
