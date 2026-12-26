import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";

const BASE_URL = "http://127.0.0.1:8787";
const ORIGIN = BASE_URL;
const BOOTSTRAP_KEY = "local-only-bootstrap-key";
const OWNER_USERNAME = "e2e_owner";
const OWNER_PASSWORD = "Owner-Test-Password-2026";
const VIEWER_USERNAME = "e2e_viewer";
const VIEWER_PASSWORD = "Viewer-Test-Password-2026";
const CREDENTIAL_KEY = "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
const WRANGLER = ["exec", "--yes", "--package=wrangler@4.177.0", "--", "wrangler"];

function runWrangler(args) {
  const result = spawnSync("npm", [...WRANGLER, ...args], {
    encoding: "utf8",
    env: { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false" },
    timeout: 120_000
  });
  if (result.status !== 0) {
    throw new Error(`Wrangler command failed: ${args.join(" ")}\n${result.stdout || ""}\n${result.stderr || ""}`);
  }
  return result.stdout;
}

async function waitForWorker(child) {
  let lastError;
  for (let attempt = 0; attempt < 60; attempt++) {
    if (child.exitCode !== null) throw new Error("Local Worker exited before becoming ready.");
    try {
      const response = await fetch(`${BASE_URL}/api/health`);
      if (response.ok) {
        const body = await response.json();
        if (body.status === "ok" && body.database === "connected") return;
      }
    } catch (error) { lastError = error; }
    await delay(1000);
  }
  throw new Error(`Local Worker did not become ready: ${String(lastError || "")}`);
}

async function request(path, { method = "GET", body, cookie, origin = ORIGIN } = {}) {
  const headers = new Headers();
  if (body !== undefined) headers.set("Content-Type", "application/json");
  if (cookie) headers.set("Cookie", cookie);
  if (origin !== null && method !== "GET" && method !== "HEAD") headers.set("Origin", origin);
  const response = await fetch(`${BASE_URL}${path}`, {
    method, headers, body: body === undefined ? undefined : JSON.stringify(body), redirect: "manual"
  });
  const contentType = response.headers.get("content-type") || "";
  const data = contentType.includes("application/json") ? await response.json() : null;
  const cookieValue = (response.headers.get("set-cookie") || "").split(";")[0];
  return { response, data, cookie: cookieValue };
}

function expectStatus(result, expected, label) {
  assert.equal(result.response.status, expected,
    `${label}: expected HTTP ${expected}, received ${result.response.status}; body=${JSON.stringify(result.data)}`);
}

runWrangler(["d1", "migrations", "apply", "ai-development-ecosystem", "--local", "--force"]);
const child = spawn("npm", [
  ...WRANGLER, "dev", "--local", "--ip", "127.0.0.1", "--port", "8787",
  "--var", `OWNER_BOOTSTRAP_KEY:${BOOTSTRAP_KEY}`,
  "--var", `CREDENTIAL_ENCRYPTION_KEY:${CREDENTIAL_KEY}`,
  "--log-level", "error"
], { stdio: "ignore", env: { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false" } });

try {
  await waitForWorker(child);
  const status = await request("/api/auth/status");
  expectStatus(status, 200, "auth status");
  assert.equal(status.data.initialized, false, "isolated test D1 must start empty");
  assert.equal(status.data.bootstrapConfigured, true);
  assert.equal(status.data.credentialEncryptionConfigured, true);
  expectStatus(await request("/api/projects"), 401, "anonymous project access");

  expectStatus(await request("/api/auth/bootstrap", {
    method: "POST", origin: "https://attacker.invalid",
    body: { bootstrapKey: BOOTSTRAP_KEY, username: OWNER_USERNAME, password: OWNER_PASSWORD }
  }), 403, "cross-origin bootstrap");

  const bootstrap = await request("/api/auth/bootstrap", {
    method: "POST",
    body: { bootstrapKey: BOOTSTRAP_KEY, username: OWNER_USERNAME, password: OWNER_PASSWORD,
      displayName: "E2E Owner", organizationName: "E2E Workspace" }
  });
  expectStatus(bootstrap, 201, "owner bootstrap");
  assert.ok(bootstrap.cookie.startsWith("__Host-aide_session="), "bootstrap must issue secure session cookie");
  const ownerCookie = bootstrap.cookie;

  const ownerMe = await request("/api/auth/me", { cookie: ownerCookie });
  expectStatus(ownerMe, 200, "owner session");
  assert.equal(ownerMe.data.user.role, "owner");
  assert.equal(ownerMe.data.user.username, OWNER_USERNAME);

  expectStatus(await request("/api/auth/bootstrap", {
    method: "POST",
    body: { bootstrapKey: BOOTSTRAP_KEY, username: "second_owner", password: OWNER_PASSWORD }
  }), 409, "one-time bootstrap must reject reinitialization");

  expectStatus(await request("/api/projects", {
    method: "POST", cookie: ownerCookie, origin: "https://attacker.invalid",
    body: { name: "Cross-Origin Project" }
  }), 403, "cross-origin project mutation");

  const createdProject = await request("/api/projects", {
    method: "POST", cookie: ownerCookie, body: { name: "Owner Private Project", description: "Local E2E fixture" }
  });
  expectStatus(createdProject, 201, "owner project creation");
  const projectId = createdProject.data.project.id;
  assert.ok(projectId, "created project must have an ID");

  // Seed a second membership for the same identity in the isolated local D1 database.
  const ownerId = ownerMe.data.user.id;
  const firstOrganizationId = ownerMe.data.user.organization_id;
  const secondOrganizationId = crypto.randomUUID();
  runWrangler(["d1", "execute", "ai-development-ecosystem", "--local", "--command",
    `INSERT INTO organizations (id, name, owner_user_id) VALUES ('${secondOrganizationId}', 'Second E2E Workspace', '${ownerId}')`]);
  runWrangler(["d1", "execute", "ai-development-ecosystem", "--local", "--command",
    `INSERT INTO memberships (id, organization_id, user_id, role) VALUES ('${crypto.randomUUID()}', '${secondOrganizationId}', '${ownerId}', 'owner')`]);
  runWrangler(["d1", "execute", "ai-development-ecosystem", "--local", "--command",
    `INSERT INTO organization_ai_policies (id, organization_id) VALUES ('${crypto.randomUUID()}', '${secondOrganizationId}')`]);

  const organizationSelection = await request("/api/auth/login", {
    method: "POST", body: { username: OWNER_USERNAME, password: OWNER_PASSWORD }
  });
  expectStatus(organizationSelection, 200, "multi-organization login selection");
  assert.equal(organizationSelection.data.requiresOrganizationSelection, true);
  assert.equal(organizationSelection.data.organizations.length, 2);
  assert.ok(organizationSelection.data.organizations.some(item => item.id === firstOrganizationId));
  assert.ok(organizationSelection.data.organizations.some(item => item.id === secondOrganizationId));

  expectStatus(await request("/api/auth/login", {
    method: "POST",
    body: { username: OWNER_USERNAME, password: OWNER_PASSWORD, organizationId: crypto.randomUUID() }
  }), 403, "login rejects organization without active membership");

  const secondOrgLogin = await request("/api/auth/login", {
    method: "POST",
    body: { username: OWNER_USERNAME, password: OWNER_PASSWORD, organizationId: secondOrganizationId }
  });
  expectStatus(secondOrgLogin, 200, "login selects second organization");
  const secondOrgCookie = secondOrgLogin.cookie;

  const credentialCreate = await request("/api/providers/credentials", {
    method: "POST", cookie: ownerCookie,
    body: { providerId: "openai", label: "E2E Private Credential", apiKey: "sk-test-credential-never-call" }
  });
  expectStatus(credentialCreate, 201, "first organization stores encrypted provider credential");
  const credentialId = credentialCreate.data.credential.id;
  assert.ok(credentialId, "created provider credential must have an ID");
  assert.equal(credentialCreate.data.credential.secret_hint, "••••call");
  assert.equal(JSON.stringify(credentialCreate.data).includes("encrypted_secret"), false,
    "credential creation response must never expose encrypted secret material");
  assert.equal(JSON.stringify(credentialCreate.data).includes("sk-test-credential-never-call"), false,
    "credential creation response must never echo the submitted API key");
  const invalidProviderEndpoints = [
    "http://example.com",
    "https://localhost",
    "https://service.local",
    "https://127.0.0.1",
    "https://10.0.0.1",
    "https://192.168.1.10",
    "https://169.254.169.254",
    "https://172.16.0.1",
    "https://[::1]",
    "https://user:password@example.com",
    "https://example.com:8443",
    "https://example.com/?token=secret",
    "https://example.com/#fragment"
  ];
  for (let index = 0; index < invalidProviderEndpoints.length; index++) {
    expectStatus(await request("/api/providers/credentials", {
      method: "POST", cookie: ownerCookie,
      body: {
        providerId: "microsoft_phi",
        label: `Rejected Endpoint ${index + 1}`,
        apiKey: "fake-provider-key",
        apiBaseUrl: invalidProviderEndpoints[index]
      }
    }), 400, `reject unsafe custom provider endpoint ${index + 1}`);
  }
  const safeEndpointCredential = await request("/api/providers/credentials", {
    method: "POST", cookie: ownerCookie,
    body: {
      providerId: "microsoft_phi",
      label: "E2E Safe Custom Endpoint",
      apiKey: "fake-provider-key",
      apiBaseUrl: "https://example.com/v1/"
    }
  });
  expectStatus(safeEndpointCredential, 201, "accept valid public HTTPS custom endpoint");
  assert.equal(safeEndpointCredential.data.credential.api_base_url, "https://example.com/v1");
  expectStatus(await request(`/api/providers/credentials/${safeEndpointCredential.data.credential.id}`, {
    method: "DELETE", cookie: ownerCookie
  }), 200, "delete custom endpoint test credential");

  const firstOrgCredentials = await request("/api/providers/credentials", { cookie: ownerCookie });
  expectStatus(firstOrgCredentials, 200, "first organization reads its provider credentials");
  assert.equal(firstOrgCredentials.data.credentials.length, 1);
  assert.equal(firstOrgCredentials.data.credentials[0].id, credentialId);
  assert.equal(JSON.stringify(firstOrgCredentials.data).includes("encrypted_secret"), false,
    "credential list must never expose encrypted secret material");
  const secondOrgCredentials = await request("/api/providers/credentials", { cookie: secondOrgCookie });
  expectStatus(secondOrgCredentials, 200, "second organization reads its provider credentials");
  assert.equal(secondOrgCredentials.data.credentials.length, 0,
    "second organization must not see first organization's provider credentials");
  expectStatus(await request(`/api/providers/credentials/${credentialId}`, {
    method: "DELETE", cookie: secondOrgCookie
  }), 404, "second organization cannot delete first organization's provider credential");

  const secondOrgProjects = await request("/api/projects", { cookie: secondOrgCookie });
  expectStatus(secondOrgProjects, 200, "second organization project list");
  assert.equal(secondOrgProjects.data.projects.length, 0,
    "second organization must not see the first organization's projects");
  expectStatus(await request(`/api/projects/${projectId}`, { cookie: secondOrgCookie }), 404,
    "second organization cannot read a first-organization project");
  const firstOrgProjects = await request("/api/projects", { cookie: ownerCookie });
  expectStatus(firstOrgProjects, 200, "original organization session remains bound");
  assert.ok(firstOrgProjects.data.projects.some(project => project.id === projectId));
  expectStatus(await request("/api/projects", {
    method: "POST", cookie: secondOrgCookie,
    body: { name: "Second Organization Project" }
  }), 201, "second organization can create its own project");


  const viewerCreate = await request("/api/security/members", {
    method: "POST", cookie: ownerCookie,
    body: { username: VIEWER_USERNAME, password: VIEWER_PASSWORD, displayName: "E2E Viewer", role: "viewer" }
  });
  expectStatus(viewerCreate, 201, "owner creates viewer");
  const viewerId = viewerCreate.data.member.id;
  assert.equal(viewerCreate.data.member.role, "viewer");

  expectStatus(await request("/api/auth/login", {
    method: "POST", body: { username: VIEWER_USERNAME, password: "wrong-password" }
  }), 401, "invalid password");

  const viewerLogin = await request("/api/auth/login", {
    method: "POST", body: { username: VIEWER_USERNAME, password: VIEWER_PASSWORD }
  });
  expectStatus(viewerLogin, 200, "viewer login");
  const viewerCookie = viewerLogin.cookie;
  assert.ok(viewerCookie.startsWith("__Host-aide_session="), "login must issue secure session cookie");

  const viewerMe = await request("/api/auth/me", { cookie: viewerCookie });
  expectStatus(viewerMe, 200, "viewer session");
  assert.equal(viewerMe.data.user.role, "viewer");

  const viewerProjects = await request("/api/projects", { cookie: viewerCookie });
  expectStatus(viewerProjects, 200, "viewer read projects");
  assert.ok(viewerProjects.data.projects.some(project => project.id === projectId),
    "viewer should read projects in their active organization");

  expectStatus(await request("/api/security", { cookie: viewerCookie }), 403,
    "viewer cannot access security administration");
  expectStatus(await request("/api/projects", {
    method: "POST", cookie: viewerCookie, body: { name: "Viewer Forbidden Project" }
  }), 403, "viewer cannot create projects");
  expectStatus(await request("/api/agents", {
    method: "POST", cookie: viewerCookie, body: { name: "Viewer Forbidden Agent", department: "research" }
  }), 403, "viewer cannot create agents");

  const adminCreate = await request("/api/security/members", {
    method: "POST", cookie: ownerCookie,
    body: { username: "e2e_admin", password: "Admin-Test-Password-2026", role: "admin" }
  });
  expectStatus(adminCreate, 201, "owner creates admin");
  const adminLogin = await request("/api/auth/login", {
    method: "POST", body: { username: "e2e_admin", password: "Admin-Test-Password-2026" }
  });
  expectStatus(adminLogin, 200, "admin login");
  const adminCookie = adminLogin.cookie;
  expectStatus(await request("/api/security", { cookie: adminCookie }), 200,
    "admin can access security administration");
  expectStatus(await request("/api/security/members", {
    method: "POST", cookie: adminCookie,
    body: { username: "forbidden_admin", password: "Forbidden-Admin-Password-2026", role: "admin" }
  }), 400, "admin cannot create another admin");
  expectStatus(await request("/api/providers", { cookie: adminCookie }), 200,
    "admin can read provider catalog");
  expectStatus(await request("/api/usage/policy", {
    method: "PATCH", cookie: adminCookie, body: { requireApproval: false }
  }), 403, "admin cannot change organization AI policy");
  expectStatus(await request(`/api/security/members/${ownerId}`, {
    method: "PATCH", cookie: adminCookie, body: { status: "suspended" }
  }), 403, "admin cannot suspend owner");
  expectStatus(await request(`/api/security/members/${ownerId}/revoke-sessions`, {
    method: "POST", cookie: adminCookie, body: {}
  }), 403, "admin cannot revoke owner sessions");

  const adminProject = await request("/api/projects", {
    method: "POST", cookie: adminCookie,
    body: { name: "Admin E2E Project", description: "Admin permitted project fixture" }
  });
  expectStatus(adminProject, 201, "admin creates project");
  const adminProjectId = adminProject.data.project.id;
  expectStatus(await request(`/api/projects/${adminProjectId}`, {
    method: "PATCH", cookie: adminCookie, body: { description: "Admin updated project" }
  }), 200, "admin updates project");
  const adminAgent = await request("/api/agents", {
    method: "POST", cookie: adminCookie,
    body: { name: "Admin E2E Agent", department: "qa", roleDescription: "Admin role test" }
  });
  expectStatus(adminAgent, 201, "admin creates agent");
  expectStatus(await request(`/api/agents/${adminAgent.data.agent.id}`, {
    method: "PATCH", cookie: adminCookie, body: { status: "paused" }
  }), 200, "admin updates agent");

  const adminDeveloper = await request("/api/security/members", {
    method: "POST", cookie: adminCookie,
    body: { username: "admin_created_dev", password: "Admin-Created-Developer-2026", role: "developer" }
  });
  expectStatus(adminDeveloper, 201, "admin creates developer");
  assert.equal(adminDeveloper.data.member.role, "developer");

  const developerCreate = await request("/api/security/members", {
    method: "POST", cookie: ownerCookie,
    body: { username: "e2e_developer", password: "Developer-Test-Password-2026", role: "developer" }
  });
  expectStatus(developerCreate, 201, "owner creates developer");
  assert.equal(developerCreate.data.member.role, "developer");
  const developerLogin = await request("/api/auth/login", {
    method: "POST", body: { username: "e2e_developer", password: "Developer-Test-Password-2026" }
  });
  expectStatus(developerLogin, 200, "developer login");
  const developerCookie = developerLogin.cookie;
  const developerMe = await request("/api/auth/me", { cookie: developerCookie });
  expectStatus(developerMe, 200, "developer session");
  assert.equal(developerMe.data.user.role, "developer");

  const developerProject = await request("/api/projects", {
    method: "POST", cookie: developerCookie,
    body: { name: "Developer E2E Project", description: "Developer permitted project fixture" }
  });
  expectStatus(developerProject, 201, "developer creates project");
  const developerProjectId = developerProject.data.project.id;
  expectStatus(await request(`/api/projects/${developerProjectId}`, {
    method: "PATCH", cookie: developerCookie,
    body: { description: "Developer updated project" }
  }), 200, "developer updates project");
  expectStatus(await request("/api/agents", {
    method: "POST", cookie: developerCookie,
    body: { name: "Developer Forbidden Agent", department: "coding" }
  }), 403, "developer cannot create agents");
  expectStatus(await request("/api/security", { cookie: developerCookie }), 403,
    "developer cannot access security administration");
  expectStatus(await request("/api/providers", { cookie: developerCookie }), 403,
    "developer cannot access provider administration");
  expectStatus(await request("/api/usage/policy", {
    method: "PATCH", cookie: developerCookie, body: { allowAiExecution: true }
  }), 403, "developer cannot change AI execution policy");

  const developerWorkflow = await request("/api/workflows", {
    method: "POST", cookie: developerCookie,
    body: { projectId: developerProjectId, name: "Developer E2E Workflow", steps: [{ title: "Developer task", description: "Role boundary fixture" }] }
  });
  expectStatus(developerWorkflow, 201, "developer creates workflow");
  const developerWorkflowId = developerWorkflow.data.workflow.id;
  expectStatus(await request(`/api/workflows/${developerWorkflowId}/decision`, {
    method: "POST", cookie: developerCookie, body: { decision: "approved" }
  }), 403, "developer cannot approve workflow");
  expectStatus(await request(`/api/workflows/${developerWorkflowId}/enqueue`, {
    method: "POST", cookie: developerCookie, body: { mode: "dry_run" }
  }), 403, "developer cannot enqueue workflow execution");

  const approvedWorkflow = await request("/api/workflows", {
    method: "POST", cookie: ownerCookie,
    body: { projectId, name: "Approved E2E Workflow", steps: [{ title: "Prepare deliverables", description: "Approval integration test" }] }
  });
  expectStatus(approvedWorkflow, 201, "owner creates workflow awaiting approval");
  const approvedWorkflowId = approvedWorkflow.data.workflow.id;
  const adminDecision = await request(`/api/workflows/${approvedWorkflowId}/decision`, {
    method: "POST", cookie: adminCookie, body: { decision: "approved" }
  });
  expectStatus(adminDecision, 200, "admin approves workflow");
  assert.equal(adminDecision.data.executionStarted, false);
  expectStatus(await request(`/api/workflows/${approvedWorkflowId}/decision`, {
    method: "POST", cookie: ownerCookie, body: { decision: "approved" }
  }), 409, "workflow approval cannot be applied twice");
  expectStatus(await request(`/api/workflows/${approvedWorkflowId}/enqueue`, {
    method: "POST", cookie: adminCookie, body: { mode: "dry_run" }
  }), 403, "admin cannot enqueue execution");
  const enqueue = await request(`/api/workflows/${approvedWorkflowId}/enqueue`, {
    method: "POST", cookie: ownerCookie, body: { mode: "dry_run" }
  });
  expectStatus(enqueue, 201, "owner queues approved workflow as dry-run");
  assert.equal(enqueue.data.execution.mode, "dry_run");

  const rejectedWorkflow = await request("/api/workflows", {
    method: "POST", cookie: ownerCookie,
    body: { projectId, name: "Rejected E2E Workflow", steps: [{ title: "Do not run", description: "Rejection cleanup test" }] }
  });
  expectStatus(rejectedWorkflow, 201, "owner creates workflow for rejection test");
  const rejectedWorkflowId = rejectedWorkflow.data.workflow.id;
  const rejection = await request(`/api/workflows/${rejectedWorkflowId}/decision`, {
    method: "POST", cookie: ownerCookie, body: { decision: "rejected" }
  });
  expectStatus(rejection, 200, "owner rejects workflow");
  const rejectedDetail = await request(`/api/workflows/${rejectedWorkflowId}`, { cookie: ownerCookie });
  expectStatus(rejectedDetail, 200, "read rejected workflow");
  assert.equal(rejectedDetail.data.workflow.status, "rejected");
  assert.equal(rejectedDetail.data.steps[0].status, "cancelled",
    "rejecting a workflow must cancel its pending step");
  expectStatus(await request(`/api/workflows/${rejectedWorkflowId}/enqueue`, {
    method: "POST", cookie: ownerCookie, body: { mode: "dry_run" }
  }), 409, "rejected workflow cannot be enqueued");

  const concurrentWorkflow = await request("/api/workflows", {
    method: "POST", cookie: ownerCookie,
    body: { projectId, name: "Concurrent Decision E2E", steps: [{ title: "Single decision", description: "Race test" }] }
  });
  expectStatus(concurrentWorkflow, 201, "create concurrent decision workflow");
  const concurrentId = concurrentWorkflow.data.workflow.id;
  const concurrentDecisions = await Promise.all([
    request(`/api/workflows/${concurrentId}/decision`, {
      method: "POST", cookie: ownerCookie, body: { decision: "approved" }
    }),
    request(`/api/workflows/${concurrentId}/decision`, {
      method: "POST", cookie: ownerCookie, body: { decision: "rejected" }
    })
  ]);
  assert.deepEqual(concurrentDecisions.map(item => item.response.status).sort(), [200, 409],
    "concurrent approval/rejection requests must commit exactly one decision");
  const concurrentDetail = await request(`/api/workflows/${concurrentId}`, { cookie: ownerCookie });
  expectStatus(concurrentDetail, 200, "read concurrently decided workflow");
  assert.equal(concurrentDetail.data.workflow.status,
    concurrentDecisions.find(item => item.response.status === 200).data.status,
    "workflow state must match the single committed decision");


  const revoked = await request(`/api/security/members/${viewerId}/revoke-sessions`, {
    method: "POST", cookie: ownerCookie, body: {}
  });
  expectStatus(revoked, 200, "owner revokes viewer sessions");
  expectStatus(await request("/api/auth/me", { cookie: viewerCookie }), 401,
    "revoked viewer session must stop authenticating");

  const viewerRelogin = await request("/api/auth/login", {
    method: "POST", body: { username: VIEWER_USERNAME, password: VIEWER_PASSWORD }
  });
  expectStatus(viewerRelogin, 200, "viewer re-login before logout");
  expectStatus(await request("/api/auth/logout", {
    method: "POST", cookie: viewerRelogin.cookie
  }), 200, "viewer logout");
  expectStatus(await request("/api/auth/me", { cookie: viewerRelogin.cookie }), 401,
    "logged-out session must stop authenticating");
  expectStatus(await request("/api/auth/me", { cookie: ownerCookie }), 200,
    "owner session remains active after viewer revocation and logout");

  const expiryLogin = await request("/api/auth/login", {
    method: "POST",
    body: { username: OWNER_USERNAME, password: OWNER_PASSWORD, organizationId: firstOrganizationId }
  });
  expectStatus(expiryLogin, 200, "owner login before session expiry test");
  const expiredToken = expiryLogin.cookie.replace("__Host-aide_session=", "");
  const expiredTokenHash = createHash("sha256").update(expiredToken).digest("base64url");
  runWrangler(["d1", "execute", "ai-development-ecosystem", "--local", "--command",
    `UPDATE auth_sessions SET expires_at = '2000-01-01T00:00:00Z' WHERE token_hash = '${expiredTokenHash}'`]);
  expectStatus(await request("/api/auth/me", { cookie: expiryLogin.cookie }), 401,
    "expired session must stop authenticating");

  const viewerSuspensionLogin = await request("/api/auth/login", {
    method: "POST", body: { username: VIEWER_USERNAME, password: VIEWER_PASSWORD }
  });
  expectStatus(viewerSuspensionLogin, 200, "viewer login before membership suspension");
  const ownerSecuritySnapshot = await request("/api/security", { cookie: ownerCookie });
  expectStatus(ownerSecuritySnapshot, 200, "owner security snapshot before membership suspension");
  const viewerMembershipSnapshot = ownerSecuritySnapshot.data.members.find(member => member.id === viewerId);
  assert.ok(viewerMembershipSnapshot, "owner must see the viewer membership in the active organization");
  assert.equal(viewerMembershipSnapshot.role, "viewer");
  assert.equal(viewerMembershipSnapshot.status, "active");
  const suspension = await request(`/api/security/members/${viewerId}`, {
    method: "PATCH", cookie: ownerCookie, body: { status: "suspended" }
  });
  expectStatus(suspension, 200, "owner suspends viewer membership");
  expectStatus(await request("/api/auth/me", { cookie: viewerSuspensionLogin.cookie }), 401,
    "suspended membership must revoke its active session");
  expectStatus(await request(`/api/security/members/${viewerId}`, {
    method: "PATCH", cookie: ownerCookie, body: { status: "active" }
  }), 200, "owner restores viewer membership");

  for (let attempt = 1; attempt <= 8; attempt++) {
    expectStatus(await request("/api/auth/login", {
      method: "POST", body: { username: "e2e_throttle", password: "incorrect-password" }
    }), 401, `invalid login attempt ${attempt}`);
  }
  expectStatus(await request("/api/auth/login", {
    method: "POST", body: { username: "e2e_throttle", password: "incorrect-password" }
  }), 429, "login rate limit blocks the ninth attempt");


  const finalStatus = await request("/api/auth/status");
  expectStatus(finalStatus, 200, "final auth status");
  assert.equal(finalStatus.data.initialized, true);
  console.log("✓ Authenticated Worker E2E: bootstrap, password/session lifecycle, expiry, membership suspension, login throttling, CSRF, role boundaries, multi-organization isolation, workflow approval races, rejection cleanup, and dry-run enqueue.");
} finally {
  child.kill("SIGTERM");
  await Promise.race([new Promise(resolve => child.once("exit", resolve)), delay(5000)]);
}
