import assert from "node:assert/strict";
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

  const finalStatus = await request("/api/auth/status");
  expectStatus(finalStatus, 200, "final auth status");
  assert.equal(finalStatus.data.initialized, true);
  console.log("✓ Authenticated Worker E2E: one-time bootstrap, secure sessions, password verification, role enforcement, CSRF checks, session revocation, and logout.");
} finally {
  child.kill("SIGTERM");
  await Promise.race([new Promise(resolve => child.once("exit", resolve)), delay(5000)]);
}
