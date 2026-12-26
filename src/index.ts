import { buildAssistantTaskPlan, formatAssistantTaskPlan } from "./ai/task-planner";
import { buildFreeModelRoute } from "./ai/model-router.mjs";
import { buildUnifiedModelRoutingPlan, inferRequestedModality } from "./ai/unified-model-router.mjs";
import { buildUnifiedModelRegistry } from "./ai/unified-model-registry.mjs";
import { buildAssistantExecutionGraph } from "./ai/task-orchestrator.mjs";
import { buildUnifiedCollaborationPlan } from "./ai/unified-collaboration-engine.mjs";
import { evaluateAssistantExecutionGate, buildAssistantTaskContext } from "./ai/execution-engine.mjs";

export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  CF_VERSION_METADATA?: { id: string; tag?: string | null; timestamp?: string };
  OWNER_BOOTSTRAP_KEY?: string;
  CREDENTIAL_ENCRYPTION_KEY?: string;
}

type UserRow = {
  id: string;
  username: string;
  display_name: string | null;
  status: string;
  organization_id: string;
  role: string;
  password_hash?: string;
};

const SESSION_DAYS = 7;
// Cloudflare Workers WebCrypto rejects PBKDF2 iteration counts above 100,000.
// Keep new hashes and verification within the runtime-supported ceiling.
const PASSWORD_ITERATIONS = 100_000;
const DUMMY_PASSWORD_HASH = "pbkdf2$100000$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
const SESSION_COOKIE = "__Host-aide_session";

const json = (data: unknown, status = 200, extraHeaders: HeadersInit = {}): Response => {
  const headers = new Headers(extraHeaders);
  headers.set("Content-Type", "application/json; charset=utf-8");
  headers.set("Cache-Control", "no-store");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("X-Frame-Options", "DENY");
  return Response.json(data, { status, headers });
};

const cookieHeader = (value: string, maxAge: number): string =>
  `${SESSION_COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;

function base64url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replaceAll("+", "-").replaceAll("/", "_");
}

function fromBase64url(value: string): Uint8Array {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(normalized + "=".repeat((4 - normalized.length % 4) % 4));
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return buffer;
}

async function digest(value: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return base64url(new Uint8Array(bytes));
}

async function passwordHash(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: toArrayBuffer(salt), iterations: PASSWORD_ITERATIONS, hash: "SHA-256" },
    key,
    256
  );
  return `pbkdf2$${PASSWORD_ITERATIONS}$${base64url(salt)}$${base64url(new Uint8Array(bits))}`;
}

async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [algorithm, iterationsText, saltText, expectedText] = stored.split("$");
  const iterations = Number(iterationsText);
  if (algorithm !== "pbkdf2" || !Number.isInteger(iterations) || iterations < 100_000 || iterations > 100_000 || !saltText || !expectedText) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: toArrayBuffer(fromBase64url(saltText)), iterations, hash: "SHA-256" },
    key,
    256
  );
  const actual = base64url(new Uint8Array(bits));
  return constantTimeEqual(actual, expectedText);
}

function parseCookie(request: Request, name: string): string | null {
  const cookie = request.headers.get("Cookie") || "";
  for (const part of cookie.split(";")) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) return value.join("=") || null;
  }
  return null;
}

function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("Origin");
  return !!origin && origin === new URL(request.url).origin;
}

async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  const length = Number(request.headers.get("Content-Length") || "0");
  if (length > 8192) return null;
  if (!(request.headers.get("Content-Type") || "").toLowerCase().includes("application/json")) return null;
  if (!request.body) return null;

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > 8192) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    const body: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (!body || typeof body !== "object" || Array.isArray(body)) return null;
    return body as Record<string, unknown>;
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

async function audit(
  env: Env,
  action: string,
  actorId: string | null,
  outcome: string,
  organizationId: string | null = null,
  actorType = "system"
): Promise<void> {
  await env.DB.prepare(
    "INSERT INTO audit_logs (id, organization_id, actor_type, actor_id, action, outcome) VALUES (?, ?, ?, ?, ?, ?)"
  ).bind(crypto.randomUUID(), organizationId, actorType, actorId, action, outcome).run();
}

async function createSession(env: Env, userId: string, organizationId: string): Promise<{ token: string; expiresAt: string }> {
  const token = base64url(crypto.getRandomValues(new Uint8Array(32)));
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400_000).toISOString();
  await env.DB.prepare(
    "INSERT INTO auth_sessions (id, user_id, organization_id, token_hash, expires_at) VALUES (?, ?, ?, ?, ?)"
  ).bind(crypto.randomUUID(), userId, organizationId, await digest(token), expiresAt).run();
  return { token, expiresAt };
}

async function pruneAuthRecords(env: Env, nowSeconds: number): Promise<void> {
  const staleAttemptBefore = nowSeconds - 86400;
  await env.DB.batch([
    env.DB.prepare("DELETE FROM auth_sessions WHERE expires_at <= ?").bind(new Date(nowSeconds * 1000).toISOString()),
    env.DB.prepare("DELETE FROM auth_login_attempts WHERE updated_at < ?").bind(staleAttemptBefore)
  ]);
}

async function currentUser(request: Request, env: Env): Promise<UserRow | null> {
  const token = parseCookie(request, SESSION_COOKIE);
  if (!token) return null;
  return env.DB.prepare(
    `SELECT u.id, u.username, u.display_name, u.status, m.organization_id, m.role
     FROM auth_sessions s
     JOIN users u ON u.id = s.user_id
     JOIN memberships m ON m.user_id = u.id AND m.organization_id = s.organization_id
     WHERE s.token_hash = ? AND s.expires_at > ? AND u.status = 'active' AND m.status = 'active'
     LIMIT 1`
  ).bind(await digest(token), new Date().toISOString()).first<UserRow>();
}

async function credentialCryptoKey(env: Env): Promise<CryptoKey> {
  if (!env.CREDENTIAL_ENCRYPTION_KEY) throw new Error("Credential encryption is not configured");
  const raw = fromBase64url(env.CREDENTIAL_ENCRYPTION_KEY);
  if (raw.byteLength !== 32) throw new Error("Credential encryption key must be 256 bits");
  return crypto.subtle.importKey("raw", toArrayBuffer(raw), { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

async function encryptProviderSecret(
  env: Env,
  organizationId: string,
  providerId: string,
  secret: string
): Promise<{ ciphertext: string; iv: string }> {
  const key = await credentialCryptoKey(env);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const additionalData = new TextEncoder().encode(`aide-provider:v1:${organizationId}:${providerId}`);
  const ciphertext = await crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv: toArrayBuffer(iv),
      additionalData: toArrayBuffer(additionalData),
      tagLength: 128
    },
    key,
    toArrayBuffer(new TextEncoder().encode(secret))
  );
  return { ciphertext: base64url(new Uint8Array(ciphertext)), iv: base64url(iv) };
}

async function decryptProviderSecret(
  env: Env,
  organizationId: string,
  providerId: string,
  ciphertext: string,
  ivText: string,
  keyVersion: number
): Promise<string> {
  if (keyVersion !== 1) throw new Error("Unsupported credential key version");
  const key = await credentialCryptoKey(env);
  const additionalData = new TextEncoder().encode(`aide-provider:v1:${organizationId}:${providerId}`);
  const plaintext = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: toArrayBuffer(fromBase64url(ivText)),
      additionalData: toArrayBuffer(additionalData),
      tagLength: 128
    },
    key,
    toArrayBuffer(fromBase64url(ciphertext))
  );
  return new TextDecoder().decode(plaintext);
}

function safeProviderEndpoint(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 512) return null;
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    const ipLiteral = host.startsWith("[") || /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host);
    const privateHost =
      host === "localhost" ||
      host.endsWith(".localhost") ||
      host.endsWith(".local") ||
      host.endsWith(".internal") ||
      /^(?:127\.|10\.|192\.168\.|169\.254\.|172\.(?:1[6-9]|2[0-9]|3[01])\.)/.test(host) ||
      host === "0.0.0.0";
    if (url.protocol !== "https:" || (url.port !== "" && url.port !== "443") ||
        url.username || url.password || url.search || url.hash || ipLiteral || privateHost) return null;
    return url.origin + url.pathname.replace(/\/+$/, "");
  } catch {
    return null;
  }
}

async function credentialEncryptionReady(env: Env): Promise<boolean> {
  if (!env.CREDENTIAL_ENCRYPTION_KEY) return false;
  try {
    const probe = "aide-provider-encryption-health-check";
    const encrypted = await encryptProviderSecret(env, "health-check", "health-check", probe);
    const decrypted = await decryptProviderSecret(
      env,
      "health-check",
      "health-check",
      encrypted.ciphertext,
      encrypted.iv,
      1
    );
    return decrypted === probe;
  } catch {
    return false;
  }
}

type AiPolicyRow = {
  id: string;
  organization_id: string;
  allow_ai_execution: number;
  allow_paid_models: number;
  require_approval: number;
  monthly_budget_usd: number;
  daily_budget_usd: number;
  max_concurrent_runs: number;
  max_tokens_per_request: number;
  updated_at: string;
};

async function loadAiPolicy(env: Env, organizationId: string): Promise<Record<string, unknown>> {
  await env.DB.prepare(
    "INSERT OR IGNORE INTO organization_ai_policies (id, organization_id) VALUES (?, ?)"
  ).bind(crypto.randomUUID(), organizationId).run();
  const policy = await env.DB.prepare(
    `SELECT id, organization_id, allow_ai_execution, allow_paid_models, require_approval,
            monthly_budget_usd, daily_budget_usd, max_concurrent_runs,
            max_tokens_per_request, updated_at
     FROM organization_ai_policies WHERE organization_id = ?`
  ).bind(organizationId).first<AiPolicyRow>();
  if (!policy) throw new Error("AI policy is unavailable");
  const usage = await env.DB.prepare(
    `SELECT
       COALESCE(SUM(CASE WHEN created_at >= date('now','start of month') THEN estimated_cost_usd ELSE 0 END), 0) AS monthly_used_usd,
       COALESCE(SUM(CASE WHEN created_at >= datetime('now','start of day') THEN estimated_cost_usd ELSE 0 END), 0) AS daily_used_usd
     FROM usage_ledger WHERE organization_id = ?`
  ).bind(organizationId).first<{ monthly_used_usd: number; daily_used_usd: number }>();
  const monthlyUsed = usage?.monthly_used_usd || 0;
  const dailyUsed = usage?.daily_used_usd || 0;
  return {
    allowAiExecution: !!policy.allow_ai_execution,
    allowPaidModels: !!policy.allow_paid_models,
    requireApproval: !!policy.require_approval,
    monthlyBudgetUsd: policy.monthly_budget_usd,
    dailyBudgetUsd: policy.daily_budget_usd,
    maxConcurrentRuns: policy.max_concurrent_runs,
    maxTokensPerRequest: policy.max_tokens_per_request,
    monthlyUsedUsd: monthlyUsed,
    dailyUsedUsd: dailyUsed,
    monthlyRemainingUsd: Math.max(0, policy.monthly_budget_usd - monthlyUsed),
    dailyRemainingUsd: Math.max(0, policy.daily_budget_usd - dailyUsed),
    updatedAt: policy.updated_at
  };
}

type ProjectRow = {
  id: string;
  organization_id: string;
  name: string;
  description: string | null;
  project_type: string | null;
  status: string;
  default_language: string | null;
  repository_url: string | null;
  repository_provider: string | null;
  default_branch: string;
  visibility: string;
  created_by: string | null;
  updated_by: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
};

const PROJECT_TYPES = new Set(["website", "api", "mobile_app", "desktop_app", "ai_agent", "automation", "other"]);
const PROJECT_STATUSES = new Set(["planning", "active", "paused", "completed", "archived"]);
const PROJECT_LANGUAGES = new Set(["en", "km", "zh"]);

function parseRepositoryUrl(value: unknown): { url: string; provider: string } | null | false {
  if (value === null || value === "") return null;
  if (typeof value !== "string") return false;
  const safe = safeProviderEndpoint(value);
  if (!safe) return false;
  const repositoryUrl = new URL(safe);
  if (repositoryUrl.pathname.split("/").filter(Boolean).length < 2) return false;
  const host = repositoryUrl.hostname.toLowerCase();
  const provider = host === "github.com" ? "github"
    : host === "gitlab.com" ? "gitlab"
    : host === "bitbucket.org" ? "bitbucket"
    : "custom";
  return { url: safe, provider };
}

const PROJECT_SELECT = `SELECT p.*,
  (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id) AS task_count,
  (SELECT COUNT(*) FROM artifacts a WHERE a.project_id = p.id) AS artifact_count,
  (SELECT COUNT(*) FROM workflow_runs w WHERE w.project_id = p.id) AS workflow_run_count
  FROM projects p`;

async function handleProjects(request: Request, env: Env, path: string): Promise<Response> {
  const user = await currentUser(request, env);
  if (!user) return json({ error: "Authentication required" }, 401);

  if (path === "/api/projects" && request.method === "GET") {
    const result = await env.DB.prepare(
      PROJECT_SELECT + " WHERE p.organization_id = ? ORDER BY p.updated_at DESC, p.created_at DESC"
    ).bind(user.organization_id).all();
    return json({ projects: result.results || [] });
  }

  const projectMatch = path.match(/^\/api\/projects\/([0-9a-f-]{36})$/i);
  if (projectMatch && request.method === "GET") {
    const project = await env.DB.prepare(
      PROJECT_SELECT + " WHERE p.organization_id = ? AND p.id = ? LIMIT 1"
    ).bind(user.organization_id, projectMatch[1]).first();
    if (!project) return json({ error: "Project not found" }, 404);
    return json({ project });
  }

  if (request.method === "POST" && path === "/api/projects") {
    if (!sameOrigin(request)) return json({ error: "Invalid request origin" }, 403);
    if (!["owner", "admin", "developer"].includes(user.role)) return json({ error: "Project creation permission required" }, 403);
    const body = await readJson(request);
    if (!body) return json({ error: "Invalid JSON request" }, 400);

    const name = typeof body.name === "string" ? body.name.trim() : "";
    const description = typeof body.description === "string" ? body.description.trim() : "";
    const projectType = typeof body.projectType === "string" ? body.projectType : "website";
    const defaultLanguage = typeof body.defaultLanguage === "string" ? body.defaultLanguage : "en";
    const status = "planning";
    const visibility = "private";
    if (body.visibility !== undefined && body.visibility !== "private") {
      return json({ error: "Public project sharing is not enabled yet." }, 400);
    }
    const defaultBranch = typeof body.defaultBranch === "string" ? body.defaultBranch.trim() : "main";
    const repository = body.repositoryUrl === undefined ? null : parseRepositoryUrl(body.repositoryUrl);

    if (!name || name.length > 100 || /[\x00-\x1F\x7F]/.test(name) ||
        description.length > 2000 || /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(description) ||
        !PROJECT_TYPES.has(projectType) || !PROJECT_LANGUAGES.has(defaultLanguage) ||
        !/^[A-Za-z0-9._/-]{1,120}$/.test(defaultBranch) || defaultBranch.includes("..") ||
        (repository === false)) {
      return json({ error: "One or more project fields are invalid." }, 400);
    }
    const duplicate = await env.DB.prepare(
      "SELECT id FROM projects WHERE organization_id = ? AND lower(name) = lower(?)"
    ).bind(user.organization_id, name).first<{ id: string }>();
    if (duplicate) return json({ error: "A project with this name already exists." }, 409);

    const id = crypto.randomUUID();
    await env.DB.prepare(
      `INSERT INTO projects
       (id, organization_id, name, description, project_type, status, default_language,
        repository_url, repository_provider, default_branch, visibility, created_by, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      id, user.organization_id, name, description || null, projectType, status, defaultLanguage,
      repository?.url || null, repository?.provider || null, defaultBranch, visibility, user.id, user.id
    ).run();
    await audit(env, "project.create", user.id, "success", user.organization_id, "user");
    const project = await env.DB.prepare(
      PROJECT_SELECT + " WHERE p.organization_id = ? AND p.id = ? LIMIT 1"
    ).bind(user.organization_id, id).first();
    return json({ success: true, project }, 201);
  }

  if (projectMatch && request.method === "PATCH") {
    if (!sameOrigin(request)) return json({ error: "Invalid request origin" }, 403);
    if (!["owner", "admin", "developer"].includes(user.role)) return json({ error: "Project update permission required" }, 403);
    const body = await readJson(request);
    if (!body) return json({ error: "Invalid JSON request" }, 400);
    const current = await env.DB.prepare(
      "SELECT * FROM projects WHERE organization_id = ? AND id = ?"
    ).bind(user.organization_id, projectMatch[1]).first<ProjectRow>();
    if (!current) return json({ error: "Project not found" }, 404);

    const name = body.name === undefined ? current.name : typeof body.name === "string" ? body.name.trim() : "";
    const description = body.description === undefined ? current.description : typeof body.description === "string" ? body.description.trim() : null;
    const projectType = body.projectType === undefined ? (current.project_type || "website") : body.projectType;
    const defaultLanguage = body.defaultLanguage === undefined ? (current.default_language || "en") : body.defaultLanguage;
    const status = body.status === undefined ? current.status : body.status;
    const visibility = body.visibility === undefined ? current.visibility : body.visibility;
    const defaultBranch = body.defaultBranch === undefined ? current.default_branch : body.defaultBranch;
    const repository = body.repositoryUrl === undefined
      ? (current.repository_url ? { url: current.repository_url, provider: current.repository_provider || "custom" } : null)
      : parseRepositoryUrl(body.repositoryUrl);

    if (!name || name.length > 100 || /[\x00-\x1F\x7F]/.test(name) ||
        (description !== null && (typeof description !== "string" || description.length > 2000 || /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(description))) ||
        typeof projectType !== "string" || !PROJECT_TYPES.has(projectType) ||
        typeof defaultLanguage !== "string" || !PROJECT_LANGUAGES.has(defaultLanguage) ||
        typeof status !== "string" || !PROJECT_STATUSES.has(status) ||
        typeof visibility !== "string" || visibility !== "private" ||
        typeof defaultBranch !== "string" || !/^[A-Za-z0-9._/-]{1,120}$/.test(defaultBranch) || defaultBranch.includes("..") ||
        repository === false) {
      return json({ error: "One or more project fields are invalid." }, 400);
    }
    if (status === "archived" && !["owner", "admin"].includes(user.role)) {
      return json({ error: "Only Owner or Admin can archive a project." }, 403);
    }
    const duplicate = await env.DB.prepare(
      "SELECT id FROM projects WHERE organization_id = ? AND lower(name) = lower(?) AND id <> ?"
    ).bind(user.organization_id, name, current.id).first<{ id: string }>();
    if (duplicate) return json({ error: "A project with this name already exists." }, 409);

    await env.DB.prepare(
      `UPDATE projects
       SET name = ?, description = ?, project_type = ?, status = ?, default_language = ?,
           repository_url = ?, repository_provider = ?, default_branch = ?, visibility = ?,
           updated_by = ?, archived_at = CASE WHEN ? = 'archived' THEN COALESCE(archived_at, CURRENT_TIMESTAMP) ELSE NULL END,
           updated_at = CURRENT_TIMESTAMP
       WHERE organization_id = ? AND id = ?`
    ).bind(
      name, description || null, projectType, status, defaultLanguage,
      repository?.url || null, repository?.provider || null, defaultBranch, visibility,
      user.id, status, user.organization_id, current.id
    ).run();
    await audit(env, status === "archived" ? "project.archive" : "project.update", user.id, "success", user.organization_id, "user");
    const project = await env.DB.prepare(
      PROJECT_SELECT + " WHERE p.organization_id = ? AND p.id = ? LIMIT 1"
    ).bind(user.organization_id, current.id).first();
    return json({ success: true, project });
  }

  return json({ error: "Not found" }, 404);
}


const AGENT_DEPARTMENTS = new Set(["research", "architecture", "coding", "qa", "security", "deployment", "product", "documentation"]);
const AGENT_STATUSES = new Set(["idle", "active", "paused", "disabled"]);

async function handleAgents(request: Request, env: Env, path: string): Promise<Response> {
  const user = await currentUser(request, env);
  if (!user) return json({ error: "Authentication required" }, 401);

  if (path === "/api/agents" && request.method === "GET") {
    const result = await env.DB.prepare(
      `SELECT a.id, a.name, a.department, a.role_description, a.status, a.created_at,
              (SELECT COUNT(*) FROM tasks t JOIN projects tp ON tp.id = t.project_id WHERE t.assigned_agent_id = a.id AND tp.organization_id = a.organization_id) AS assigned_task_count
       FROM agents a
       WHERE a.organization_id = ?
       ORDER BY a.created_at DESC, a.name COLLATE NOCASE`
    ).bind(user.organization_id).all();
    return json({ agents: result.results || [] });
  }

  const match = path.match(/^\/api\/agents\/([0-9a-f-]{36})$/i);
  if (path === "/api/agents" && request.method === "POST") {
    if (!sameOrigin(request)) return json({ error: "Invalid request origin" }, 403);
    if (!["owner", "admin"].includes(user.role)) return json({ error: "Owner or Admin permission required" }, 403);
    const body = await readJson(request);
    if (!body) return json({ error: "Invalid JSON request" }, 400);
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const department = typeof body.department === "string" ? body.department : "";
    const roleDescription = typeof body.roleDescription === "string" ? body.roleDescription.trim() : "";
    if (!name || name.length > 80 || /[\x00-\x1F\x7F]/.test(name) ||
        !AGENT_DEPARTMENTS.has(department) || roleDescription.length > 1000 ||
        /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(roleDescription)) {
      return json({ error: "Enter a valid agent name, department, and role description." }, 400);
    }
    const duplicate = await env.DB.prepare(
      "SELECT id FROM agents WHERE organization_id = ? AND lower(name) = lower(?)"
    ).bind(user.organization_id, name).first<{ id: string }>();
    if (duplicate) return json({ error: "An agent with this name already exists in your organization." }, 409);
    const id = crypto.randomUUID();
    await env.DB.prepare(
      "INSERT INTO agents (id, organization_id, name, department, role_description, status, configuration) VALUES (?, ?, ?, ?, ?, 'idle', '{}')"
    ).bind(id, user.organization_id, name, department, roleDescription || null).run();
    await audit(env, "agent.create", user.id, "success", user.organization_id, "user");
    const agent = await env.DB.prepare(
      "SELECT id, name, department, role_description, status, created_at FROM agents WHERE id = ? AND organization_id = ?"
    ).bind(id, user.organization_id).first();
    return json({ success: true, agent }, 201);
  }

  if (match && request.method === "PATCH") {
    if (!sameOrigin(request)) return json({ error: "Invalid request origin" }, 403);
    if (!["owner", "admin"].includes(user.role)) return json({ error: "Owner or Admin permission required" }, 403);
    const body = await readJson(request);
    if (!body) return json({ error: "Invalid JSON request" }, 400);
    const current = await env.DB.prepare(
      "SELECT id, name, department, role_description, status FROM agents WHERE id = ? AND organization_id = ?"
    ).bind(match[1], user.organization_id).first<{ id: string; name: string; department: string; role_description: string | null; status: string }>();
    if (!current) return json({ error: "Agent not found" }, 404);
    const name = body.name === undefined ? current.name : typeof body.name === "string" ? body.name.trim() : "";
    const department = body.department === undefined ? current.department : body.department;
    const roleDescription = body.roleDescription === undefined ? (current.role_description || "") : body.roleDescription;
    const status = body.status === undefined ? current.status : body.status;
    if (typeof name !== "string" || !name || name.length > 80 || /[\x00-\x1F\x7F]/.test(name) ||
        typeof department !== "string" || !AGENT_DEPARTMENTS.has(department) ||
        typeof roleDescription !== "string" || roleDescription.length > 1000 || /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(roleDescription) ||
        typeof status !== "string" || !AGENT_STATUSES.has(status)) {
      return json({ error: "One or more agent fields are invalid." }, 400);
    }
    const duplicate = await env.DB.prepare(
      "SELECT id FROM agents WHERE organization_id = ? AND lower(name) = lower(?) AND id <> ?"
    ).bind(user.organization_id, name, current.id).first<{ id: string }>();
    if (duplicate) return json({ error: "An agent with this name already exists in your organization." }, 409);
    await env.DB.prepare(
      "UPDATE agents SET name = ?, department = ?, role_description = ?, status = ? WHERE id = ? AND organization_id = ?"
    ).bind(name, department, roleDescription || null, status, current.id, user.organization_id).run();
    await audit(env, "agent.update", user.id, "success", user.organization_id, "user");
    const agent = await env.DB.prepare(
      "SELECT id, name, department, role_description, status, created_at FROM agents WHERE id = ? AND organization_id = ?"
    ).bind(current.id, user.organization_id).first();
    return json({ success: true, agent });
  }

  return json({ error: "Not found" }, 404);
}


async function handleWorkflows(request: Request, env: Env, path: string): Promise<Response> {
  const user = await currentUser(request, env);
  if (!user) return json({ error: "Authentication required" }, 401);

  if (path === "/api/workflows" && request.method === "GET") {
    const projectId = new URL(request.url).searchParams.get("projectId");
    const base = "SELECT w.id, w.project_id, w.workflow_type AS name, w.status, w.current_step, w.started_at, w.finished_at, p.name AS project_name, " +
      "(SELECT COUNT(*) FROM workflow_steps s WHERE s.workflow_run_id = w.id) AS step_count, " +
      "(SELECT a.status FROM approvals a WHERE a.organization_id = p.organization_id AND a.action_type = 'workflow_run' AND json_extract(a.action_payload, '$.workflowRunId') = w.id ORDER BY a.created_at DESC LIMIT 1) AS approval_status " +
      "FROM workflow_runs w JOIN projects p ON p.id = w.project_id WHERE p.organization_id = ?";
    const result = projectId
      ? await env.DB.prepare(base + " AND p.id = ? ORDER BY w.rowid DESC").bind(user.organization_id, projectId).all()
      : await env.DB.prepare(base + " ORDER BY w.rowid DESC").bind(user.organization_id).all();
    return json({ workflows: result.results || [] });
  }

  if (path === "/api/workflows" && request.method === "POST") {
    if (!sameOrigin(request)) return json({ error: "Invalid request origin" }, 403);
    if (!["owner", "admin", "developer"].includes(user.role)) return json({ error: "Workflow creation permission required" }, 403);
    const body = await readJson(request);
    if (!body) return json({ error: "Invalid JSON request" }, 400);
    const projectId = typeof body.projectId === "string" ? body.projectId : "";
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const steps = Array.isArray(body.steps) ? body.steps : [];
    if (!/^[0-9a-f-]{36}$/i.test(projectId) || !name || name.length > 100 ||
        /[\x00-\x1F\x7F]/.test(name) || steps.length < 1 || steps.length > 12) {
      return json({ error: "Choose a project, enter a workflow name, and add 1–12 valid steps." }, 400);
    }
    const project = await env.DB.prepare(
      "SELECT id FROM projects WHERE id = ? AND organization_id = ? AND status <> 'archived'"
    ).bind(projectId, user.organization_id).first<{ id: string }>();
    if (!project) return json({ error: "Project not found or archived." }, 404);

    const normalized: Array<{ id: string; title: string; description: string; agentId: string | null }> = [];
    for (const item of steps) {
      if (!item || typeof item !== "object" || Array.isArray(item)) return json({ error: "Each workflow step must be an object." }, 400);
      const step = item as Record<string, unknown>;
      const title = typeof step.title === "string" ? step.title.trim() : "";
      const description = typeof step.description === "string" ? step.description.trim() : "";
      const agentId = step.agentId === null || step.agentId === "" || step.agentId === undefined
        ? null : typeof step.agentId === "string" ? step.agentId : "invalid";
      if (!title || title.length > 120 || /[\x00-\x1F\x7F]/.test(title) ||
          description.length > 2000 || /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(description) ||
          (agentId !== null && !/^[0-9a-f-]{36}$/i.test(agentId))) {
        return json({ error: "One or more workflow steps contain invalid fields." }, 400);
      }
      if (agentId) {
        const agent = await env.DB.prepare(
          "SELECT id FROM agents WHERE id = ? AND organization_id = ? AND status <> 'disabled'"
        ).bind(agentId, user.organization_id).first<{ id: string }>();
        if (!agent) return json({ error: "An assigned agent is unavailable in this organization." }, 400);
      }
      normalized.push({ id: crypto.randomUUID(), title, description, agentId });
    }

    const workflowId = crypto.randomUUID();
    const approvalId = crypto.randomUUID();
    const statements: D1PreparedStatement[] = [
      env.DB.prepare(
        "INSERT INTO workflow_runs (id, project_id, workflow_type, status, current_step) VALUES (?, ?, ?, 'pending_approval', ?)"
      ).bind(workflowId, projectId, name, normalized[0].title),
      env.DB.prepare(
        "INSERT INTO approvals (id, organization_id, project_id, action_type, action_payload, status, requested_by) VALUES (?, ?, ?, 'workflow_run', ?, 'pending', ?)"
      ).bind(approvalId, user.organization_id, projectId, JSON.stringify({ workflowRunId: workflowId }), user.id)
    ];
    for (const step of normalized) {
      const taskId = crypto.randomUUID();
      statements.push(
        env.DB.prepare(
          "INSERT INTO tasks (id, project_id, assigned_agent_id, title, description, status, priority, input_json, output_json) VALUES (?, ?, ?, ?, ?, 'pending', 3, '{}', '{}')"
        ).bind(taskId, projectId, step.agentId, step.title, step.description || null),
        env.DB.prepare(
          "INSERT INTO workflow_steps (id, workflow_run_id, task_id, step_name, status) VALUES (?, ?, ?, ?, 'pending')"
        ).bind(step.id, workflowId, taskId, step.title)
      );
    }
    await env.DB.batch(statements);
    await audit(env, "workflow.create", user.id, "success", user.organization_id, "user");
    return json({ success: true, workflow: { id: workflowId, name, project_id: projectId, status: "pending_approval", step_count: normalized.length } }, 201);
  }

  const workflowMatch = path.match(/^\/api\/workflows\/([0-9a-f-]{36})$/i);
  if (workflowMatch && request.method === "GET") {
    const workflow = await env.DB.prepare(
      "SELECT w.id, w.project_id, w.workflow_type AS name, w.status, w.current_step, w.started_at, w.finished_at, p.name AS project_name FROM workflow_runs w JOIN projects p ON p.id = w.project_id WHERE w.id = ? AND p.organization_id = ?"
    ).bind(workflowMatch[1], user.organization_id).first();
    if (!workflow) return json({ error: "Workflow not found" }, 404);
    const steps = await env.DB.prepare(
      "SELECT s.id, s.step_name, s.status, s.attempt, t.id AS task_id, t.title, t.description, t.assigned_agent_id, a.name AS agent_name FROM workflow_steps s JOIN workflow_runs wr ON wr.id = s.workflow_run_id JOIN projects p ON p.id = wr.project_id LEFT JOIN tasks t ON t.id = s.task_id AND t.project_id = p.id LEFT JOIN agents a ON a.id = t.assigned_agent_id AND a.organization_id = p.organization_id WHERE s.workflow_run_id = ? AND p.organization_id = ? ORDER BY s.rowid"
    ).bind(workflowMatch[1], user.organization_id).all();
    return json({ workflow, steps: steps.results || [] });
  }

  const decisionMatch = path.match(/^\/api\/workflows\/([0-9a-f-]{36})\/decision$/i);
  if (decisionMatch && request.method === "POST") {
    if (!sameOrigin(request)) return json({ error: "Invalid request origin" }, 403);
    if (!["owner", "admin"].includes(user.role)) return json({ error: "Only Owner or Admin can approve workflow plans." }, 403);
    const body = await readJson(request);
    const decision = body?.decision;
    if (decision !== "approved" && decision !== "rejected") return json({ error: "Decision must be approved or rejected." }, 400);
    const workflow = await env.DB.prepare(
      "SELECT w.id, w.project_id, w.status FROM workflow_runs w JOIN projects p ON p.id = w.project_id WHERE w.id = ? AND p.organization_id = ?"
    ).bind(decisionMatch[1], user.organization_id).first<{ id: string; project_id: string; status: string }>();
    if (!workflow) return json({ error: "Workflow not found" }, 404);
    if (workflow.status !== "pending_approval") return json({ error: "This workflow is no longer awaiting approval." }, 409);
    const approval = await env.DB.prepare(
      "SELECT id FROM approvals WHERE organization_id = ? AND project_id = ? AND action_type = 'workflow_run' AND json_extract(action_payload, '$.workflowRunId') = ? AND status = 'pending' ORDER BY created_at DESC LIMIT 1"
    ).bind(user.organization_id, workflow.project_id, workflow.id).first<{ id: string }>();
    if (!approval) return json({ error: "Pending approval record not found." }, 409);
    // The workflow state is the concurrency gate. Only one request can move it
    // from pending_approval; the approval record and rejection cleanup follow
    // that successful transition inside the same D1 batch transaction.
    const statements: D1PreparedStatement[] = [
      env.DB.prepare(
        "UPDATE workflow_runs SET status = ?, finished_at = CASE WHEN ? = 'rejected' THEN CURRENT_TIMESTAMP ELSE finished_at END WHERE id = ? AND status = 'pending_approval' AND EXISTS (SELECT 1 FROM projects p WHERE p.id = workflow_runs.project_id AND p.organization_id = ?) AND EXISTS (SELECT 1 FROM approvals a WHERE a.id = ? AND a.organization_id = ? AND a.status = 'pending')"
      ).bind(decision, decision, workflow.id, user.organization_id, approval.id, user.organization_id),
      env.DB.prepare(
        "UPDATE approvals SET status = ?, reviewed_by = ? WHERE id = ? AND organization_id = ? AND status = 'pending' AND EXISTS (SELECT 1 FROM workflow_runs w JOIN projects p ON p.id = w.project_id WHERE w.id = ? AND w.status = ? AND p.organization_id = ?)"
      ).bind(decision, user.id, approval.id, user.organization_id, workflow.id, decision, user.organization_id)
    ];
    if (decision === "rejected") {
      statements.push(env.DB.prepare(
        "UPDATE tasks SET status = 'cancelled', updated_at = CURRENT_TIMESTAMP WHERE status = 'pending' AND id IN (SELECT ws.task_id FROM workflow_steps ws JOIN workflow_runs wr ON wr.id = ws.workflow_run_id JOIN projects p ON p.id = wr.project_id WHERE ws.workflow_run_id = ? AND p.organization_id = ?) AND EXISTS (SELECT 1 FROM approvals a WHERE a.id = ? AND a.organization_id = ? AND a.status = 'rejected' AND a.reviewed_by = ?)"
      ).bind(workflow.id, user.organization_id, approval.id, user.organization_id, user.id));
      statements.push(env.DB.prepare(
        "UPDATE workflow_steps SET status = 'cancelled' WHERE workflow_run_id = ? AND status = 'pending' AND EXISTS (SELECT 1 FROM workflow_runs wr JOIN projects p ON p.id = wr.project_id WHERE wr.id = workflow_steps.workflow_run_id AND p.organization_id = ?) AND EXISTS (SELECT 1 FROM approvals a WHERE a.id = ? AND a.organization_id = ? AND a.status = 'rejected' AND a.reviewed_by = ?)"
      ).bind(workflow.id, user.organization_id, approval.id, user.organization_id, user.id));
    }
    const transition = await env.DB.batch(statements);
    if ((transition[0]?.meta?.changes || 0) !== 1 || (transition[1]?.meta?.changes || 0) !== 1) {
      return json({ error: "This workflow decision was already processed. Refresh and review its current status." }, 409);
    }
    await audit(env, "workflow." + decision, user.id, "success", user.organization_id, "user");
    return json({ success: true, status: decision, executionStarted: false });
  }

  const enqueueMatch = path.match(/^\/api\/workflows\/([0-9a-f-]{36})\/enqueue$/i);
  if (enqueueMatch && request.method === "POST") {
    if (!sameOrigin(request)) return json({ error: "Invalid request origin" }, 403);
    if (user.role !== "owner") return json({ error: "Owner permission required to enqueue workflow execution." }, 403);
    const body = await readJson(request);
    const mode = body?.mode === undefined ? "dry_run" : body.mode;
    if (mode !== "dry_run") return json({ error: "Only dry-run execution is available. Live provider execution is not enabled." }, 400);
    const workflow = await env.DB.prepare(
      "SELECT w.id, w.project_id, w.status FROM workflow_runs w JOIN projects p ON p.id = w.project_id WHERE w.id = ? AND p.organization_id = ?"
    ).bind(enqueueMatch[1], user.organization_id).first<{ id: string; project_id: string; status: string }>();
    if (!workflow) return json({ error: "Workflow not found" }, 404);
    if (workflow.status !== "approved") return json({ error: "Workflow must be approved before it can be queued." }, 409);
    const jobId = crypto.randomUUID();
    try {
      const queued = await env.DB.batch([
        env.DB.prepare("INSERT INTO execution_jobs (id, organization_id, project_id, workflow_run_id, status, execution_mode, created_by) SELECT ?, ?, ?, ?, 'queued', 'dry_run', ? WHERE EXISTS (SELECT 1 FROM workflow_runs w JOIN projects p ON p.id = w.project_id WHERE w.id = ? AND w.status = 'approved' AND p.organization_id = ?)")
          .bind(jobId, user.organization_id, workflow.project_id, workflow.id, user.id, workflow.id, user.organization_id),
        env.DB.prepare("UPDATE workflow_runs SET status = 'queued', started_at = NULL, finished_at = NULL, error_json = NULL WHERE id = ? AND status = 'approved' AND EXISTS (SELECT 1 FROM execution_jobs j JOIN projects p ON p.id = j.project_id WHERE j.id = ? AND j.workflow_run_id = workflow_runs.id AND j.organization_id = p.organization_id AND j.organization_id = ? AND j.status = 'queued')")
          .bind(workflow.id, jobId, user.organization_id),
        env.DB.prepare("UPDATE tasks SET status = 'queued', updated_at = CURRENT_TIMESTAMP WHERE id IN (SELECT ws.task_id FROM workflow_steps ws JOIN workflow_runs wr ON wr.id = ws.workflow_run_id JOIN projects p ON p.id = wr.project_id WHERE ws.workflow_run_id = ? AND p.organization_id = ?) AND status = 'pending' AND EXISTS (SELECT 1 FROM execution_jobs j WHERE j.id = ? AND j.organization_id = ? AND j.workflow_run_id = ? AND j.status = 'queued')")
          .bind(workflow.id, user.organization_id, jobId, user.organization_id, workflow.id),
        env.DB.prepare("UPDATE workflow_steps SET status = 'queued' WHERE workflow_run_id = ? AND status = 'pending' AND EXISTS (SELECT 1 FROM workflow_runs wr JOIN projects p ON p.id = wr.project_id WHERE wr.id = workflow_steps.workflow_run_id AND p.organization_id = ?) AND EXISTS (SELECT 1 FROM execution_jobs j WHERE j.id = ? AND j.organization_id = ? AND j.workflow_run_id = ? AND j.status = 'queued')")
          .bind(workflow.id, user.organization_id, jobId, user.organization_id, workflow.id),
        env.DB.prepare("INSERT INTO execution_events (id, organization_id, execution_job_id, workflow_run_id, event_type, level, message, metadata_json) SELECT ?, ?, ?, ?, 'queued', 'info', 'Execution job queued in dry-run mode.', ? WHERE EXISTS (SELECT 1 FROM execution_jobs j JOIN projects p ON p.id = j.project_id WHERE j.id = ? AND j.organization_id = ? AND j.workflow_run_id = ? AND j.organization_id = p.organization_id AND j.status = 'queued')")
          .bind(crypto.randomUUID(), user.organization_id, jobId, workflow.id, JSON.stringify({ mode: "dry_run" }), jobId, user.organization_id, workflow.id)
      ]);
      if ((queued[0]?.meta?.changes || 0) !== 1) return json({ error: "Workflow state changed before it could be queued." }, 409);
    } catch {
      return json({ error: "This workflow already has an active execution job or could not be queued." }, 409);
    }
    await audit(env, "workflow.enqueue.dry_run", user.id, "success", user.organization_id, "user");
    return json({ success: true, execution: { id: jobId, workflowRunId: workflow.id, status: "queued", mode: "dry_run" } }, 201);
  }

  return json({ error: "Not found" }, 404);
}

function csvCell(value: unknown): string {
  let text = value === null || value === undefined ? "" : String(value);
  if (/^[\u0000-\u0020]*[=+\-@]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

async function handleExecutions(request: Request, env: Env, path: string): Promise<Response> {
  const user = await currentUser(request, env);
  if (!user) return json({ error: "Authentication required" }, 401);
  if (path === "/api/executions/export" && request.method === "GET") {
    if (user.role !== "owner") return json({ error: "Owner permission required to export execution reports." }, 403);
    const params = new URL(request.url).searchParams;
    const requestedDays = Number(params.get("days") || 30);
    const days = [7, 30, 90].includes(requestedDays) ? requestedDays : 30;
    const status = params.get("status") || "all", projectId = params.get("projectId") || "";
    const search = (params.get("q") || "").trim().slice(0, 80);
    const conditions = ["j.organization_id = ?", "j.created_at >= datetime('now', '-' || ? || ' days')"];
    const bindings: Array<string | number> = [user.organization_id, String(days)];
    if (["queued","running","completed","failed","cancelled"].includes(status)) { conditions.push("j.status = ?"); bindings.push(status); }
    if (/^[0-9a-f-]{36}$/i.test(projectId)) { conditions.push("j.project_id = ?"); bindings.push(projectId); }
    if (search) { conditions.push("(p.name LIKE ? OR w.workflow_type LIKE ?)"); bindings.push("%" + search + "%", "%" + search + "%"); }
    const result = await env.DB.prepare(
      "SELECT j.id, p.name AS project_name, w.workflow_type AS workflow_name, j.status, j.execution_mode, j.attempt_count, j.retry_count, j.created_at, j.started_at, j.finished_at, " +
      "(SELECT a.status FROM execution_attempts a WHERE a.execution_job_id=j.id AND a.organization_id=j.organization_id ORDER BY a.attempt_number DESC LIMIT 1) AS latest_attempt_status, " +
      "(SELECT a.duration_ms FROM execution_attempts a WHERE a.execution_job_id=j.id AND a.organization_id=j.organization_id ORDER BY a.attempt_number DESC LIMIT 1) AS latest_attempt_duration_ms " +
      "FROM execution_jobs j JOIN projects p ON p.id=j.project_id AND p.organization_id=j.organization_id JOIN workflow_runs w ON w.id=j.workflow_run_id WHERE " +
      conditions.join(" AND ") + " ORDER BY j.created_at DESC LIMIT 1000"
    ).bind(...bindings).all<Record<string, unknown>>();
    const columns = ["Execution ID","Project","Workflow","Status","Mode","Attempts","Retries","Created at","Started at","Finished at","Latest attempt status","Latest attempt duration ms"];
    const rows = (result.results || []).map(row => [row.id,row.project_name,row.workflow_name,row.status,row.execution_mode,row.attempt_count,row.retry_count,row.created_at,row.started_at,row.finished_at,row.latest_attempt_status,row.latest_attempt_duration_ms]);
    await audit(env, "execution.export.details", user.id, "success", user.organization_id, "user");
    const csv = [columns, ...rows].map(row => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
    return new Response("\uFEFF" + csv, { status: 200, headers: {
      "Content-Type":"text/csv; charset=utf-8","Content-Disposition":"attachment; filename=\"execution-report-" + days + "d.csv\"",
      "Cache-Control":"no-store","X-Content-Type-Options":"nosniff"
    }});
  }

  if (path === "/api/executions/monitoring" && request.method === "GET") {
    const metrics = await env.DB.prepare(
      `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN status = 'queued' THEN 1 ELSE 0 END) AS queued,
         SUM(CASE WHEN status = 'running' THEN 1 ELSE 0 END) AS running,
         SUM(CASE WHEN status = 'failed' AND next_retry_at > CURRENT_TIMESTAMP THEN 1 ELSE 0 END) AS retry_waiting,
         SUM(CASE WHEN status = 'failed' AND next_retry_at IS NOT NULL AND next_retry_at <= CURRENT_TIMESTAMP THEN 1 ELSE 0 END) AS retry_due,
         SUM(CASE WHEN status = 'running' AND lease_expires_at IS NOT NULL AND lease_expires_at <= CURRENT_TIMESTAMP THEN 1 ELSE 0 END) AS expired_leases,
         SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failed,
         COALESCE(MAX(CASE WHEN status = 'queued' THEN MAX(0, CAST((julianday(CURRENT_TIMESTAMP) - julianday(created_at)) * 86400 AS INTEGER)) END), 0) AS oldest_queued_seconds
       FROM execution_jobs WHERE organization_id = ?`
    ).bind(user.organization_id).first<Record<string, number>>();
    return json({
      success: true,
      monitoring: {
        total: metrics?.total || 0,
        queued: metrics?.queued || 0,
        running: metrics?.running || 0,
        retryWaiting: metrics?.retry_waiting || 0,
        retryDue: metrics?.retry_due || 0,
        expiredLeases: metrics?.expired_leases || 0,
        failed: metrics?.failed || 0,
        oldestQueuedSeconds: metrics?.oldest_queued_seconds || 0
      }
    });
  }

  if (path === "/api/executions/analytics" && request.method === "GET") {
    if (user.role !== "owner") return json({ error: "Owner permission required to view execution analytics." }, 403);
    const params = new URL(request.url).searchParams;
    const requestedDays = Number(params.get("days") || 30);
    const days = [7, 30, 90].includes(requestedDays) ? requestedDays : 30;
    const windowModifier = String(days);
    const [summary, retries, projects, trend, comparison, workflows] = await Promise.all([
      env.DB.prepare(
        `SELECT COUNT(*) AS total,
                SUM(CASE WHEN j.status = 'completed' THEN 1 ELSE 0 END) AS completed,
                SUM(CASE WHEN j.status = 'failed' THEN 1 ELSE 0 END) AS failed,
                SUM(CASE WHEN j.status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled,
                SUM(CASE WHEN j.status IN ('queued','running') THEN 1 ELSE 0 END) AS active,
                COALESCE(AVG((SELECT AVG(a.duration_ms) FROM execution_attempts a
                              WHERE a.execution_job_id = j.id AND a.organization_id = j.organization_id
                                AND a.duration_ms IS NOT NULL)), 0) AS avg_duration_ms
         FROM execution_jobs j
         WHERE j.organization_id = ? AND j.created_at >= datetime('now', '-' || ? || ' days')`
      ).bind(user.organization_id, windowModifier).first<Record<string, number>>(),
      env.DB.prepare(
        `SELECT COUNT(*) AS total,
                SUM(CASE WHEN status = 'succeeded' THEN 1 ELSE 0 END) AS succeeded
         FROM execution_attempts
         WHERE organization_id = ? AND attempt_number > 1
           AND started_at >= datetime('now', '-' || ? || ' days')`
      ).bind(user.organization_id, windowModifier).first<Record<string, number>>(),
      env.DB.prepare(
        `SELECT p.id, p.name,
                COUNT(j.id) AS total,
                SUM(CASE WHEN j.status = 'completed' THEN 1 ELSE 0 END) AS completed,
                SUM(CASE WHEN j.status = 'failed' THEN 1 ELSE 0 END) AS failed,
                COALESCE(AVG((SELECT AVG(a.duration_ms) FROM execution_attempts a
                              WHERE a.execution_job_id = j.id AND a.organization_id = j.organization_id
                                AND a.duration_ms IS NOT NULL)), 0) AS avg_duration_ms
         FROM projects p
         LEFT JOIN execution_jobs j ON j.project_id = p.id AND j.organization_id = p.organization_id
           AND j.created_at >= datetime('now', '-' || ? || ' days')
         WHERE p.organization_id = ?
         GROUP BY p.id, p.name
         HAVING COUNT(j.id) > 0
         ORDER BY total DESC, p.name ASC LIMIT 10`
      ).bind(windowModifier, user.organization_id).all(),
      env.DB.prepare(
        `SELECT date(created_at) AS day, COUNT(*) AS total,
                SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed,
                SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failed
         FROM execution_jobs
         WHERE organization_id = ? AND created_at >= datetime('now', '-' || ? || ' days')
         GROUP BY date(created_at) ORDER BY day ASC LIMIT 90`
      ).bind(user.organization_id, windowModifier).all(),
      env.DB.prepare(
        `SELECT COUNT(*) AS total,
                SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed,
                SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failed,
                SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled,
                COALESCE(AVG((SELECT AVG(a.duration_ms) FROM execution_attempts a
                              WHERE a.execution_job_id = j.id AND a.organization_id = j.organization_id
                                AND a.duration_ms IS NOT NULL)), 0) AS avg_duration_ms
         FROM execution_jobs j
         WHERE j.organization_id = ?
           AND j.created_at >= datetime('now', '-' || (? * 2) || ' days')
           AND j.created_at < datetime('now', '-' || ? || ' days')`
      ).bind(user.organization_id, days, windowModifier).first<Record<string, number>>(),
      env.DB.prepare(
        `SELECT w.workflow_type AS name, COUNT(j.id) AS total,
                SUM(CASE WHEN j.status = 'completed' THEN 1 ELSE 0 END) AS completed,
                SUM(CASE WHEN j.status = 'failed' THEN 1 ELSE 0 END) AS failed,
                SUM(CASE WHEN j.status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled,
                COALESCE(AVG((SELECT AVG(a.duration_ms) FROM execution_attempts a
                              WHERE a.execution_job_id = j.id AND a.organization_id = j.organization_id
                                AND a.duration_ms IS NOT NULL)), 0) AS avg_duration_ms
         FROM workflow_runs w
         JOIN execution_jobs j ON j.workflow_run_id = w.id AND j.organization_id = w.organization_id
         WHERE j.organization_id = ? AND j.created_at >= datetime('now', '-' || ? || ' days')
         GROUP BY w.workflow_type
         ORDER BY total DESC, name ASC LIMIT 10`
      ).bind(user.organization_id, windowModifier).all()
    ]);
    const retryTotal = Number(retries?.total || 0);
    const retrySucceeded = Number(retries?.succeeded || 0);
    return json({
      success: true,
      days,
      summary: {
        total: Number(summary?.total || 0),
        completed: Number(summary?.completed || 0),
        failed: Number(summary?.failed || 0),
        cancelled: Number(summary?.cancelled || 0),
        active: Number(summary?.active || 0),
        avgDurationMs: Math.round(Number(summary?.avg_duration_ms || 0)),
        retryTotal,
        retrySucceeded,
        retrySuccessRate: retryTotal ? Math.round((retrySucceeded / retryTotal) * 100) : null
      },
      projects: projects.results || [],
      trend: trend.results || [],
      comparison: {
        days,
        total: Number(comparison?.total || 0),
        completed: Number(comparison?.completed || 0),
        failed: Number(comparison?.failed || 0),
        cancelled: Number(comparison?.cancelled || 0),
        avgDurationMs: Math.round(Number(comparison?.avg_duration_ms || 0))
      },
      workflows: (workflows.results || []).map((row: Record<string, unknown>) => ({
        name: String(row.name || "Workflow"),
        total: Number(row.total || 0),
        completed: Number(row.completed || 0),
        failed: Number(row.failed || 0),
        cancelled: Number(row.cancelled || 0),
        avgDurationMs: Math.round(Number(row.avg_duration_ms || 0))
      })),
      providerRequestsSent: 0,
      usageCharged: false
    });
  }

  if (path === "/api/executions" && request.method === "GET") {
    const params = new URL(request.url).searchParams;
    const requestedDays = Number(params.get("days") || 30);
    const days = [7, 30, 90].includes(requestedDays) ? requestedDays : 30;
    const status = params.get("status") || "all";
    const allowedStatuses = ["queued", "running", "completed", "failed", "cancelled"];
    const projectId = params.get("projectId") || "";
    const search = (params.get("q") || "").trim().slice(0, 80);
    const conditions = ["j.organization_id = ?", "j.created_at >= datetime('now', '-' || ? || ' days')"];
    const bindings: Array<string | number> = [user.organization_id, String(days)];
    if (allowedStatuses.includes(status)) {
      conditions.push("j.status = ?");
      bindings.push(status);
    }
    if (/^[0-9a-f-]{36}$/i.test(projectId)) {
      conditions.push("j.project_id = ?");
      bindings.push(projectId);
    }
    if (search) {
      conditions.push("(p.name LIKE ? OR w.workflow_type LIKE ?)");
      bindings.push(`%${search}%`, `%${search}%`);
    }
    const result = await env.DB.prepare(
      `SELECT j.id, j.project_id, j.workflow_run_id, j.status, j.execution_mode,
              j.attempt_count, j.retry_count, j.max_attempts, j.timeout_seconds,
              j.next_retry_at, j.lease_expires_at, j.created_at, j.started_at, j.finished_at,
              (SELECT a.retryable FROM execution_attempts a WHERE a.execution_job_id = j.id AND a.organization_id = j.organization_id ORDER BY a.attempt_number DESC LIMIT 1) AS last_attempt_retryable,
              p.name AS project_name, w.workflow_type AS workflow_name
       FROM execution_jobs j JOIN projects p ON p.id = j.project_id AND p.organization_id = j.organization_id
       JOIN workflow_runs w ON w.id = j.workflow_run_id AND w.organization_id = j.organization_id
       WHERE ${conditions.join(" AND ")}
       ORDER BY j.created_at DESC LIMIT 100`
    ).bind(...bindings).all();
    return json({ executions: result.results || [], filters: { days, status, projectId, q: search } });
  }

  const detailExportMatch = path.match(/^\/api\/executions\/([0-9a-f-]{36})\/export$/i);
  if (detailExportMatch && request.method === "GET") {
    if (user.role !== "owner") return json({ error: "Owner permission required to export execution details." }, 403);
    const job = await env.DB.prepare(
      `SELECT j.id, j.project_id, j.workflow_run_id, j.status, j.execution_mode,
              j.attempt_count, j.retry_count, j.max_attempts, j.timeout_seconds,
              j.next_retry_at, j.lease_expires_at, j.created_at, j.started_at, j.finished_at,
              p.name AS project_name, w.workflow_type AS workflow_name, w.status AS workflow_status
       FROM execution_jobs j
       JOIN projects p ON p.id = j.project_id AND p.organization_id = j.organization_id
       JOIN workflow_runs w ON w.id = j.workflow_run_id AND w.organization_id = j.organization_id
       WHERE j.id = ? AND j.organization_id = ? LIMIT 1`
    ).bind(detailExportMatch[1], user.organization_id).first<Record<string, unknown>>();
    if (!job) return json({ error: "Execution job not found." }, 404);
    const [attempts, steps, events] = await Promise.all([
      env.DB.prepare(
        `SELECT id, attempt_number, status, started_at, finished_at, duration_ms, retryable, error_json
         FROM execution_attempts WHERE execution_job_id = ? AND organization_id = ?
         ORDER BY attempt_number ASC LIMIT 50`
      ).bind(job.id, user.organization_id).all<Record<string, unknown>>(),
      env.DB.prepare(
        `SELECT ws.id, ws.step_name, ws.status, ws.attempt, ws.result_json, ws.error_json,
                t.title AS task_title, t.status AS task_status, t.output_json AS task_output_json
         FROM workflow_steps ws
         JOIN workflow_runs w ON w.id = ws.workflow_run_id AND w.organization_id = ?
         JOIN projects p ON p.id = w.project_id AND p.organization_id = w.organization_id
         LEFT JOIN tasks t ON t.id = ws.task_id AND t.project_id = p.id
         WHERE ws.workflow_run_id = ?
         ORDER BY ws.rowid ASC LIMIT 100`
      ).bind(user.organization_id, job.workflow_run_id).all<Record<string, unknown>>(),
      env.DB.prepare(
        `SELECT id, event_type, level, message, metadata_json, created_at
         FROM execution_events WHERE execution_job_id = ? AND organization_id = ?
         ORDER BY created_at ASC, rowid ASC LIMIT 200`
      ).bind(job.id, user.organization_id).all<Record<string, unknown>>()
    ]);
    const columns = ["Record type","Execution ID","Project","Workflow","Execution status","Mode","Workflow status","Attempt number","Attempt status","Started at","Finished at","Duration ms","Retryable","Step name","Step status","Step attempts","Task title","Task status","Event type","Event level","Message","Created at","Result JSON","Error JSON","Task output JSON","Event metadata JSON"];
    const base = [ "execution", job.id, job.project_name, job.workflow_name, job.status, job.execution_mode, job.workflow_status ];
    const rows: unknown[][] = [ [...base, "", "", job.started_at, job.finished_at, "", "", "", "", "", "", "", "", "", job.created_at, "", "", "", "", ""] ];
    for (const attempt of attempts.results || []) rows.push([
      "attempt", job.id, job.project_name, job.workflow_name, job.status, job.execution_mode, job.workflow_status,
      attempt.attempt_number, attempt.status, attempt.started_at, attempt.finished_at, attempt.duration_ms,
      attempt.retryable, "", "", "", "", "", "", "", "", attempt.finished_at || attempt.started_at, "", attempt.error_json, "", ""
    ]);
    for (const step of steps.results || []) rows.push([
      "step", job.id, job.project_name, job.workflow_name, job.status, job.execution_mode, job.workflow_status,
      "", "", "", "", "", "", step.step_name, step.status, step.attempt, step.task_title, step.task_status,
      "", "", "", "", step.result_json, step.error_json, step.task_output_json, ""
    ]);
    for (const event of events.results || []) rows.push([
      "event", job.id, job.project_name, job.workflow_name, job.status, job.execution_mode, job.workflow_status,
      "", "", "", "", "", "", "", "", "", "", "", event.event_type, event.level, event.message,
      event.created_at, "", "", "", event.metadata_json
    ]);
    const csv = [columns, ...rows].map(row => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
    return new Response("\uFEFF" + csv, { status: 200, headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": "attachment; filename=\"execution-details-" + String(job.id).slice(0, 8) + ".csv\"",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    }});
  }

  const logsMatch = path.match(/^\/api\/executions\/([0-9a-f-]{36})\/logs$/i);
  if (logsMatch && request.method === "GET") {
    if (user.role !== "owner") return json({ error: "Owner permission required to view execution logs." }, 403);
    const job = await env.DB.prepare(
      "SELECT id FROM execution_jobs WHERE id = ? AND organization_id = ?"
    ).bind(logsMatch[1], user.organization_id).first<{ id: string }>();
    if (!job) return json({ error: "Execution job not found." }, 404);
    const [result, attempts, steps] = await Promise.all([
      env.DB.prepare(
        `SELECT id, event_type, level, message, metadata_json, created_at
         FROM execution_events
         WHERE execution_job_id = ? AND organization_id = ?
         ORDER BY created_at ASC, rowid ASC LIMIT 200`
      ).bind(job.id, user.organization_id).all(),
      env.DB.prepare(
        `SELECT id, attempt_number, status, started_at, finished_at, duration_ms, retryable, error_json
         FROM execution_attempts
         WHERE execution_job_id = ? AND organization_id = ?
         ORDER BY attempt_number DESC LIMIT 50`
      ).bind(job.id, user.organization_id).all(),
      env.DB.prepare(
        `SELECT ws.id, ws.step_name, ws.status, ws.attempt, ws.result_json, ws.error_json,
                t.title AS task_title, t.status AS task_status, t.output_json AS task_output_json
         FROM workflow_steps ws
         JOIN workflow_runs w ON w.id = ws.workflow_run_id AND w.organization_id = ?
         JOIN projects p ON p.id = w.project_id AND p.organization_id = w.organization_id
         LEFT JOIN tasks t ON t.id = ws.task_id AND t.project_id = p.id
         WHERE ws.workflow_run_id = (
           SELECT workflow_run_id FROM execution_jobs WHERE id = ? AND organization_id = ?
         )
         ORDER BY ws.rowid ASC LIMIT 100`
      ).bind(user.organization_id, job.id, user.organization_id).all()
    ]);
    return json({
      success: true, executionId: job.id,
      events: result.results || [],
      attempts: attempts.results || [],
      steps: steps.results || []
    });
  }

  const preflightMatch = path.match(/^\/api\/executions\/([0-9a-f-]{36})\/preflight$/i);
  if (preflightMatch && request.method === "GET") {
    if (user.role !== "owner") return json({ error: "Owner permission required to inspect execution readiness." }, 403);
    const job = await env.DB.prepare(
      `SELECT j.id, j.status, j.workflow_run_id, w.status AS workflow_status, p.id AS project_id
       FROM execution_jobs j
       JOIN workflow_runs w ON w.id = j.workflow_run_id
       JOIN projects p ON p.id = j.project_id
       WHERE j.id = ? AND j.organization_id = ? AND p.organization_id = ?`
    ).bind(preflightMatch[1], user.organization_id, user.organization_id)
      .first<{ id: string; status: string; workflow_run_id: string; workflow_status: string; project_id: string }>();
    if (!job) return json({ error: "Execution job not found." }, 404);

    const approval = await env.DB.prepare(
      `SELECT status FROM approvals
       WHERE organization_id = ? AND project_id = ? AND action_type = 'workflow_run'
         AND json_extract(action_payload, '$.workflowRunId') = ?
       ORDER BY created_at DESC LIMIT 1`
    ).bind(user.organization_id, job.project_id, job.workflow_run_id)
      .first<{ status: string }>();
    const provider = await env.DB.prepare(
      `SELECT COUNT(*) AS connected
       FROM provider_credentials c
       JOIN providers p ON p.id = c.provider_id
       WHERE c.organization_id = ? AND c.status = 'verified' AND p.status = 'available'`
    ).bind(user.organization_id).first<{ connected: number }>();
    const models = await env.DB.prepare(
      `SELECT COUNT(*) AS enabled
       FROM provider_models m
       JOIN providers p ON p.id = m.provider_id
       WHERE m.enabled = 1 AND p.status = 'available'`
    ).first<{ enabled: number }>();
    const active = await env.DB.prepare(
      "SELECT COUNT(*) AS total FROM execution_jobs WHERE organization_id = ? AND status = 'running'"
    ).bind(user.organization_id).first<{ total: number }>();
    const policy = await loadAiPolicy(env, user.organization_id) as {
      allowAiExecution: boolean; allowPaidModels: boolean; requireApproval: boolean;
      dailyBudgetUsd: number; monthlyBudgetUsd: number; dailyRemainingUsd: number;
      monthlyRemainingUsd: number; maxConcurrentRuns: number;
    };
    const checks = [
      { key: "job_state", passed: job.status === "queued", detail: job.status === "queued" ? "Execution job is queued and available for review." : "Execution job is not in the queued state." },
      { key: "workflow_state", passed: job.workflow_status === "queued", detail: job.workflow_status === "queued" ? "Workflow is queued and ready for orchestration review." : "Workflow is not in the queued state." },
      { key: "approval", passed: approval?.status === "approved", detail: approval?.status === "approved" ? "Owner approval recorded." : "A current workflow approval is required." },
      { key: "policy", passed: policy.allowAiExecution, detail: policy.allowAiExecution ? "AI execution policy is enabled." : "AI execution is disabled in organization policy." },
      { key: "provider", passed: (provider?.connected || 0) > 0, detail: (provider?.connected || 0) > 0 ? "At least one verified credential belongs to an available provider." : "No verified credential for an available provider was found." },
      { key: "models", passed: (models?.enabled || 0) > 0, detail: (models?.enabled || 0) > 0 ? "Enabled models from available providers are listed." : "No enabled model from an available provider is listed." },
      { key: "daily_budget", passed: policy.dailyBudgetUsd > 0 && policy.dailyRemainingUsd > 0, detail: policy.dailyRemainingUsd > 0 ? "Daily budget has remaining capacity." : "Daily budget is zero or exhausted." },
      { key: "monthly_budget", passed: policy.monthlyBudgetUsd > 0 && policy.monthlyRemainingUsd > 0, detail: policy.monthlyRemainingUsd > 0 ? "Monthly budget has remaining capacity." : "Monthly budget is zero or exhausted." },
      { key: "concurrency", passed: (active?.total || 0) < policy.maxConcurrentRuns, detail: (active?.total || 0) < policy.maxConcurrentRuns ? "Concurrency policy has capacity." : "Maximum concurrent execution limit has been reached." },
      { key: "free_only_owner_approval", passed: false, detail: "Explicit owner approval for free-only AI inference has not been recorded." },
      { key: "authoritative_quota_telemetry", passed: false, detail: "No authoritative real-time Workers AI usage source is available to enforce the free quota safely." },
      { key: "global_execution_lock", passed: false, detail: "The global AI execution lock remains hard-disabled." },
      { key: "adapter", passed: false, detail: "The runtime provider adapter and isolated task executor are not enabled." }
    ];
    return json({
      success: true, executionId: job.id, jobStatus: job.status,
      readyForLiveExecution: false,
      liveExecutionEnabled: false,
      checks,
      summary: "Preflight is informational only. Live execution remains disabled; no provider was called."
    });
  }

  const dryRunMatch = path.match(/^\/api\/executions\/([0-9a-f-]{36})\/dry-run$/i);
  if (dryRunMatch && request.method === "POST") {
    if (!sameOrigin(request)) return json({ error: "Invalid request origin" }, 403);
    if (user.role !== "owner") return json({ error: "Owner permission required to run a dry-run." }, 403);
    const job = await env.DB.prepare(
      "SELECT id, workflow_run_id, status, execution_mode, attempt_count, result_json FROM execution_jobs WHERE id = ? AND organization_id = ?"
    ).bind(dryRunMatch[1], user.organization_id)
      .first<{ id: string; workflow_run_id: string; status: string; execution_mode: string; attempt_count: number; result_json: string | null }>();
    if (!job || job.execution_mode !== "dry_run") return json({ error: "Execution job not found." }, 404);

    // A repeated request after completion returns the original result without
    // creating another attempt or mutating tasks/workflow state.
    if (job.status === "completed" && job.result_json) {
      try {
        return json({
          success: true,
          idempotentReplay: true,
          execution: { id: job.id, status: "completed", mode: "dry_run", result: JSON.parse(job.result_json) }
        });
      } catch {
        return json({ error: "Stored dry-run result is invalid; no new attempt was started." }, 500);
      }
    }
    if (job.status !== "queued") return json({ error: "Execution job is not available for a dry-run." }, 409);

    const attemptNumber = job.attempt_count + 1;
    const attemptId = crypto.randomUUID();
    const idempotencyKey = `dry_run:${job.id}:${attemptNumber}`;
    const preview = JSON.stringify({
      mode: "dry_run", providerRequestSent: false,
      message: "Orchestration preview completed. No AI provider was called and no usage was charged.",
      completedAt: new Date().toISOString()
    });
    const batch = await env.DB.batch([
      env.DB.prepare("UPDATE execution_jobs SET status = 'running', attempt_count = attempt_count + 1, started_at = CURRENT_TIMESTAMP, lease_expires_at = datetime('now', '+' || timeout_seconds || ' seconds'), next_retry_at = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND organization_id = ? AND status = 'queued' AND attempt_count = ? AND EXISTS (SELECT 1 FROM workflow_runs w JOIN projects p ON p.id = w.project_id WHERE w.id = execution_jobs.workflow_run_id AND p.organization_id = execution_jobs.organization_id) AND (SELECT COUNT(*) FROM execution_jobs WHERE organization_id = ? AND status = 'running') < COALESCE((SELECT max_concurrent_runs FROM organization_ai_policies WHERE organization_id = ?), 1)")
        .bind(job.id, user.organization_id, job.attempt_count, user.organization_id, user.organization_id),
      env.DB.prepare(
        `INSERT INTO execution_attempts
         (id, organization_id, execution_job_id, attempt_number, idempotency_key, status)
         SELECT ?, ?, ?, ?, ?, 'started'
         WHERE EXISTS (SELECT 1 FROM execution_jobs WHERE id = ? AND organization_id = ? AND status = 'running' AND attempt_count = ?)`
      ).bind(attemptId, user.organization_id, job.id, attemptNumber, idempotencyKey, job.id, user.organization_id, attemptNumber),
      env.DB.prepare(
        `INSERT INTO execution_events (id, organization_id, execution_job_id, workflow_run_id, event_type, level, message, metadata_json)
         SELECT ?, ?, ?, ?, 'dry_run.started', 'info', 'Dry-run attempt started; no AI provider will be called.', ?
         WHERE EXISTS (SELECT 1 FROM execution_attempts WHERE id = ? AND organization_id = ? AND status = 'started')`
      ).bind(crypto.randomUUID(), user.organization_id, job.id, job.workflow_run_id, JSON.stringify({ attemptNumber, idempotencyKey }), attemptId, user.organization_id),
      env.DB.prepare("UPDATE tasks SET status = 'review', output_json = ?, updated_at = CURRENT_TIMESTAMP WHERE id IN (SELECT ws.task_id FROM workflow_steps ws JOIN workflow_runs wr ON wr.id = ws.workflow_run_id JOIN projects p ON p.id = wr.project_id WHERE ws.workflow_run_id = ? AND p.organization_id = ?) AND status = 'queued' AND EXISTS (SELECT 1 FROM execution_jobs j JOIN workflow_runs wr ON wr.id = j.workflow_run_id JOIN projects p ON p.id = wr.project_id WHERE j.id = ? AND j.organization_id = ? AND j.workflow_run_id = ? AND j.status = 'running' AND p.organization_id = j.organization_id)")
        .bind(preview, job.workflow_run_id, user.organization_id, job.id, user.organization_id, job.workflow_run_id),
      env.DB.prepare("UPDATE workflow_steps SET status = 'review', result_json = ? WHERE workflow_run_id = ? AND status = 'queued' AND EXISTS (SELECT 1 FROM execution_jobs j JOIN workflow_runs wr ON wr.id = j.workflow_run_id JOIN projects p ON p.id = wr.project_id WHERE j.id = ? AND j.organization_id = ? AND j.workflow_run_id = workflow_steps.workflow_run_id AND j.status = 'running' AND p.organization_id = j.organization_id)")
        .bind(preview, job.workflow_run_id, job.id, user.organization_id),
      env.DB.prepare("UPDATE workflow_runs SET status = 'review', finished_at = CURRENT_TIMESTAMP, error_json = NULL WHERE id = ? AND status = 'queued' AND EXISTS (SELECT 1 FROM execution_jobs j JOIN projects p ON p.id = j.project_id WHERE j.id = ? AND j.organization_id = ? AND j.workflow_run_id = workflow_runs.id AND j.organization_id = p.organization_id AND j.status = 'running')")
        .bind(job.workflow_run_id, job.id, user.organization_id),
      env.DB.prepare("UPDATE execution_jobs SET status = 'completed', result_json = ?, finished_at = CURRENT_TIMESTAMP, lease_expires_at = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND organization_id = ? AND status = 'running' AND EXISTS (SELECT 1 FROM workflow_runs w JOIN projects p ON p.id = w.project_id WHERE w.id = execution_jobs.workflow_run_id AND p.organization_id = execution_jobs.organization_id)")
        .bind(preview, job.id, user.organization_id),
      env.DB.prepare(
        `UPDATE execution_attempts
         SET status = 'succeeded', result_json = ?, finished_at = CURRENT_TIMESTAMP, duration_ms = MAX(0, CAST((julianday(CURRENT_TIMESTAMP) - julianday(started_at)) * 86400000 AS INTEGER)), retryable = 0, updated_at = CURRENT_TIMESTAMP
         WHERE id = ? AND organization_id = ? AND status = 'started'
           AND EXISTS (SELECT 1 FROM execution_jobs j JOIN workflow_runs w ON w.id = j.workflow_run_id JOIN projects p ON p.id = w.project_id WHERE j.id = ? AND j.organization_id = ? AND j.status = 'completed' AND p.organization_id = j.organization_id)`
      ).bind(preview, attemptId, user.organization_id, job.id, user.organization_id),
      env.DB.prepare("INSERT INTO execution_events (id, organization_id, execution_job_id, workflow_run_id, event_type, level, message, metadata_json) SELECT ?, ?, ?, ?, 'dry_run.completed', 'info', 'Dry-run completed; no AI provider was called and no usage was charged.', ? WHERE EXISTS (SELECT 1 FROM execution_attempts WHERE id = ? AND organization_id = ? AND status = 'succeeded')")
        .bind(crypto.randomUUID(), user.organization_id, job.id, job.workflow_run_id, JSON.stringify({ attemptNumber, idempotencyKey, providerRequestSent: false }), attemptId, user.organization_id)
    ]);
    if ((batch[0]?.meta?.changes || 0) !== 1 || (batch[1]?.meta?.changes || 0) !== 1) {
      return json({ error: "This execution job has already been claimed or changed." }, 409);
    }
    await audit(env, "execution.dry_run.complete", user.id, "success", user.organization_id, "user");
    return json({
      success: true,
      idempotentReplay: false,
      execution: { id: job.id, status: "completed", mode: "dry_run", attemptNumber, result: JSON.parse(preview) }
    });
  }

  const retryMatch = path.match(/^\/api\/executions\/([0-9a-f-]{36})\/retry$/i);
  if (retryMatch && request.method === "POST") {
    if (!sameOrigin(request)) return json({ error: "Invalid request origin" }, 403);
    if (user.role !== "owner") return json({ error: "Owner permission required to retry execution jobs." }, 403);
    const job = await env.DB.prepare(
      `SELECT id, workflow_run_id, status, execution_mode, attempt_count, retry_count, max_attempts
       FROM execution_jobs WHERE id = ? AND organization_id = ?`
    ).bind(retryMatch[1], user.organization_id)
      .first<{ id: string; workflow_run_id: string; status: string; execution_mode: string; attempt_count: number; retry_count: number; max_attempts: number }>();
    if (!job || job.execution_mode !== "dry_run") return json({ error: "Dry-run execution job not found." }, 404);
    if (job.status !== "failed") return json({ error: "Only failed execution jobs can be retried." }, 409);
    if (job.attempt_count >= job.max_attempts) return json({ error: "Maximum execution attempts reached." }, 409);
    const latestAttempt = await env.DB.prepare(
      `SELECT status, retryable FROM execution_attempts
       WHERE execution_job_id = ? AND organization_id = ?
       ORDER BY attempt_number DESC LIMIT 1`
    ).bind(job.id, user.organization_id).first<{ status: string; retryable: number }>();
    if (latestAttempt?.status !== "failed" || latestAttempt.retryable !== 1) {
      return json({ error: "The latest failed attempt is not marked safe to retry." }, 409);
    }
    const batch = await env.DB.batch([
      env.DB.prepare(
        `UPDATE execution_jobs
         SET status = 'queued', retry_count = retry_count + 1, next_retry_at = NULL,
             lease_expires_at = NULL, result_json = NULL, error_json = NULL,
             started_at = NULL, finished_at = NULL, updated_at = CURRENT_TIMESTAMP
         WHERE id = ? AND organization_id = ? AND status = 'failed'
           AND attempt_count = ? AND retry_count = ? AND attempt_count < max_attempts`
      ).bind(job.id, user.organization_id, job.attempt_count, job.retry_count),
      env.DB.prepare(
        `UPDATE tasks SET status = 'queued', output_json = '{}', updated_at = CURRENT_TIMESTAMP
         WHERE id IN (SELECT ws.task_id FROM workflow_steps ws JOIN workflow_runs wr ON wr.id = ws.workflow_run_id JOIN projects p ON p.id = wr.project_id WHERE ws.workflow_run_id = ? AND p.organization_id = ?)
           AND status = 'failed'
           AND EXISTS (SELECT 1 FROM execution_jobs j JOIN workflow_runs wr ON wr.id = j.workflow_run_id JOIN projects p ON p.id = wr.project_id WHERE j.id = ? AND j.organization_id = ? AND j.workflow_run_id = ? AND j.status = 'queued' AND p.organization_id = j.organization_id)`
      ).bind(job.workflow_run_id, user.organization_id, job.id, user.organization_id, job.workflow_run_id),
      env.DB.prepare(
        `UPDATE workflow_steps SET status = 'queued', result_json = NULL
         WHERE workflow_run_id = ? AND status = 'failed'
           AND EXISTS (SELECT 1 FROM execution_jobs j JOIN workflow_runs wr ON wr.id = j.workflow_run_id JOIN projects p ON p.id = wr.project_id WHERE j.id = ? AND j.organization_id = ? AND j.workflow_run_id = workflow_steps.workflow_run_id AND j.status = 'queued' AND p.organization_id = j.organization_id)`
      ).bind(job.workflow_run_id, job.id, user.organization_id),
      env.DB.prepare(
        `UPDATE workflow_runs SET status = 'queued', finished_at = NULL, error_json = NULL
         WHERE id = ? AND status = 'failed'
           AND EXISTS (SELECT 1 FROM execution_jobs j JOIN projects p ON p.id = j.project_id WHERE j.id = ? AND j.organization_id = ? AND j.workflow_run_id = workflow_runs.id AND j.status = 'queued' AND p.organization_id = j.organization_id)`
      ).bind(job.workflow_run_id, job.id, user.organization_id),
      env.DB.prepare(
        `INSERT INTO execution_events
         (id, organization_id, execution_job_id, workflow_run_id, event_type, level, message, metadata_json)
         SELECT ?, ?, ?, ?, 'execution.retry.queued', 'warning',
                'Owner queued a safe retry after a retryable failed attempt.', ?
         WHERE EXISTS (SELECT 1 FROM execution_jobs WHERE id = ? AND organization_id = ? AND status = 'queued')
           AND NOT EXISTS (
             SELECT 1 FROM execution_events
             WHERE execution_job_id = ? AND organization_id = ?
               AND event_type = 'execution.retry.queued'
               AND json_extract(metadata_json, '$.retryCount') = ?
           )`
      ).bind(crypto.randomUUID(), user.organization_id, job.id, job.workflow_run_id,
        JSON.stringify({ previousAttempt: job.attempt_count, nextAttempt: job.attempt_count + 1, retryCount: job.retry_count + 1, maxAttempts: job.max_attempts }),
        job.id, user.organization_id, job.id, user.organization_id, job.retry_count + 1)
    ]);
    if ((batch[0]?.meta?.changes || 0) !== 1) return json({ error: "This execution job has already changed." }, 409);
    await audit(env, "execution.retry", user.id, "success", user.organization_id, "user");
    return json({ success: true, status: "queued", retryCount: job.retry_count + 1, attemptNumber: job.attempt_count + 1, maxAttempts: job.max_attempts });
  }

  const cancelMatch = path.match(/^\/api\/executions\/([0-9a-f-]{36})\/cancel$/i);
  if (cancelMatch && request.method === "POST") {
    if (!sameOrigin(request)) return json({ error: "Invalid request origin" }, 403);
    if (user.role !== "owner") return json({ error: "Owner permission required to cancel execution jobs." }, 403);
    const job = await env.DB.prepare("SELECT id, workflow_run_id FROM execution_jobs WHERE id = ? AND organization_id = ? AND status = 'queued'")
      .bind(cancelMatch[1], user.organization_id).first<{ id: string; workflow_run_id: string }>();
    if (!job) return json({ error: "Queued execution job not found." }, 404);
    const cancelEventId = crypto.randomUUID();
    const batch = await env.DB.batch([
      env.DB.prepare("INSERT INTO execution_events (id, organization_id, execution_job_id, workflow_run_id, event_type, level, message) SELECT ?, ?, ?, ?, 'cancelled', 'warning', 'Queued execution was cancelled by the Owner.' WHERE EXISTS (SELECT 1 FROM execution_jobs j JOIN workflow_runs w ON w.id = j.workflow_run_id JOIN projects p ON p.id = w.project_id WHERE j.id = ? AND j.organization_id = ? AND j.workflow_run_id = ? AND j.status = 'queued' AND p.organization_id = j.organization_id)")
        .bind(cancelEventId, user.organization_id, job.id, job.workflow_run_id, job.id, user.organization_id, job.workflow_run_id),
      env.DB.prepare("UPDATE execution_jobs SET status = 'cancelled', finished_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND organization_id = ? AND status = 'queued' AND EXISTS (SELECT 1 FROM execution_events WHERE id = ? AND organization_id = ?) AND EXISTS (SELECT 1 FROM workflow_runs w JOIN projects p ON p.id = w.project_id WHERE w.id = execution_jobs.workflow_run_id AND p.organization_id = execution_jobs.organization_id)")
        .bind(job.id, user.organization_id, cancelEventId, user.organization_id),
      env.DB.prepare("UPDATE tasks SET status = 'cancelled', updated_at = CURRENT_TIMESTAMP WHERE id IN (SELECT ws.task_id FROM workflow_steps ws JOIN workflow_runs w ON w.id = ws.workflow_run_id JOIN projects p ON p.id = w.project_id WHERE ws.workflow_run_id = ? AND p.organization_id = ?) AND status = 'queued' AND EXISTS (SELECT 1 FROM execution_events e JOIN execution_jobs j ON j.id = e.execution_job_id AND j.organization_id = e.organization_id JOIN workflow_runs w ON w.id = j.workflow_run_id JOIN projects p ON p.id = w.project_id WHERE e.id = ? AND e.organization_id = ? AND j.workflow_run_id = ? AND p.organization_id = e.organization_id)")
        .bind(job.workflow_run_id, user.organization_id, cancelEventId, user.organization_id, job.workflow_run_id),
      env.DB.prepare("UPDATE workflow_steps SET status = 'cancelled' WHERE workflow_run_id = ? AND status = 'queued' AND EXISTS (SELECT 1 FROM execution_events e JOIN execution_jobs j ON j.id = e.execution_job_id AND j.organization_id = e.organization_id JOIN workflow_runs w ON w.id = j.workflow_run_id JOIN projects p ON p.id = w.project_id WHERE e.id = ? AND e.organization_id = ? AND j.workflow_run_id = workflow_steps.workflow_run_id AND p.organization_id = e.organization_id)")
        .bind(job.workflow_run_id, cancelEventId, user.organization_id),
      env.DB.prepare("UPDATE workflow_runs SET status = 'cancelled', finished_at = CURRENT_TIMESTAMP WHERE id = ? AND status = 'queued' AND EXISTS (SELECT 1 FROM execution_events e JOIN execution_jobs j ON j.id = e.execution_job_id AND j.organization_id = e.organization_id JOIN projects p ON p.id = j.project_id WHERE e.id = ? AND e.organization_id = ? AND j.workflow_run_id = workflow_runs.id AND p.organization_id = e.organization_id)")
        .bind(job.workflow_run_id, cancelEventId, user.organization_id)
    ]);
    if ((batch[0]?.meta?.changes || 0) !== 1 || (batch[1]?.meta?.changes || 0) !== 1) return json({ error: "This execution job has already changed." }, 409);
    await audit(env, "execution.cancel", user.id, "success", user.organization_id, "user");
    return json({ success: true, status: "cancelled" });
  }
  return json({ error: "Not found" }, 404);
}

async function handleUsagePolicy(request: Request, env: Env): Promise<Response> {
  const user = await currentUser(request, env);
  if (!user) return json({ error: "Authentication required" }, 401);

  if (request.method === "GET") {
    return json({ policy: await loadAiPolicy(env, user.organization_id) });
  }
  if (request.method !== "PATCH") return json({ error: "Method not allowed" }, 405);
  if (!sameOrigin(request)) return json({ error: "Invalid request origin" }, 403);
  if (user.role !== "owner") return json({ error: "Owner permission required to change AI budgets" }, 403);

  const body = await readJson(request);
  if (!body) return json({ error: "Invalid JSON request" }, 400);
  const current = await env.DB.prepare(
    "SELECT * FROM organization_ai_policies WHERE organization_id = ?"
  ).bind(user.organization_id).first<AiPolicyRow>();
  if (!current) return json({ error: "AI policy is unavailable" }, 503);

  const booleanField = (name: string, fallback: number): boolean | null => {
    const value = body[name];
    if (value === undefined) return !!fallback;
    return typeof value === "boolean" ? value : null;
  };
  const allowAiExecution = booleanField("allowAiExecution", current.allow_ai_execution);
  const allowPaidModels = booleanField("allowPaidModels", current.allow_paid_models);
  const requireApproval = booleanField("requireApproval", current.require_approval);
  const monthlyBudgetUsd = body.monthlyBudgetUsd === undefined ? current.monthly_budget_usd : body.monthlyBudgetUsd;
  const dailyBudgetUsd = body.dailyBudgetUsd === undefined ? current.daily_budget_usd : body.dailyBudgetUsd;
  const maxConcurrentRuns = body.maxConcurrentRuns === undefined ? current.max_concurrent_runs : body.maxConcurrentRuns;
  const maxTokensPerRequest = body.maxTokensPerRequest === undefined ? current.max_tokens_per_request : body.maxTokensPerRequest;

  if (allowAiExecution === null || allowPaidModels === null || requireApproval === null ||
      typeof monthlyBudgetUsd !== "number" || !Number.isFinite(monthlyBudgetUsd) || monthlyBudgetUsd < 0 || monthlyBudgetUsd > 10000 ||
      typeof dailyBudgetUsd !== "number" || !Number.isFinite(dailyBudgetUsd) || dailyBudgetUsd < 0 || dailyBudgetUsd > 1000 ||
      typeof maxConcurrentRuns !== "number" || !Number.isInteger(maxConcurrentRuns) || maxConcurrentRuns < 1 || maxConcurrentRuns > 10 ||
      typeof maxTokensPerRequest !== "number" || !Number.isInteger(maxTokensPerRequest) || maxTokensPerRequest < 256 || maxTokensPerRequest > 32768) {
    return json({ error: "One or more AI policy values are invalid." }, 400);
  }
  if (dailyBudgetUsd > monthlyBudgetUsd) return json({ error: "Daily budget cannot exceed monthly budget." }, 400);
  // The global execution switch remains hard-locked until the owner has
  // explicitly approved free-only inference and the runtime quota guard ships.
  // Budget configuration is still editable, but policy flags cannot bypass the gate.
  if (allowAiExecution || allowPaidModels) {
    return json({
      error: "AI execution is globally paused. Free-only execution requires explicit owner approval; paid models are not available."
    }, 423);
  }

  await env.DB.prepare(
    `UPDATE organization_ai_policies
     SET allow_ai_execution = ?, allow_paid_models = ?, require_approval = ?,
         monthly_budget_usd = ?, daily_budget_usd = ?, max_concurrent_runs = ?,
         max_tokens_per_request = ?, updated_by = ?, updated_at = CURRENT_TIMESTAMP
     WHERE organization_id = ?`
  ).bind(
    Number(allowAiExecution), Number(allowPaidModels), Number(requireApproval),
    monthlyBudgetUsd, dailyBudgetUsd, maxConcurrentRuns, maxTokensPerRequest,
    user.id, user.organization_id
  ).run();
  await audit(env, "ai.policy.update", user.id, "success", user.organization_id, "user");
  return json({ success: true, policy: await loadAiPolicy(env, user.organization_id) });
}

async function handleProviders(request: Request, env: Env, path: string): Promise<Response> {
  const user = await currentUser(request, env);
  if (!user) return json({ error: "Authentication required" }, 401);
  if (user.role !== "owner" && user.role !== "admin") return json({ error: "Owner or Admin permission required" }, 403);

  if (path === "/api/providers" && request.method === "GET") {
    const result = await env.DB.prepare(
      `SELECT p.id, p.name, p.adapter_key, p.default_base_url, p.auth_scheme,
              p.requires_api_key, p.supports_model_listing, p.requires_custom_endpoint,
              p.free_first, p.docs_url,
              CASE WHEN EXISTS (
                SELECT 1 FROM provider_credentials c
                WHERE c.organization_id = ? AND c.provider_id = p.id
                  AND c.status IN ('stored','verified')
              ) THEN 1 ELSE 0 END AS connected,
              (SELECT COUNT(*) FROM provider_credentials c
               WHERE c.organization_id = ? AND c.provider_id = p.id
                 AND c.status IN ('stored','verified')) AS credential_count
       FROM providers p ORDER BY p.name`
    ).bind(user.organization_id, user.organization_id).all();
    return json({ providers: result.results || [] });
  }

  if (path === "/api/providers/models" && request.method === "GET") {
    const result = await env.DB.prepare(
      `SELECT m.id, m.provider_id, p.name AS provider_name, m.model_key,
              m.capabilities, m.enabled
       FROM provider_models m JOIN providers p ON p.id = m.provider_id
       ORDER BY p.name, m.model_key`
    ).all();
    return json({ models: result.results || [] });
  }

  if (path === "/api/providers/unified-registry" && request.method === "GET") {
    const url = new URL(request.url);
    const query = (url.searchParams.get("q") || "").trim().slice(0, 80).toLowerCase();
    const modality = (url.searchParams.get("modality") || "").trim().slice(0, 80).toLowerCase();
    const provider = (url.searchParams.get("provider") || "").trim().slice(0, 80).toLowerCase();
    const requestedPage = Number.parseInt(url.searchParams.get("page") || "1", 10);
    const requestedLimit = Number.parseInt(url.searchParams.get("limit") || "50", 10);
    const page = Number.isFinite(requestedPage) ? Math.max(1, Math.min(10000, requestedPage)) : 1;
    const limit = Number.isFinite(requestedLimit) ? Math.max(1, Math.min(100, requestedLimit)) : 50;
    const [publicResult, operationalResult] = await Promise.all([
      env.DB.prepare(
        "SELECT model_id, name, author, modality, providers_json, catalog_only, enabled FROM public_ai_model_catalog"
      ).all<{
        model_id: string; name: string; author: string | null; modality: string;
        providers_json: string; catalog_only: number; enabled: number;
      }>(),
      env.DB.prepare(
        `SELECT p.adapter_key AS providerAdapterKey, m.model_key AS modelKey,
                m.enabled, m.capabilities
         FROM provider_models m JOIN providers p ON p.id = m.provider_id
         ORDER BY p.name, m.model_key`
      ).all<{ providerAdapterKey: string; modelKey: string; enabled: number; capabilities: string }>()
    ]);
    const operationalModels = (operationalResult.results || []).map(model => {
      let capabilities: string[] = [];
      try {
        const parsed: unknown = JSON.parse(model.capabilities);
        if (Array.isArray(parsed)) capabilities = parsed.filter((value): value is string => typeof value === "string");
      } catch { capabilities = []; }
      return {
        providerAdapterKey: model.providerAdapterKey,
        modelKey: model.modelKey,
        enabled: model.enabled === 1,
        capabilities
      };
    });
    const registry = buildUnifiedModelRegistry({
      publicCatalog: publicResult.results || [],
      operationalModels
    });
    const filtered = registry.models.filter(model =>
      (!query || model.id.toLowerCase().includes(query) ||
        model.name.toLowerCase().includes(query) ||
        String(model.author || "").toLowerCase().includes(query)) &&
      (!modality || model.modality.toLowerCase() === modality) &&
      (!provider || model.providers.some(value => value.toLowerCase() === provider))
    );
    return json({
      models: filtered.slice((page - 1) * limit, page * limit),
      pagination: { page, limit, total: filtered.length, pages: Math.ceil(filtered.length / limit) },
      filters: { q: query || null, modality: modality || null, provider: provider || null },
      summary: registry.summary,
      executionEnabled: false,
      providerCallsAllowed: false,
      paidFallbackAllowed: false,
      note: "Unified metadata and operational registry only. Provider execution remains disabled."
    });
  }

  if (path === "/api/providers/catalog" && request.method === "GET") {
    const url = new URL(request.url);
    const query = (url.searchParams.get("q") || "").trim().slice(0, 80).toLowerCase();
    const modality = (url.searchParams.get("modality") || "").trim().slice(0, 80).toLowerCase();
    const provider = (url.searchParams.get("provider") || "").trim().slice(0, 80).toLowerCase();
    const requestedPage = Number.parseInt(url.searchParams.get("page") || "1", 10);
    const requestedLimit = Number.parseInt(url.searchParams.get("limit") || "50", 10);
    const page = Number.isFinite(requestedPage) ? Math.max(1, Math.min(10000, requestedPage)) : 1;
    const limit = Number.isFinite(requestedLimit) ? Math.max(1, Math.min(100, requestedLimit)) : 50;
    const clauses = ["1 = 1"];
    const bindings: (string | number)[] = [];
    if (query) {
      clauses.push("(lower(model_id) LIKE ? OR lower(name) LIKE ? OR lower(author) LIKE ?)");
      const pattern = `%${query}%`;
      bindings.push(pattern, pattern, pattern);
    }
    if (modality) { clauses.push("lower(modality) = ?"); bindings.push(modality); }
    if (provider) {
      clauses.push("EXISTS (SELECT 1 FROM json_each(public_ai_model_catalog.providers_json) WHERE lower(value) = ?)");
      bindings.push(provider);
    }
    const where = clauses.join(" AND ");
    const count = await env.DB.prepare(`SELECT COUNT(*) AS total FROM public_ai_model_catalog WHERE ${where}`).bind(...bindings).first<{ total: number }>();
    const result = await env.DB.prepare(
      `SELECT model_id, name, author, modality, providers_json, catalog_only, enabled, catalog_source
       FROM public_ai_model_catalog WHERE ${where}
       ORDER BY name COLLATE NOCASE, model_id LIMIT ? OFFSET ?`
    ).bind(...bindings, limit, (page - 1) * limit).all();
    return json({
      models: result.results || [],
      pagination: { page, limit, total: count?.total || 0, pages: Math.ceil((count?.total || 0) / limit) },
      filters: { q: query || null, modality: modality || null, provider: provider || null },
      executionEnabled: false,
      note: "Public catalog metadata only. Models remain disabled; no provider was called."
    });
  }

  if (path === "/api/providers/credentials" && request.method === "GET") {
    const result = await env.DB.prepare(
      `SELECT c.id, c.provider_id, p.name AS provider_name, c.label,
              c.secret_hint, c.api_base_url, c.status, c.created_at, c.updated_at
       FROM provider_credentials c JOIN providers p ON p.id = c.provider_id
       WHERE c.organization_id = ?
       ORDER BY p.name, c.label`
    ).bind(user.organization_id).all();
    return json({ credentials: result.results || [] });
  }

  if (path === "/api/providers/credentials" && request.method === "POST") {
    if (!sameOrigin(request)) return json({ error: "Invalid request origin" }, 403);
    if (!env.CREDENTIAL_ENCRYPTION_KEY) return json({ error: "Credential encryption is not configured" }, 503);
    const body = await readJson(request);
    if (!body) return json({ error: "Invalid JSON request" }, 400);

    const providerId = typeof body.providerId === "string" ? body.providerId : "";
    const label = typeof body.label === "string" ? body.label.trim() : "";
    const apiKey = typeof body.apiKey === "string" ? body.apiKey.trim() : "";
    const provider = await env.DB.prepare(
      "SELECT id, name, default_base_url, requires_api_key, requires_custom_endpoint FROM providers WHERE id = ?"
    ).bind(providerId).first<{
      id: string;
      name: string;
      default_base_url: string | null;
      requires_api_key: number;
      requires_custom_endpoint: number;
    }>();
    if (!provider) return json({ error: "Unknown provider" }, 404);
    if (!provider.requires_api_key) return json({ error: "This provider uses a Cloudflare binding, not an API key." }, 400);
    if (!label || label.length > 80 || /[\x00-\x1F\x7F]/.test(label) || apiKey.length < 8 || apiKey.length > 4096) {
      return json({ error: "Enter a valid label and API key." }, 400);
    }

    let apiBaseUrl = provider.default_base_url;
    if (provider.requires_custom_endpoint) {
      apiBaseUrl = safeProviderEndpoint(body.apiBaseUrl);
      if (!apiBaseUrl) return json({ error: "Enter a valid public HTTPS provider endpoint." }, 400);
    } else if (body.apiBaseUrl !== undefined && body.apiBaseUrl !== "") {
      return json({ error: "Custom endpoints are not enabled for this provider." }, 400);
    }

    const existing = await env.DB.prepare(
      "SELECT id FROM provider_credentials WHERE organization_id = ? AND provider_id = ? AND label = ?"
    ).bind(user.organization_id, provider.id, label).first<{ id: string }>();
    if (existing) return json({ error: "A credential with this label already exists for this provider." }, 409);

    try {
      const encrypted = await encryptProviderSecret(env, user.organization_id, provider.id, apiKey);
      const id = crypto.randomUUID();
      await env.DB.prepare(
        `INSERT INTO provider_credentials
         (id, organization_id, provider_id, label, encrypted_secret, secret_iv, secret_hint, api_base_url, key_version, status, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 'stored', ?)`
      ).bind(
        id, user.organization_id, provider.id, label, encrypted.ciphertext, encrypted.iv,
        apiKey.slice(-4), apiBaseUrl, user.id
      ).run();
      await audit(env, "provider.credential.create", user.id, "success", user.organization_id, "user");
      return json({
        success: true,
        credential: {
          id,
          provider_id: provider.id,
          provider_name: provider.name,
          label,
          secret_hint: `••••${apiKey.slice(-4)}`,
          api_base_url: apiBaseUrl,
          status: "stored"
        }
      }, 201);
    } catch {
      return json({ error: "Could not securely save this provider credential." }, 500);
    }
  }

  const deleteMatch = path.match(/^\/api\/providers\/credentials\/([0-9a-f-]{36})$/i);
  if (deleteMatch && request.method === "DELETE") {
    if (!sameOrigin(request)) return json({ error: "Invalid request origin" }, 403);
    const credential = await env.DB.prepare(
      "SELECT id FROM provider_credentials WHERE id = ? AND organization_id = ?"
    ).bind(deleteMatch[1], user.organization_id).first<{ id: string }>();
    if (!credential) return json({ error: "Credential not found" }, 404);
    await env.DB.prepare("DELETE FROM provider_credentials WHERE id = ? AND organization_id = ?")
      .bind(credential.id, user.organization_id).run();
    await audit(env, "provider.credential.delete", user.id, "success", user.organization_id, "user");
    return json({ success: true });
  }

  return json({ error: "Not found" }, 404);
}


async function handleSecurity(request: Request, env: Env, path: string): Promise<Response> {
  const user = await currentUser(request, env);
  if (!user) return json({ error: "Authentication required" }, 401);
  if (!["owner", "admin"].includes(user.role)) return json({ error: "Owner or Admin permission required" }, 403);

  if (path === "/api/security/timeline" && request.method === "GET") {
    const params = new URL(request.url).searchParams;
    const requestedDays = Number(params.get("days") || 30);
    const days = [7, 30, 90].includes(requestedDays) ? requestedDays : 30;
    const source = ["all", "security", "execution"].includes(params.get("source") || "all") ? (params.get("source") || "all") : "all";
    const level = ["all", "info", "warning", "error"].includes(params.get("level") || "all") ? (params.get("level") || "all") : "all";
    const outcome = ["all", "success", "failure"].includes(params.get("outcome") || "all") ? (params.get("outcome") || "all") : "all";
    const eventType = (params.get("action") || "").trim().slice(0, 80);
    const search = (params.get("q") || "").trim().slice(0, 80);
    const conditions = ["organization_id = ?", "created_at >= datetime('now', '-' || ? || ' days')"];
    const bindings: Array<string | number> = [user.organization_id, String(days)];
    if (source !== "all") { conditions.push("source = ?"); bindings.push(source); }
    if (level !== "all") { conditions.push("level = ?"); bindings.push(level); }
    if (outcome !== "all") { conditions.push("outcome = ?"); bindings.push(outcome); }
    if (eventType) { conditions.push("event_type LIKE ?"); bindings.push("%" + eventType + "%"); }
    if (search) {
      conditions.push("(event_type LIKE ? OR message LIKE ? OR COALESCE(actor_type,'') LIKE ? OR COALESCE(actor_id,'') LIKE ? OR COALESCE(resource_id,'') LIKE ? OR COALESCE(project_name,'') LIKE ? OR COALESCE(metadata_json,'') LIKE ?)");
      const term = "%" + search + "%";
      bindings.push(term, term, term, term, term, term, term);
    }
    const sql = "WITH timeline AS (" +
      " SELECT 'audit:' || id AS id, 'security' AS source, actor_type, actor_id, action AS event_type," +
      " CASE outcome WHEN 'success' THEN 'info' WHEN 'failure' THEN 'error' ELSE 'warning' END AS level," +
      " outcome, resource_type, resource_id, action AS message, metadata_json, created_at, NULL AS project_name, organization_id" +
      " FROM audit_logs WHERE organization_id = ?" +
      " UNION ALL" +
      " SELECT 'execution:' || e.id AS id, 'execution' AS source, 'system' AS actor_type, NULL AS actor_id," +
      " e.event_type, e.level, NULL AS outcome, 'execution' AS resource_type, e.execution_job_id AS resource_id," +
      " e.message, e.metadata_json, e.created_at, p.name AS project_name, e.organization_id" +
      " FROM execution_events e LEFT JOIN execution_jobs j ON j.id=e.execution_job_id AND j.organization_id=e.organization_id" +
      " LEFT JOIN projects p ON p.id=j.project_id AND p.organization_id=j.organization_id WHERE e.organization_id = ?" +
      ") SELECT id,source,actor_type,actor_id,event_type,level,outcome,resource_type,resource_id,message,metadata_json,created_at,project_name" +
      " FROM timeline WHERE " + conditions.join(" AND ") + " ORDER BY created_at DESC,id DESC LIMIT 300";
    const result = await env.DB.prepare(sql).bind(user.organization_id, user.organization_id, ...bindings).all();
    return json({ success: true, events: result.results || [], filters: { days, source, level, outcome, action: eventType, q: search } });
  }

  if (path === "/api/security/audit" && request.method === "GET") {
    const params = new URL(request.url).searchParams;
    const requestedDays = Number(params.get("days") || 30), days = [7,30,90].includes(requestedDays) ? requestedDays : 30;
    const action = (params.get("action") || "").trim().slice(0,80), outcome = params.get("outcome") || "all";
    const search = (params.get("q") || "").trim().slice(0,80);
    const conditions = ["organization_id = ?","created_at >= datetime('now', '-' || ? || ' days')"];
    const bindings: Array<string | number> = [user.organization_id,String(days)];
    if(action){conditions.push("action = ?");bindings.push(action);}
    if(["success","failure","denied"].includes(outcome)){conditions.push("outcome = ?");bindings.push(outcome);}
    if(search){conditions.push("(action LIKE ? OR actor_type LIKE ? OR COALESCE(resource_type,'') LIKE ? OR COALESCE(resource_id,'') LIKE ? OR COALESCE(metadata_json,'') LIKE ?)");const term="%"+search+"%";bindings.push(term,term,term,term,term);}
    const result = await env.DB.prepare("SELECT id,actor_type,actor_id,action,resource_type,resource_id,outcome,metadata_json,created_at FROM audit_logs WHERE "+conditions.join(" AND ")+" ORDER BY created_at DESC LIMIT 200").bind(...bindings).all();
    return json({success:true,auditLogs:result.results||[],filters:{days,action,outcome,q:search}});
  }

  if (path === "/api/security" && request.method === "GET") {
    const [members, sessions, logs] = await Promise.all([
      env.DB.prepare(
        "SELECT u.id, u.username, u.display_name, CASE WHEN u.status <> 'active' THEN u.status ELSE m.status END AS status, u.created_at, m.role, " +
        "(SELECT COUNT(*) FROM auth_sessions s WHERE s.user_id = u.id AND s.organization_id = m.organization_id AND s.expires_at > ?) AS active_sessions " +
        "FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.organization_id = ? " +
        "ORDER BY CASE m.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 WHEN 'developer' THEN 2 ELSE 3 END, u.username"
      ).bind(new Date().toISOString(), user.organization_id).all(),
      env.DB.prepare(
        "SELECT s.id, s.created_at, s.expires_at, u.id AS user_id, u.username, u.display_name, m.role " +
        "FROM auth_sessions s JOIN users u ON u.id = s.user_id JOIN memberships m ON m.user_id = u.id " +
        "WHERE m.organization_id = ? AND s.organization_id = m.organization_id AND s.expires_at > ? ORDER BY s.created_at DESC LIMIT 100"
      ).bind(user.organization_id, new Date().toISOString()).all(),
      env.DB.prepare(
        "SELECT id, actor_type, actor_id, action, resource_type, resource_id, outcome, created_at " +
        "FROM audit_logs WHERE organization_id = ? ORDER BY created_at DESC LIMIT 100"
      ).bind(user.organization_id).all()
    ]);
    return json({ members: members.results || [], sessions: sessions.results || [], auditLogs: logs.results || [] });
  }

  if (path === "/api/security/members" && request.method === "POST") {
    if (!sameOrigin(request)) return json({ error: "Invalid request origin" }, 403);
    const body = await readJson(request);
    if (!body) return json({ error: "Invalid JSON request" }, 400);
    const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const displayName = typeof body.displayName === "string" ? body.displayName.trim().slice(0, 80) : "";
    const role = typeof body.role === "string" ? body.role : "developer";
    if (!/^[a-z0-9_]{3,32}$/.test(username) || password.length < 12 || password.length > 128 ||
        !["owner", "admin", "developer", "viewer"].includes(role) ||
        (role === "owner" || role === "admin") && user.role !== "owner") {
      return json({ error: "Invalid member details or insufficient permission for this role. Password must be 12–128 characters." }, 400);
    }
    const userId = crypto.randomUUID();
    const hash = await passwordHash(password);
    try {
      await env.DB.batch([
        env.DB.prepare(
          "INSERT INTO users (id, username, password_hash, display_name) VALUES (?, ?, ?, ?)"
        ).bind(userId, username, hash, displayName || username),
        env.DB.prepare(
          "INSERT INTO memberships (id, organization_id, user_id, role) VALUES (?, ?, ?, ?)"
        ).bind(crypto.randomUUID(), user.organization_id, userId, role)
      ]);
    } catch {
      return json({ error: "Could not create member. The username may already be in use." }, 409);
    }
    await audit(env, "security.member.create", user.id, "success", user.organization_id, "user");
    return json({ success: true, member: { id: userId, username, display_name: displayName || username, role, status: "active", active_sessions: 0 } }, 201);
  }

  const revokeMatch = path.match(/^\/api\/security\/members\/([0-9a-f-]{36})\/revoke-sessions$/i);
  if (revokeMatch && request.method === "POST") {
    if (!sameOrigin(request)) return json({ error: "Invalid request origin" }, 403);
    const target = await env.DB.prepare(
      "SELECT u.id, m.role FROM users u JOIN memberships m ON m.user_id = u.id WHERE u.id = ? AND m.organization_id = ?"
    ).bind(revokeMatch[1], user.organization_id).first<{ id: string; role: string }>();
    if (!target) return json({ error: "Member not found" }, 404);
    if (["owner", "admin"].includes(target.role) && user.role !== "owner") return json({ error: "Only an Owner can revoke Owner or Admin sessions." }, 403);
    if (target.id === user.id) return json({ error: "Use Sign out to end your current session." }, 409);
    const result = await env.DB.prepare("DELETE FROM auth_sessions WHERE user_id = ? AND organization_id = ?").bind(target.id, user.organization_id).run();
    await audit(env, "security.member.sessions_revoke", user.id, "success", user.organization_id, "user");
    return json({ success: true, revoked: result.meta?.changes || 0 });
  }

  const memberMatch = path.match(/^\/api\/security\/members\/([0-9a-f-]{36})$/i);
  if (memberMatch && request.method === "PATCH") {
    if (!sameOrigin(request)) return json({ error: "Invalid request origin" }, 403);
    const body = await readJson(request);
    if (!body) return json({ error: "Invalid JSON request" }, 400);
    const target = await env.DB.prepare(
      "SELECT u.id, m.status, m.role FROM users u JOIN memberships m ON m.user_id = u.id WHERE u.id = ? AND m.organization_id = ?"
    ).bind(memberMatch[1], user.organization_id).first<{ id: string; status: string; role: string }>();
    if (!target) return json({ error: "Member not found" }, 404);
    const nextRole = body.role === undefined ? target.role : body.role;
    const nextStatus = body.status === undefined ? target.status : body.status;
    if (!["owner", "admin", "developer", "viewer"].includes(String(nextRole)) ||
        !["active", "suspended", "disabled"].includes(String(nextStatus))) {
      return json({ error: "Invalid role or account status." }, 400);
    }
    if (target.id === user.id && (nextRole !== target.role || nextStatus !== "active")) {
      return json({ error: "You cannot change your own role or suspend your own account." }, 409);
    }
    if (user.role !== "owner" && (target.role === "owner" || target.role === "admin" || nextRole === "owner" || nextRole === "admin")) {
      return json({ error: "Only an Owner can manage Owner or Admin accounts." }, 403);
    }
    if (nextRole === "owner" || nextRole === "admin") {
      if (user.role !== "owner") return json({ error: "Only an Owner can assign this role." }, 403);
    }
    const protectLastOwner = target.role === "owner" && target.status === "active" &&
      (nextRole !== "owner" || nextStatus !== "active");
    if (protectLastOwner) {
      const owners = await env.DB.prepare(
        "SELECT COUNT(*) AS count FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.organization_id = ? AND m.role = 'owner' AND m.status = 'active' AND u.status = 'active'"
      ).bind(user.organization_id).first<{ count: number }>();
      if ((owners?.count || 0) <= 1) return json({ error: "The organization must retain at least one active Owner." }, 409);
    }
    let update: D1Result[];
    try {
      update = await env.DB.batch([
        env.DB.prepare(
          "UPDATE memberships SET role = ?, status = ? WHERE user_id = ? AND organization_id = ?"
        ).bind(nextRole, nextStatus, target.id, user.organization_id),
        env.DB.prepare(
          "DELETE FROM auth_sessions WHERE user_id = ? AND organization_id = ? AND ? <> 'active' AND EXISTS (SELECT 1 FROM memberships WHERE user_id = ? AND organization_id = ? AND role = ? AND status = ?)"
        ).bind(target.id, user.organization_id, nextStatus, target.id, user.organization_id, nextRole, nextStatus)
      ]);
    } catch (error) {
      // The database trigger is the final atomic guard if another request changes
      // the Owner set after the pre-check. Never turn that race into success.
      const message = error instanceof Error ? error.message : String(error);
      if (protectLastOwner) return json({ error: "The organization must retain at least one active Owner." }, 409);
      if (/organization must retain at least one active owner/i.test(message)) {
        return json({ error: "The organization must retain at least one active Owner." }, 409);
      }
      throw new Error("Could not update member safely.");
    }
    // D1's changes count includes rows modified by AFTER triggers. Suspending a
    // member can update one membership and delete one or more sessions, so only
    // zero means the membership row was not matched.
    if ((update[0]?.meta?.changes || 0) < 1) {
      return json({ error: "Membership changed before this update. Refresh and try again." }, 409);
    }
    await audit(env, "security.member.update", user.id, "success", user.organization_id, "user");
    return json({ success: true, member: { id: target.id, role: nextRole, status: nextStatus } });
  }

  return json({ error: "Not found" }, 404);
}

async function handleAuth(request: Request, env: Env, path: string): Promise<Response> {
  if (path === "/api/auth/status" && request.method === "GET") {
    const count = await env.DB.prepare("SELECT COUNT(*) AS count FROM users").first<{ count: number }>();
    return json({ initialized: (count?.count || 0) > 0, bootstrapConfigured: !!env.OWNER_BOOTSTRAP_KEY, credentialEncryptionConfigured: await credentialEncryptionReady(env) });
  }

  if (path === "/api/auth/me" && request.method === "GET") {
    const user = await currentUser(request, env);
    return user ? json({ authenticated: true, user }) : json({ authenticated: false }, 401);
  }

  if (path === "/api/auth/logout" && request.method === "POST") {
    if (!sameOrigin(request)) return json({ error: "Invalid request origin" }, 403, { "Set-Cookie": cookieHeader("", 0) });
    const token = parseCookie(request, SESSION_COOKIE);
    if (token) await env.DB.prepare("DELETE FROM auth_sessions WHERE token_hash = ?").bind(await digest(token)).run();
    return json({ success: true }, 200, { "Set-Cookie": cookieHeader("", 0) });
  }

  if (path === "/api/auth/bootstrap" && request.method === "POST") {
    if (!sameOrigin(request)) return json({ error: "Invalid request origin" }, 403);
    if (!env.OWNER_BOOTSTRAP_KEY) return json({ error: "Owner bootstrap is not configured. Set OWNER_BOOTSTRAP_KEY in Worker secrets." }, 503);
    const body = await readJson(request);
    if (!body) return json({ error: "Invalid JSON request" }, 400);

    // Limit bootstrap-key guesses per source IP before doing the expensive key comparison.
    const bootstrapIp = request.headers.get("CF-Connecting-IP") || "unknown";
    const bootstrapNow = Math.floor(Date.now() / 1000);
    const bootstrapAttemptKey = await digest(`bootstrap:${bootstrapIp}`);
    await env.DB.prepare(
      `INSERT INTO auth_login_attempts (attempt_key, attempt_count, window_started_at, updated_at)
       VALUES (?, 1, ?, ?)
       ON CONFLICT(attempt_key) DO UPDATE SET
         attempt_count = CASE
           WHEN excluded.window_started_at - auth_login_attempts.window_started_at >= 900 THEN 1
           ELSE auth_login_attempts.attempt_count + 1
         END,
         window_started_at = CASE
           WHEN excluded.window_started_at - auth_login_attempts.window_started_at >= 900 THEN excluded.window_started_at
           ELSE auth_login_attempts.window_started_at
         END,
         updated_at = excluded.updated_at`
    ).bind(bootstrapAttemptKey, bootstrapNow, bootstrapNow).run();
    const bootstrapAttempt = await env.DB.prepare(
      "SELECT attempt_count, window_started_at FROM auth_login_attempts WHERE attempt_key = ?"
    ).bind(bootstrapAttemptKey).first<{ attempt_count: number; window_started_at: number }>();
    if ((bootstrapAttempt?.attempt_count || 0) > 5) {
      const retryAfter = Math.max(1, 900 - (bootstrapNow - (bootstrapAttempt?.window_started_at || bootstrapNow)));
      return json({ error: "Too many setup attempts. Please try again later." }, 429, { "Retry-After": String(retryAfter) });
    }

    const key = typeof body.bootstrapKey === "string" ? body.bootstrapKey : "";
    const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const displayName = typeof body.displayName === "string" ? body.displayName.trim().slice(0, 80) : "";
    const organizationName = typeof body.organizationName === "string" ? body.organizationName.trim().slice(0, 100) : "My Workspace";
    if (key.length !== env.OWNER_BOOTSTRAP_KEY.length || !constantTimeEqual(key, env.OWNER_BOOTSTRAP_KEY)) return json({ error: "Invalid bootstrap key" }, 403);
    if (!/^[a-z0-9_]{3,32}$/.test(username) || password.length < 12 || password.length > 128) {
      return json({ error: "Username must be 3–32 characters. Password must be 12–128 characters." }, 400);
    }
    const count = await env.DB.prepare("SELECT COUNT(*) AS count FROM users").first<{ count: number }>();
    if ((count?.count || 0) > 0) return json({ error: "Owner setup has already been completed." }, 409);

    const userId = crypto.randomUUID();
    const organizationId = crypto.randomUUID();
    const hash = await passwordHash(password);
    await env.DB.batch([
      env.DB.prepare(
        "INSERT INTO users (id, username, password_hash, display_name) SELECT ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM users)"
      ).bind(userId, username, hash, displayName || username),
      env.DB.prepare(
        "INSERT INTO organizations (id, name, owner_user_id) SELECT ?, ?, ? WHERE EXISTS (SELECT 1 FROM users WHERE id = ?)"
      ).bind(organizationId, organizationName, userId, userId),
      env.DB.prepare(
        "INSERT INTO memberships (id, organization_id, user_id, role) SELECT ?, ?, ?, 'owner' WHERE EXISTS (SELECT 1 FROM organizations WHERE id = ? AND owner_user_id = ?)"
      ).bind(crypto.randomUUID(), organizationId, userId, organizationId, userId),
      env.DB.prepare(
        "INSERT INTO organization_ai_policies (id, organization_id) SELECT ?, ? WHERE EXISTS (SELECT 1 FROM memberships WHERE organization_id = ? AND user_id = ? AND role = 'owner')"
      ).bind(crypto.randomUUID(), organizationId, organizationId, userId)
    ]);
    const created = await env.DB.prepare("SELECT id FROM users WHERE id = ?").bind(userId).first<{ id: string }>();
    if (!created) return json({ error: "Owner setup has already been completed." }, 409);
    await env.DB.prepare("DELETE FROM auth_login_attempts WHERE attempt_key = ?").bind(bootstrapAttemptKey).run();
    await audit(env, "owner.bootstrap", userId, "success", organizationId, "user");
    const session = await createSession(env, userId, organizationId);
    return json({ success: true, user: { id: userId, username, display_name: displayName || username, organization_id: organizationId, role: "owner" } }, 201, {
      "Set-Cookie": cookieHeader(session.token, SESSION_DAYS * 86400)
    });
  }

  if (path === "/api/auth/login" && request.method === "POST") {
    if (!sameOrigin(request)) return json({ error: "Invalid request origin" }, 403);
    const body = await readJson(request);
    if (!body) return json({ error: "Invalid JSON request" }, 400);
    const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (!/^[a-z0-9_]{3,32}$/.test(username) || password.length < 1 || password.length > 128) return json({ error: "Invalid username or password" }, 400);

    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    const attemptKey = await digest(`${ip}:${username}`);
    const now = Math.floor(Date.now() / 1000);
    await pruneAuthRecords(env, now);

    // Increment the attempt counter atomically so concurrent requests cannot bypass the limit.
    await env.DB.prepare(
      `INSERT INTO auth_login_attempts (attempt_key, attempt_count, window_started_at, updated_at)
       VALUES (?, 1, ?, ?)
       ON CONFLICT(attempt_key) DO UPDATE SET
         attempt_count = CASE
           WHEN excluded.window_started_at - auth_login_attempts.window_started_at >= 900 THEN 1
           ELSE auth_login_attempts.attempt_count + 1
         END,
         window_started_at = CASE
           WHEN excluded.window_started_at - auth_login_attempts.window_started_at >= 900 THEN excluded.window_started_at
           ELSE auth_login_attempts.window_started_at
         END,
         updated_at = excluded.updated_at`
    ).bind(attemptKey, now, now).run();

    const attempt = await env.DB.prepare(
      "SELECT attempt_count, window_started_at FROM auth_login_attempts WHERE attempt_key = ?"
    ).bind(attemptKey).first<{ attempt_count: number; window_started_at: number }>();
    if ((attempt?.attempt_count || 0) > 8) {
      const retryAfter = Math.max(1, 900 - (now - (attempt?.window_started_at || now)));
      return json({ error: `Too many attempts. Try again in ${Math.ceil(retryAfter / 60)} minute(s).` }, 429, { "Retry-After": String(retryAfter) });
    }

    const memberships = await env.DB.prepare(
      `SELECT u.id, u.username, u.display_name, u.status, u.password_hash,
              m.organization_id, m.role, o.name AS organization_name
       FROM users u
       JOIN memberships m ON m.user_id = u.id
       JOIN organizations o ON o.id = m.organization_id
       WHERE u.username = ? AND u.status = 'active' AND m.status = 'active'
       ORDER BY o.name COLLATE NOCASE, m.organization_id`
    ).bind(username).all<UserRow & { organization_name: string }>();
    const candidates = memberships.results || [];
    const account = candidates[0];
    // Always perform one PBKDF2 verification, including unknown or disabled accounts.
    const passwordMatches = await verifyPassword(password, account?.password_hash || DUMMY_PASSWORD_HASH);
    if (!account || account.status !== "active" || !passwordMatches) {
      await audit(env, "auth.login", null, "failure");
      return json({ error: "Invalid username or password" }, 401);
    }

    const requestedOrganizationId = typeof body.organizationId === "string" ? body.organizationId : "";
    if (candidates.length > 1 && !requestedOrganizationId) {
      return json({
        requiresOrganizationSelection: true,
        organizations: candidates.map(item => ({ id: item.organization_id, name: item.organization_name, role: item.role }))
      }, 200);
    }
    const user = candidates.find(item => item.organization_id === (requestedOrganizationId || account.organization_id));
    if (!user) return json({ error: "You do not have an active membership in that organization." }, 403);

    await env.DB.prepare("DELETE FROM auth_login_attempts WHERE attempt_key = ?").bind(attemptKey).run();
    const session = await createSession(env, user.id, user.organization_id);
    await audit(env, "auth.login", user.id, "success", user.organization_id, "user");
    return json({ success: true, user: { id: user.id, username: user.username, display_name: user.display_name, organization_id: user.organization_id, role: user.role } }, 200, {
      "Set-Cookie": cookieHeader(session.token, SESSION_DAYS * 86400)
    });
  }

  return json({ error: "Not found" }, 404);
}

function constantTimeEqual(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  const length = Math.max(a.length, b.length);
  for (let i = 0; i < length; i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}


async function handleAssistant(request: Request, env: Env, path: string): Promise<Response> {
  const user = await currentUser(request, env);
  if (!user) return json({ error: "Authentication required" }, 401);

  if (path === "/api/assistant/conversations" && request.method === "GET") {
    const result = await env.DB.prepare(
      `SELECT c.id, c.title, c.created_at, c.updated_at,
              (SELECT COUNT(*) FROM assistant_messages m WHERE m.conversation_id = c.id AND m.organization_id = c.organization_id) AS message_count
       FROM assistant_conversations c
       WHERE c.organization_id = ?
       ORDER BY c.updated_at DESC LIMIT 30`
    ).bind(user.organization_id).all();
    return json({ conversations: result.results || [], aiExecutionEnabled: false });
  }

  if (path === "/api/assistant/messages" && request.method === "POST") {
    if (!sameOrigin(request)) return json({ error: "Invalid request origin" }, 403);
    const body = await readJson(request);
    const content = typeof body?.content === "string" ? body.content.trim() : "";
    const conversationId = typeof body?.conversationId === "string" ? body.conversationId : "";
    if (!content || content.length > 12000 || /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(content)) {
      return json({ error: "Enter a message between 1 and 12,000 characters." }, 400);
    }

    const recent = await env.DB.prepare(
      "SELECT COUNT(*) AS count FROM assistant_messages WHERE organization_id = ? AND role = 'user' AND created_at >= datetime('now', '-1 minute')"
    ).bind(user.organization_id).first<{ count: number }>();
    if ((recent?.count || 0) >= 20) return json({ error: "Message limit reached. Please wait a minute and try again." }, 429);

    let currentConversationId = conversationId;
    let createdConversation = false;
    if (currentConversationId) {
      const existing = await env.DB.prepare(
        "SELECT id FROM assistant_conversations WHERE id = ? AND organization_id = ?"
      ).bind(currentConversationId, user.organization_id).first<{ id: string }>();
      if (!existing) return json({ error: "Conversation not found." }, 404);
    } else {
      currentConversationId = crypto.randomUUID();
      await env.DB.prepare(
        "INSERT INTO assistant_conversations (id, organization_id, created_by, title) VALUES (?, ?, ?, ?)"
      ).bind(currentConversationId, user.organization_id, user.id, content.replace(/\s+/g, " ").slice(0, 72)).run();
      createdConversation = true;
    }

    const modelCatalogResult = await env.DB.prepare(
      `SELECT p.adapter_key AS providerAdapterKey, m.model_key AS modelKey,
              m.enabled, m.capabilities
       FROM provider_models m
       JOIN providers p ON p.id = m.provider_id
       ORDER BY p.name, m.model_key`
    ).all<{ providerAdapterKey: string; modelKey: string; enabled: number; capabilities: string }>();
    const modelCatalog = (modelCatalogResult.results || []).map(model => {
      let capabilities: string[] = [];
      try {
        const parsed: unknown = JSON.parse(model.capabilities);
        if (Array.isArray(parsed)) capabilities = parsed.filter((value): value is string => typeof value === "string");
      } catch { capabilities = []; }
      return {
        providerAdapterKey: model.providerAdapterKey,
        modelKey: model.modelKey,
        enabled: model.enabled === 1,
        capabilities
      };
    });
    const route = buildFreeModelRoute(modelCatalog, "chat");
    const userMessageId = crypto.randomUUID();
    const assistantMessageId = crypto.randomUUID();
    const planId = crypto.randomUUID();
    const plan = buildAssistantTaskPlan(content, route);
    const requestedModality = inferRequestedModality(content);
    const publicCatalogCount = await env.DB.prepare(
      "SELECT COUNT(*) AS total FROM public_ai_model_catalog WHERE modality = ?"
    ).bind(requestedModality).first<{ total: number }>();
    const publicCatalogResult = await env.DB.prepare(
      `SELECT model_id, name, author, modality, providers_json, catalog_only, enabled
       FROM public_ai_model_catalog
       WHERE modality = ?
       ORDER BY name COLLATE NOCASE, model_id
       LIMIT 6`
    ).bind(requestedModality).all<{
      model_id: string; name: string; author: string | null; modality: string;
      providers_json: string; catalog_only: number; enabled: number;
    }>();
    const unifiedRouting = buildUnifiedModelRoutingPlan({
      requestText: content,
      steps: plan.steps,
      publicCatalog: publicCatalogResult.results || [],
      totalCatalogCandidates: publicCatalogCount?.total || 0,
      operationalModels: modelCatalog,
      freeRoute: route
    });
    const allPublicCatalogResult = await env.DB.prepare(
      `SELECT model_id, name, author, modality, providers_json, catalog_only, enabled
       FROM public_ai_model_catalog
       ORDER BY name COLLATE NOCASE, model_id
       LIMIT 500`
    ).all<{
      model_id: string; name: string; author: string | null; modality: string;
      providers_json: string; catalog_only: number; enabled: number;
    }>();
    const canonicalRegistry = buildUnifiedModelRegistry({
      publicCatalog: allPublicCatalogResult.results || [],
      operationalModels: modelCatalog
    });
    const orchestration = buildAssistantExecutionGraph(plan, planId);
    const executionGate = evaluateAssistantExecutionGate({
      globalLock: true,
      ownerApprovedFreeOnly: false,
      quotaGuardReady: false,
      adapterReady: false,
      provider: "cloudflare_workers_ai",
      modelKey: null,
      paidFallbackAllowed: false
    });
    const collaboration = buildUnifiedCollaborationPlan({ planId, plan, routing: unifiedRouting, registry: canonicalRegistry, executionGate });
    const persistedPlan = { ...plan, unifiedRouting, collaboration, orchestration: { ...orchestration, executionGate } };
    const reply = formatAssistantTaskPlan(plan);
    const taskRunStatements = [
      env.DB.prepare(
        `INSERT INTO assistant_task_runs
         (id, organization_id, conversation_id, status, execution_gate_json, provider_calls_allowed, paid_fallback_allowed)
         SELECT ?, ?, ?, 'paused', ?, 0, 0
         WHERE EXISTS (SELECT 1 FROM assistant_messages WHERE id = ? AND organization_id = ? AND role = 'user')`
      ).bind(planId, user.organization_id, currentConversationId, JSON.stringify(executionGate), userMessageId, user.organization_id),
      ...orchestration.tasks.map(task => env.DB.prepare(
        `INSERT INTO assistant_task_steps
         (id, task_run_id, organization_id, task_order, specialist, objective, deliverable, depends_on_json, status)
         SELECT ?, ?, ?, ?, ?, ?, ?, ?, 'blocked'
         WHERE EXISTS (SELECT 1 FROM assistant_task_runs WHERE id = ? AND organization_id = ?)`
      ).bind(task.taskId, planId, user.organization_id, task.order, task.specialist,
        task.objective, task.deliverable, JSON.stringify(task.dependsOn), planId, user.organization_id))
    ];
    const writeResults = await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO assistant_messages (id, conversation_id, organization_id, role, content, status)
         SELECT ?, ?, ?, 'user', ?, 'received'
         WHERE (SELECT COUNT(*) FROM assistant_messages WHERE organization_id = ? AND role = 'user' AND created_at >= datetime('now', '-1 minute')) < 20`
      ).bind(userMessageId, currentConversationId, user.organization_id, content, user.organization_id),
      env.DB.prepare(
        `INSERT INTO assistant_messages (id, conversation_id, organization_id, role, content, status)
         SELECT ?, ?, ?, 'assistant', ?, 'blocked'
         WHERE EXISTS (SELECT 1 FROM assistant_messages WHERE id = ? AND organization_id = ? AND role = 'user')`
      ).bind(assistantMessageId, currentConversationId, user.organization_id, reply, userMessageId, user.organization_id),
      env.DB.prepare(
        `INSERT INTO assistant_task_plans (id, organization_id, conversation_id, user_message_id, assistant_message_id, plan_json)
         SELECT ?, ?, ?, ?, ?, ?
         WHERE EXISTS (SELECT 1 FROM assistant_messages WHERE id = ? AND organization_id = ? AND role = 'user')`
      ).bind(planId, user.organization_id, currentConversationId, userMessageId, assistantMessageId, JSON.stringify(persistedPlan), userMessageId, user.organization_id),
      env.DB.prepare(
        `UPDATE assistant_conversations SET updated_at = CURRENT_TIMESTAMP
         WHERE id = ? AND organization_id = ?
           AND EXISTS (SELECT 1 FROM assistant_messages WHERE id = ? AND organization_id = ? AND role = 'user')`
      ).bind(currentConversationId, user.organization_id, userMessageId, user.organization_id),
      ...taskRunStatements
    ]);
    if ((writeResults[0]?.meta?.changes || 0) !== 1) {
      if (createdConversation) {
        await env.DB.prepare(
          `DELETE FROM assistant_conversations WHERE id = ? AND organization_id = ?
           AND NOT EXISTS (SELECT 1 FROM assistant_messages WHERE conversation_id = assistant_conversations.id AND organization_id = assistant_conversations.organization_id)`
        ).bind(currentConversationId, user.organization_id).run();
      }
      return json({ error: "Message limit reached. Please wait a minute and try again." }, 429);
    }
    await audit(env, "assistant.message.received", user.id, "success", user.organization_id, "user");
    return json({
      success: true,
      conversationId: currentConversationId,
      aiExecutionEnabled: false,
      plan: persistedPlan,
      messages: [
        { id: userMessageId, role: "user", content, status: "received" },
        { id: assistantMessageId, role: "assistant", content: reply, status: "blocked", plan: persistedPlan }
      ]
    }, 201);
  }

  const planMatch = path.match(/^\/api\/assistant\/plans\/([0-9a-f-]{36})$/i);
  if (planMatch && request.method === "GET") {
    const run = await env.DB.prepare(
      `SELECT id, conversation_id, status, execution_gate_json,
              provider_calls_allowed, paid_fallback_allowed, created_at, updated_at
       FROM assistant_task_runs
       WHERE id = ? AND organization_id = ?`
    ).bind(planMatch[1], user.organization_id).first<{
      id: string; conversation_id: string; status: string; execution_gate_json: string;
      provider_calls_allowed: number; paid_fallback_allowed: number; created_at: string; updated_at: string;
    }>();
    if (!run) return json({ error: "Assistant task plan not found." }, 404);
    const steps = await env.DB.prepare(
      `SELECT id, task_order, specialist, objective, deliverable, depends_on_json,
              status, result_text, created_at, updated_at
       FROM assistant_task_steps
       WHERE task_run_id = ? AND organization_id = ?
       ORDER BY task_order ASC`
    ).bind(run.id, user.organization_id).all();
    let executionGate: unknown = null;
    try { executionGate = JSON.parse(run.execution_gate_json); } catch { executionGate = null; }
    const tasks = (steps.results || []).map((step: Record<string, unknown>) => {
      let dependsOn: unknown = [];
      try { dependsOn = JSON.parse(String(step.depends_on_json)); } catch { dependsOn = []; }
      const { depends_on_json: _ignored, ...rest } = step;
      return { ...rest, dependsOn };
    });
    return json({
      success: true,
      taskRun: {
        id: run.id, conversationId: run.conversation_id, status: run.status,
        executionGate, providerCallsAllowed: run.provider_calls_allowed === 1,
        paidFallbackAllowed: run.paid_fallback_allowed === 1,
        createdAt: run.created_at, updatedAt: run.updated_at, tasks
      },
      aiExecutionEnabled: false
    });
  }

  const contextMatch = path.match(/^\/api\/assistant\/plans\/([0-9a-f-]{36})\/context\/([1-9][0-9]?)$/i);
  if (contextMatch && request.method === "GET") {
    const run = await env.DB.prepare(
      `SELECT id FROM assistant_task_runs
       WHERE id = ? AND organization_id = ?`
    ).bind(contextMatch[1], user.organization_id).first<{ id: string }>();
    if (!run) return json({ error: "Assistant task plan not found." }, 404);

    const storedSteps = await env.DB.prepare(
      `SELECT id, task_order, specialist, objective, deliverable, depends_on_json,
              status, result_text
       FROM assistant_task_steps
       WHERE task_run_id = ? AND organization_id = ?
       ORDER BY task_order ASC`
    ).bind(run.id, user.organization_id).all<{
      id: string; task_order: number; specialist: string; objective: string;
      deliverable: string; depends_on_json: string; status: string; result_text: string | null;
    }>();
    const tasks = (storedSteps.results || []).map(step => {
      let dependsOn: unknown;
      try { dependsOn = JSON.parse(step.depends_on_json); }
      catch { throw new Error("Stored specialist dependency data is invalid."); }
      if (!Array.isArray(dependsOn) || dependsOn.some(id => typeof id !== "string")) {
        throw new Error("Stored specialist dependency data is invalid.");
      }
      return {
        taskId: step.id,
        order: step.task_order,
        specialist: step.specialist,
        objective: step.objective,
        deliverable: step.deliverable,
        dependsOn,
        status: step.status,
        ...(typeof step.result_text === "string" ? { result: step.result_text } : {})
      };
    });
    const order = Number(contextMatch[2]);
    const task = tasks.find(candidate => candidate.order === order);
    if (!task) return json({ error: "Specialist task not found." }, 404);
    if (task.status !== "ready" && task.status !== "running") {
      return json({ error: "Specialist task is not ready for context handoff.", code: "TASK_NOT_READY" }, 409);
    }
    try {
      const context = buildAssistantTaskContext({ version: 1, planId: run.id, tasks }, task.taskId);
      return json({ success: true, context, providerCallAllowed: false, aiExecutionEnabled: false });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Specialist context is unavailable.";
      return json({ error: message, code: "SPECIALIST_CONTEXT_BLOCKED" }, 409);
    }
  }

  const messagePath = path.split("/");
  if (messagePath.length === 6 && messagePath[1] === "api" && messagePath[2] === "assistant" &&
      messagePath[3] === "conversations" && /^[0-9a-f-]{36}$/i.test(messagePath[4]) &&
      messagePath[5] === "messages" && request.method === "GET") {
    const conversation = await env.DB.prepare(
      "SELECT id FROM assistant_conversations WHERE id = ? AND organization_id = ?"
    ).bind(messagePath[4], user.organization_id).first<{ id: string }>();
    if (!conversation) return json({ error: "Conversation not found." }, 404);
    const result = await env.DB.prepare(
      `SELECT m.id, m.role, m.content, m.status, m.created_at, p.plan_json
       FROM assistant_messages m
       LEFT JOIN assistant_task_plans p
         ON p.assistant_message_id = m.id AND p.organization_id = m.organization_id
       WHERE m.conversation_id = ? AND m.organization_id = ?
       ORDER BY m.created_at, m.rowid LIMIT 200`
    ).bind(conversation.id, user.organization_id).all<{ id: string; role: string; content: string; status: string; created_at: string; plan_json: string | null }>();
    const messages = (result.results || []).map(message => {
      let plan: unknown = null;
      if (message.plan_json) {
        try { plan = JSON.parse(message.plan_json); } catch { plan = null; }
      }
      return {
        id: message.id,
        role: message.role,
        content: message.content,
        status: message.status,
        created_at: message.created_at,
        ...(plan ? { plan } : {})
      };
    });
    return json({ messages, aiExecutionEnabled: false });
  }

  return json({ error: "Not found" }, 404);
}

async function handleApi(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);

  if (url.pathname === "/api/assistant/conversations" || url.pathname.startsWith("/api/assistant/")) {
    return handleAssistant(request, env, url.pathname);
  }

  if (url.pathname.startsWith("/api/auth/")) {
    return handleAuth(request, env, url.pathname);
  }

  if (url.pathname === "/api/providers" || url.pathname.startsWith("/api/providers/")) {
    return handleProviders(request, env, url.pathname);
  }

  if (url.pathname === "/api/projects" || /^\/api\/projects\/[0-9a-f-]{36}$/i.test(url.pathname)) {
    return handleProjects(request, env, url.pathname);
  }

  if (url.pathname === "/api/agents" || url.pathname.startsWith("/api/agents/")) {
    return handleAgents(request, env, url.pathname);
  }

  if (url.pathname === "/api/workflows" || url.pathname.startsWith("/api/workflows/")) {
    return handleWorkflows(request, env, url.pathname);
  }

  if (url.pathname === "/api/security" || url.pathname.startsWith("/api/security/")) {
    return handleSecurity(request, env, url.pathname);
  }

  if (url.pathname === "/api/executions" || url.pathname.startsWith("/api/executions/")) {
    return handleExecutions(request, env, url.pathname);
  }

  if (url.pathname === "/api/usage/policy") {
    return handleUsagePolicy(request, env);
  }

  if (url.pathname === "/api/health" && request.method === "GET") {
    try {
      const result = await env.DB.prepare("SELECT 1 AS ok").first<{ ok: number }>();
      if (result?.ok !== 1) return json({ status: "degraded" }, 503);
      return json({
        status: "ok",
        service: "ai-development-ecosystem-api",
        database: "connected",
        releaseId: "assistant-message-rate-limit-atomicity-20261226-0022",
        workerVersion: env.CF_VERSION_METADATA?.id ? {
          id: env.CF_VERSION_METADATA.id,
          tag: env.CF_VERSION_METADATA.tag || null,
          timestamp: env.CF_VERSION_METADATA.timestamp || null
        } : null
      });
    } catch {
      return json({
        status: "degraded",
        service: "ai-development-ecosystem-api",
        database: "unavailable"
      }, 503);
    }
  }

  return json({ error: "Not found" }, 404);
}

async function recoverExpiredExecutions(env: Env): Promise<void> {
  const expired = await env.DB.prepare(
    `SELECT id, organization_id, workflow_run_id, execution_mode, attempt_count, max_attempts
     FROM execution_jobs
     WHERE status = 'running' AND lease_expires_at IS NOT NULL
       AND lease_expires_at <= CURRENT_TIMESTAMP
     ORDER BY lease_expires_at ASC LIMIT 100`
  ).all<{ id: string; organization_id: string; workflow_run_id: string; execution_mode: string; attempt_count: number; max_attempts: number }>();

  for (const job of expired.results || []) {
    const canRetry = job.execution_mode === "dry_run" && job.attempt_count < job.max_attempts;
    const retryDelaySeconds = Math.min(3600, 30 * (2 ** Math.max(0, job.attempt_count - 1)));
    const retryModifier = `+${retryDelaySeconds} seconds`;
    const failure = JSON.stringify({
      code: "EXECUTION_TIMEOUT",
      message: "Execution lease expired before the job completed.",
      retryable: canRetry,
      retryDelaySeconds: canRetry ? retryDelaySeconds : null
    });
    await env.DB.batch([
      env.DB.prepare(
        `UPDATE execution_jobs
         SET status = 'failed', error_json = ?,
             next_retry_at = CASE WHEN ? = 1 THEN datetime('now', ?) ELSE NULL END,
             finished_at = CURRENT_TIMESTAMP, lease_expires_at = NULL, updated_at = CURRENT_TIMESTAMP
         WHERE id = ? AND organization_id = ? AND status = 'running'
           AND lease_expires_at IS NOT NULL AND lease_expires_at <= CURRENT_TIMESTAMP`
      ).bind(failure, Number(canRetry), retryModifier, job.id, job.organization_id),
      env.DB.prepare(
        `UPDATE execution_attempts
         SET status = 'failed', error_json = ?, finished_at = CURRENT_TIMESTAMP,
             duration_ms = MAX(0, CAST((julianday(CURRENT_TIMESTAMP) - julianday(started_at)) * 86400000 AS INTEGER)),
             retryable = ?, updated_at = CURRENT_TIMESTAMP
         WHERE execution_job_id = ? AND organization_id = ? AND attempt_number = ? AND status = 'started'
           AND EXISTS (SELECT 1 FROM execution_jobs WHERE id = ? AND organization_id = ? AND status = 'failed')`
      ).bind(failure, Number(canRetry), job.id, job.organization_id, job.attempt_count, job.id, job.organization_id),
      env.DB.prepare(
        `UPDATE tasks SET status = 'failed', updated_at = CURRENT_TIMESTAMP
         WHERE id IN (SELECT t.id FROM workflow_steps ws JOIN workflow_runs wr ON wr.id = ws.workflow_run_id JOIN projects p ON p.id = wr.project_id JOIN tasks t ON t.id = ws.task_id AND t.project_id = p.id WHERE wr.id = ? AND p.organization_id = ?)
           AND status IN ('queued','running')
           AND EXISTS (SELECT 1 FROM execution_jobs WHERE id = ? AND organization_id = ? AND status = 'failed')`
      ).bind(job.workflow_run_id, job.organization_id, job.id, job.organization_id),
      env.DB.prepare(
        `UPDATE workflow_steps SET status = 'failed'
         WHERE workflow_run_id = ? AND status IN ('queued','running')
           AND EXISTS (SELECT 1 FROM workflow_runs wr JOIN projects p ON p.id = wr.project_id WHERE wr.id = workflow_steps.workflow_run_id AND p.organization_id = ?)
           AND EXISTS (SELECT 1 FROM execution_jobs WHERE id = ? AND organization_id = ? AND status = 'failed')`
      ).bind(job.workflow_run_id, job.organization_id, job.id, job.organization_id),
      env.DB.prepare(
        `UPDATE workflow_runs SET status = 'failed', finished_at = CURRENT_TIMESTAMP,
             error_json = ?
         WHERE id = ? AND status IN ('queued','running')
           AND EXISTS (SELECT 1 FROM projects p WHERE p.id = workflow_runs.project_id AND p.organization_id = ?)
           AND EXISTS (SELECT 1 FROM execution_jobs WHERE id = ? AND organization_id = ? AND status = 'failed')`
      ).bind(failure, job.workflow_run_id, job.organization_id, job.id, job.organization_id),
      env.DB.prepare(
        `INSERT INTO execution_events
         (id, organization_id, execution_job_id, workflow_run_id, event_type, level, message, metadata_json)
         SELECT ?, ?, ?, ?, 'execution.timeout', 'error',
                'Execution lease expired; the job was marked failed.', ?
         WHERE EXISTS (SELECT 1 FROM execution_jobs WHERE id = ? AND organization_id = ? AND status = 'failed')
           AND NOT EXISTS (
             SELECT 1 FROM execution_events
             WHERE execution_job_id = ? AND organization_id = ? AND event_type = 'execution.timeout'
               AND json_extract(metadata_json, '$.attemptNumber') = ?
           )`
      ).bind(crypto.randomUUID(), job.organization_id, job.id, job.workflow_run_id,
        JSON.stringify({ ...JSON.parse(failure), attemptNumber: job.attempt_count }),
        job.id, job.organization_id, job.id, job.organization_id, job.attempt_count)
    ]);
  }
}

async function executeScheduledDryRunRetries(env: Env): Promise<void> {
  const due = await env.DB.prepare(
    `SELECT j.id, j.organization_id, j.workflow_run_id, j.attempt_count,
            j.retry_count, j.max_attempts
     FROM execution_jobs j
     WHERE j.status = 'queued' AND j.execution_mode = 'dry_run'
       AND j.retry_count > 0 AND j.attempt_count < j.max_attempts
       AND EXISTS (
         SELECT 1 FROM execution_events e
         WHERE e.execution_job_id = j.id AND e.organization_id = j.organization_id
           AND e.event_type = 'execution.retry.scheduled'
           AND json_extract(e.metadata_json, '$.retryCount') = j.retry_count
       )
     ORDER BY j.updated_at ASC LIMIT 25`
  ).all<{ id: string; organization_id: string; workflow_run_id: string; attempt_count: number; retry_count: number; max_attempts: number }>();

  for (const job of due.results || []) {
    const attemptNumber = job.attempt_count + 1;
    const attemptId = crypto.randomUUID();
    const idempotencyKey = `dry_run:${job.id}:${attemptNumber}`;
    const preview = JSON.stringify({
      mode: "dry_run",
      providerRequestSent: false,
      message: "Scheduled retry preview completed. No AI provider was called and no usage was charged.",
      completedAt: new Date().toISOString()
    });
    const batch = await env.DB.batch([
      env.DB.prepare(
        `UPDATE execution_jobs
         SET status = 'running', attempt_count = attempt_count + 1,
             started_at = CURRENT_TIMESTAMP,
             lease_expires_at = datetime('now', '+' || timeout_seconds || ' seconds'),
             next_retry_at = NULL, updated_at = CURRENT_TIMESTAMP
         WHERE id = ? AND organization_id = ? AND status = 'queued'
           AND execution_mode = 'dry_run' AND retry_count = ? AND attempt_count = ?
           AND attempt_count < max_attempts
           AND EXISTS (
             SELECT 1 FROM execution_events e
             WHERE e.execution_job_id = execution_jobs.id
               AND e.organization_id = execution_jobs.organization_id
               AND e.event_type = 'execution.retry.scheduled'
               AND json_extract(e.metadata_json, '$.retryCount') = execution_jobs.retry_count
           )
           AND (SELECT COUNT(*) FROM execution_jobs
                WHERE organization_id = ? AND status = 'running')
             < COALESCE((SELECT max_concurrent_runs FROM organization_ai_policies
                         WHERE organization_id = ?), 1)`
      ).bind(job.id, job.organization_id, job.retry_count, job.attempt_count, job.organization_id, job.organization_id),
      env.DB.prepare(
        `INSERT INTO execution_attempts
         (id, organization_id, execution_job_id, attempt_number, idempotency_key, status)
         SELECT ?, ?, ?, ?, ?, 'started'
         WHERE EXISTS (SELECT 1 FROM execution_jobs
                       WHERE id = ? AND organization_id = ? AND status = 'running'
                         AND attempt_count = ?)`
      ).bind(attemptId, job.organization_id, job.id, attemptNumber, idempotencyKey,
        job.id, job.organization_id, attemptNumber),
      env.DB.prepare(
        `INSERT INTO execution_events
         (id, organization_id, execution_job_id, workflow_run_id, event_type, level, message, metadata_json)
         SELECT ?, ?, ?, ?, 'dry_run.started', 'info',
                'Scheduled retry dry-run started; no AI provider will be called.', ?
         WHERE EXISTS (SELECT 1 FROM execution_attempts
                       WHERE id = ? AND organization_id = ?
                         AND execution_job_id = ? AND status = 'started')`
      ).bind(crypto.randomUUID(), job.organization_id, job.id, job.workflow_run_id,
        JSON.stringify({ attemptNumber, retryCount: job.retry_count, idempotencyKey, providerRequestSent: false }),
        attemptId, job.organization_id, job.id),
      env.DB.prepare(
        `UPDATE tasks SET status = 'review', output_json = ?, updated_at = CURRENT_TIMESTAMP
         WHERE id IN (SELECT t.id FROM workflow_steps ws JOIN workflow_runs wr ON wr.id = ws.workflow_run_id JOIN projects p ON p.id = wr.project_id JOIN tasks t ON t.id = ws.task_id AND t.project_id = p.id WHERE wr.id = ? AND p.organization_id = ?)
           AND status = 'queued'
           AND EXISTS (SELECT 1 FROM execution_jobs
                       WHERE id = ? AND organization_id = ? AND status = 'running')`
      ).bind(preview, job.workflow_run_id, job.organization_id, job.id, job.organization_id),
      env.DB.prepare(
        `UPDATE workflow_steps SET status = 'review', result_json = ?
         WHERE workflow_run_id = ? AND status = 'queued'
           AND EXISTS (SELECT 1 FROM workflow_runs wr JOIN projects p ON p.id = wr.project_id WHERE wr.id = workflow_steps.workflow_run_id AND p.organization_id = ?)
           AND EXISTS (SELECT 1 FROM execution_jobs
                       WHERE id = ? AND organization_id = ? AND status = 'running')`
      ).bind(preview, job.workflow_run_id, job.organization_id, job.id, job.organization_id),
      env.DB.prepare(
        `UPDATE workflow_runs SET status = 'review', finished_at = CURRENT_TIMESTAMP, error_json = NULL
         WHERE id = ? AND status = 'queued'
           AND EXISTS (SELECT 1 FROM projects p WHERE p.id = workflow_runs.project_id AND p.organization_id = ?)
           AND EXISTS (SELECT 1 FROM execution_jobs
                       WHERE id = ? AND organization_id = ? AND status = 'running')`
      ).bind(job.workflow_run_id, job.organization_id, job.id, job.organization_id),
      env.DB.prepare(
        `UPDATE execution_jobs SET status = 'completed', result_json = ?,
             finished_at = CURRENT_TIMESTAMP, lease_expires_at = NULL, updated_at = CURRENT_TIMESTAMP
         WHERE id = ? AND organization_id = ? AND status = 'running'`
      ).bind(preview, job.id, job.organization_id),
      env.DB.prepare(
        `UPDATE execution_attempts
         SET status = 'succeeded', result_json = ?, finished_at = CURRENT_TIMESTAMP,
             duration_ms = MAX(0, CAST((julianday(CURRENT_TIMESTAMP) - julianday(started_at)) * 86400000 AS INTEGER)),
             retryable = 0, updated_at = CURRENT_TIMESTAMP
         WHERE id = ? AND organization_id = ? AND status = 'started'
           AND EXISTS (SELECT 1 FROM execution_jobs
                       WHERE id = ? AND organization_id = ? AND status = 'completed')`
      ).bind(preview, attemptId, job.organization_id, job.id, job.organization_id),
      env.DB.prepare(
        `INSERT INTO execution_events
         (id, organization_id, execution_job_id, workflow_run_id, event_type, level, message, metadata_json)
         SELECT ?, ?, ?, ?, 'dry_run.completed', 'info',
                'Scheduled retry dry-run completed; no AI provider was called and no usage was charged.', ?
         WHERE EXISTS (SELECT 1 FROM execution_attempts
                       WHERE id = ? AND organization_id = ? AND status = 'succeeded')`
      ).bind(crypto.randomUUID(), job.organization_id, job.id, job.workflow_run_id,
        JSON.stringify({ attemptNumber, retryCount: job.retry_count, idempotencyKey, providerRequestSent: false }),
        attemptId, job.organization_id)
    ]);
    if ((batch[0]?.meta?.changes || 0) !== 1 || (batch[1]?.meta?.changes || 0) !== 1) continue;
  }
}

async function scheduleDueExecutionRetries(env: Env): Promise<void> {
  const due = await env.DB.prepare(
    `SELECT j.id, j.organization_id, j.workflow_run_id, j.attempt_count,
            j.retry_count, j.max_attempts
     FROM execution_jobs j
     WHERE j.status = 'failed' AND j.execution_mode = 'dry_run'
       AND j.next_retry_at IS NOT NULL AND j.next_retry_at <= CURRENT_TIMESTAMP
       AND j.attempt_count < j.max_attempts
       AND EXISTS (
         SELECT 1 FROM execution_attempts a
         WHERE a.execution_job_id = j.id AND a.organization_id = j.organization_id
           AND a.attempt_number = j.attempt_count AND a.status = 'failed' AND a.retryable = 1
       )
     ORDER BY j.next_retry_at ASC LIMIT 100`
  ).all<{ id: string; organization_id: string; workflow_run_id: string; attempt_count: number; retry_count: number; max_attempts: number }>();

  for (const job of due.results || []) {
    const nextRetryCount = job.retry_count + 1;
    const eventId = crypto.randomUUID();
    const batch = await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO execution_events
         (id, organization_id, execution_job_id, workflow_run_id, event_type, level, message, metadata_json)
         SELECT ?, ?, ?, ?, 'execution.retry.scheduled', 'warning',
                'A retry became due and was returned to the dry-run queue.', ?
         WHERE EXISTS (
           SELECT 1 FROM execution_jobs
           WHERE id = ? AND organization_id = ? AND status = 'failed'
             AND retry_count = ? AND attempt_count = ? AND next_retry_at IS NOT NULL
             AND next_retry_at <= CURRENT_TIMESTAMP AND execution_mode = 'dry_run'
         )
           AND NOT EXISTS (
             SELECT 1 FROM execution_events
             WHERE execution_job_id = ? AND organization_id = ?
               AND event_type = 'execution.retry.scheduled'
               AND json_extract(metadata_json, '$.retryCount') = ?
           )`
      ).bind(eventId, job.organization_id, job.id, job.workflow_run_id,
        JSON.stringify({ retryCount: nextRetryCount, nextAttempt: job.attempt_count + 1, maxAttempts: job.max_attempts }),
        job.id, job.organization_id, job.retry_count, job.attempt_count,
        job.id, job.organization_id, nextRetryCount),
      env.DB.prepare(
        `UPDATE execution_jobs
         SET status = 'queued', retry_count = retry_count + 1, next_retry_at = NULL,
             error_json = NULL, started_at = NULL, finished_at = NULL, updated_at = CURRENT_TIMESTAMP
         WHERE id = ? AND organization_id = ? AND status = 'failed'
           AND retry_count = ? AND attempt_count = ? AND attempt_count < max_attempts
           AND next_retry_at IS NOT NULL AND next_retry_at <= CURRENT_TIMESTAMP
           AND execution_mode = 'dry_run'
           AND EXISTS (SELECT 1 FROM execution_events WHERE id = ? AND organization_id = ?)`
      ).bind(job.id, job.organization_id, job.retry_count, job.attempt_count, eventId, job.organization_id),
      env.DB.prepare(
        `UPDATE tasks SET status = 'queued', output_json = '{}', updated_at = CURRENT_TIMESTAMP
         WHERE id IN (SELECT t.id FROM workflow_steps ws JOIN workflow_runs wr ON wr.id = ws.workflow_run_id JOIN projects p ON p.id = wr.project_id JOIN tasks t ON t.id = ws.task_id AND t.project_id = p.id WHERE wr.id = ? AND p.organization_id = ?)
           AND status = 'failed'
           AND EXISTS (SELECT 1 FROM execution_jobs WHERE id = ? AND organization_id = ? AND status = 'queued' AND retry_count = ?)
           AND EXISTS (SELECT 1 FROM execution_events WHERE id = ? AND organization_id = ?)`
      ).bind(job.workflow_run_id, job.organization_id, job.id, job.organization_id, nextRetryCount, eventId, job.organization_id),
      env.DB.prepare(
        `UPDATE workflow_steps SET status = 'queued', result_json = NULL
         WHERE workflow_run_id = ? AND status = 'failed'
           AND EXISTS (SELECT 1 FROM workflow_runs wr JOIN projects p ON p.id = wr.project_id WHERE wr.id = workflow_steps.workflow_run_id AND p.organization_id = ?)
           AND EXISTS (SELECT 1 FROM execution_jobs WHERE id = ? AND organization_id = ? AND status = 'queued' AND retry_count = ?)
           AND EXISTS (SELECT 1 FROM execution_events WHERE id = ? AND organization_id = ?)`
      ).bind(job.workflow_run_id, job.organization_id, job.id, job.organization_id, nextRetryCount, eventId, job.organization_id),
      env.DB.prepare(
        `UPDATE workflow_runs SET status = 'queued', finished_at = NULL, error_json = NULL
         WHERE id = ? AND status = 'failed'
           AND EXISTS (SELECT 1 FROM projects p WHERE p.id = workflow_runs.project_id AND p.organization_id = ?)
           AND EXISTS (SELECT 1 FROM execution_jobs WHERE id = ? AND organization_id = ? AND status = 'queued' AND retry_count = ?)
           AND EXISTS (SELECT 1 FROM execution_events WHERE id = ? AND organization_id = ?)`
      ).bind(job.workflow_run_id, job.organization_id, job.id, job.organization_id, nextRetryCount, eventId, job.organization_id)
    ]);
    if ((batch[1]?.meta?.changes || 0) !== 1) continue;
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    try {
      const url = new URL(request.url);

      if (url.pathname.startsWith("/api/")) {
        return await handleApi(request, env);
      }

      const response = await env.ASSETS.fetch(request);
      const headers = new Headers(response.headers);
      headers.set("X-Content-Type-Options", "nosniff");
      headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
      headers.set("X-Frame-Options", "DENY");
      headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
      headers.set(
        "Content-Security-Policy",
        "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'"
      );

      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers
      });
    } catch (error) {
      const url = new URL(request.url);
      console.error("Unhandled Worker request error", {
        path: url.pathname,
        method: request.method,
        errorName: error instanceof Error ? error.name : "UnknownError",
        errorMessage: (error instanceof Error ? error.message : String(error)).slice(0, 300)
      });
      return json({ error: "Service temporarily unavailable" }, 503, { "Retry-After": "5" });
    }
  },
  async scheduled(_controller: { scheduledTime: number; cron: string }, env: Env, _ctx: { waitUntil(promise: Promise<unknown>): void }): Promise<void> {
    await recoverExpiredExecutions(env);
    await scheduleDueExecutionRetries(env);
    await executeScheduledDryRunRetries(env);
  }
} satisfies ExportedHandler<Env> & {
  scheduled(controller: { scheduledTime: number; cron: string }, env: Env, ctx: { waitUntil(promise: Promise<unknown>): void }): Promise<void>;
};
