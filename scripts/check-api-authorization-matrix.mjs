import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync("src/index.ts", "utf8");

function section(startName, endName) {
  const start = source.indexOf(`async function ${startName}(`);
  const asyncEnd = endName ? source.indexOf(`\nasync function ${endName}(`, start + 10) : -1;
  const syncEnd = endName ? source.indexOf(`\nfunction ${endName}(`, start + 10) : -1;
  const end = endName ? (asyncEnd >= 0 ? asyncEnd : syncEnd) : source.length;
  assert.ok(start >= 0 && end > start, `${startName} handler must exist`);
  return source.slice(start, end);
}

function route(handler, startMarker, endMarker) {
  const start = handler.indexOf(startMarker);
  const end = endMarker ? handler.indexOf(endMarker, start + startMarker.length) : handler.length;
  assert.ok(start >= 0 && end > start, `route block not found: ${startMarker}`);
  return handler.slice(start, end);
}

const handlers = {
  projects: section("handleProjects", "handleAgents"),
  agents: section("handleAgents", "handleWorkflows"),
  workflows: section("handleWorkflows", "handleExecutions"),
  executions: section("handleExecutions", "handleUsagePolicy"),
  usage: section("handleUsagePolicy", "handleProviders"),
  providers: section("handleProviders", "handleSecurity"),
  security: section("handleSecurity", "handleAuth"),
  auth: section("handleAuth", "constantTimeEqual"),
  assistant: section("handleAssistant", "handleApi")
};

for (const [name, handler] of Object.entries(handlers)) {
  if (name === "auth") continue; // Login, bootstrap, and logout are intentionally public entry points.
  assert.match(handler, /const user = await currentUser\(request, env\)/,
    `${name} API must resolve its actor from the server-side session`);
  assert.match(handler, /if \(!user\) return json\(\{ error: "Authentication required" \}, 401\)/,
    `${name} API must reject unauthenticated requests`);
}

const projectCreate = route(handlers.projects, 'if (request.method === "POST" && path === "/api/projects")', 'if (projectMatch && request.method === "PATCH")');
const projectUpdate = route(handlers.projects, 'if (projectMatch && request.method === "PATCH")', 'return json({ error: "Not found"');
for (const [name, block] of [["project create", projectCreate], ["project update", projectUpdate]]) {
  assert.match(block, /sameOrigin\(request\)/, `${name} must enforce same-origin mutation requests`);
  assert.match(block, /\["owner", "admin", "developer"\]\.includes\(user\.role\)/,
    `${name} must allow only Owner, Admin, or Developer`);
}

const agentCreate = route(handlers.agents, 'if (path === "/api/agents" && request.method === "POST")', "if (match && request.method === \"PATCH\")");
const agentUpdate = route(handlers.agents, 'if (match && request.method === "PATCH")', 'return json({ error: "Not found"');
for (const [name, block] of [["agent create", agentCreate], ["agent update", agentUpdate]]) {
  assert.match(block, /sameOrigin\(request\)/, `${name} must enforce same-origin mutation requests`);
  assert.match(block, /\["owner", "admin"\]\.includes\(user\.role\)/,
    `${name} must be restricted to Owner or Admin`);
}

const workflowCreate = route(handlers.workflows, 'if (path === "/api/workflows" && request.method === "POST")', "const workflowMatch");
const workflowDecision = route(handlers.workflows, 'if (decisionMatch && request.method === "POST")', "const enqueueMatch");
const workflowEnqueue = route(handlers.workflows, 'if (enqueueMatch && request.method === "POST")', "return json({ error: \"Not found\"");
assert.match(workflowCreate, /sameOrigin\(request\)/);
assert.match(workflowCreate, /\["owner", "admin", "developer"\]\.includes\(user\.role\)/);
assert.match(workflowDecision, /sameOrigin\(request\)/);
assert.match(workflowDecision, /\["owner", "admin"\]\.includes\(user\.role\)/,
  "workflow approval decisions must be limited to Owner and Admin");
assert.match(workflowEnqueue, /sameOrigin\(request\)/);
assert.match(workflowEnqueue, /user\.role !== "owner"/,
  "only Owner may enqueue an execution job");

for (const [marker, label] of [
  ['if (path === "/api/executions/export" && request.method === "GET")', "execution export"],
  ['if (path === "/api/executions/analytics" && request.method === "GET")', "execution analytics"],
  ['if (preflightMatch && request.method === "GET")', "execution preflight"],
  ['if (dryRunMatch && request.method === "POST")', "execution dry-run"],
  ['if (retryMatch && request.method === "POST")', "execution retry"],
  ['if (cancelMatch && request.method === "POST")', "execution cancellation"]
]) {
  const start = handlers.executions.indexOf(marker);
  assert.ok(start >= 0, `${label} route must exist`);
  const block = handlers.executions.slice(start, start + 1200);
  assert.match(block, /user\.role !== "owner"/, `${label} must be Owner-only`);
  if (marker.includes('request.method === "POST"')) {
    assert.match(block, /sameOrigin\(request\)/, `${label} must enforce same-origin mutation requests`);
  }
}

assert.match(handlers.providers, /if \(user\.role !== "owner" && user\.role !== "admin"\)/,
  "provider credentials and provider configuration must be Owner/Admin-only");
assert.match(handlers.security, /if \(!\["owner", "admin"\]\.includes\(user\.role\)\)/,
  "security, member, session, and audit administration must be Owner/Admin-only");
assert.match(handlers.usage, /if \(user\.role !== "owner"\)/,
  "only Owner may change organization AI policy");
assert.match(handlers.usage, /sameOrigin\(request\)/,
  "AI policy changes must enforce same-origin mutation requests");

for (const [name, marker] of [
  ["member creation", 'if (path === "/api/security/members" && request.method === "POST")'],
  ["session revocation", 'if (revokeMatch && request.method === "POST")'],
  ["member role/status update", 'if (memberMatch && request.method === "PATCH")']
]) {
  const start = handlers.security.indexOf(marker);
  assert.ok(start >= 0, `${name} route must exist`);
  assert.match(handlers.security.slice(start, start + 900), /sameOrigin\(request\)/,
    `${name} must enforce same-origin mutation requests`);
}

for (const marker of [
  'if (path === "/api/auth/logout" && request.method === "POST")',
  'if (path === "/api/auth/bootstrap" && request.method === "POST")',
  'if (path === "/api/auth/login" && request.method === "POST")'
]) {
  const start = handlers.auth.indexOf(marker);
  assert.ok(start >= 0, `auth route must exist: ${marker}`);
  assert.match(handlers.auth.slice(start, start + 900), /sameOrigin\(request\)/,
    "authentication state changes must enforce same-origin requests");
}

assert.match(handlers.assistant, /if \(path === "\/api\/assistant\/messages" && request\.method === "POST"\)[\s\S]*sameOrigin\(request\)/,
  "assistant message writes must enforce same-origin mutation requests");

if (/[\u0E00-\u0E7F]/u.test(source)) {
  throw new Error("Thai script is prohibited.");
}

console.log("✓ API authorization matrix: authenticated sessions, role boundaries, and same-origin mutation guards are present.");
