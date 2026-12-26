const $ = (id) => document.getElementById(id);
const loginPanel = $("login-panel");
const setupPanel = $("setup-panel");
const dashboard = $("dashboard");
const authMessage = $("auth-message");
const setupMessage = $("setup-message");
let activeUser = null;

async function api(path, options = {}) {
  const response = await fetch(path, {
    credentials: "same-origin",
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}) }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Request failed");
  return data;
}

function showMessage(target, message) {
  target.textContent = message || "";
}

function showWorkspace(user) {
  activeUser = user;
  loginPanel.classList.add("hidden");
  setupPanel.classList.add("hidden");
  dashboard.classList.remove("hidden");
  $("dashboard-home").classList.remove("hidden");
  $("provider-center").classList.add("hidden");
  $("usage-center").classList.add("hidden");
  $("projects-center").classList.add("hidden");
  $("agents-center").classList.add("hidden");
  $("workflows-center").classList.add("hidden");
  $("security-center").classList.add("hidden");
  $("hero").classList.add("hidden");
  $("foundation").classList.add("hidden");
  $("welcome").textContent = `Welcome, ${user.display_name || user.username}`;
  $("user-handle").textContent = `@${user.username}`;
  $("open-security").hidden = !["owner", "admin"].includes(user.role);
  if ($("execution-export")) $("execution-export").disabled = user.role !== "owner";
  loadAssistant().catch(error => showMessage($("assistant-message"), error.message));
}

function showLogin() {
  $("login-organization-field").classList.add("hidden");
  $("login-organization").required = false;
  $("login-organization").disabled = true;
  $("login-organization").replaceChildren();
  dashboard.classList.add("hidden");
  $("provider-center").classList.add("hidden");
  $("usage-center").classList.add("hidden");
  $("projects-center").classList.add("hidden");
  $("agents-center").classList.add("hidden");
  $("workflows-center").classList.add("hidden");
  $("security-center").classList.add("hidden");
  $("hero").classList.remove("hidden");
  $("foundation").classList.remove("hidden");
  setupPanel.classList.add("hidden");
  loginPanel.classList.remove("hidden");
}

async function initialize() {
  try {
    const me = await api("/api/auth/me");
    showWorkspace(me.user);
    return;
  } catch (_) {
    // Continue to first-run setup or login.
  }

  try {
    const status = await api("/api/auth/status");
    if (!status.initialized) {
      loginPanel.classList.add("hidden");
      setupPanel.classList.remove("hidden");
      if (!status.bootstrapConfigured) {
        $("setup-note").textContent = "Owner setup is locked until the account owner configures the OWNER_BOOTSTRAP_KEY Worker secret. No default password or public setup key is provided.";
        $("setup-form").classList.add("hidden");
      }
    } else {
      showLogin();
    }
  } catch (_) {
    showLogin();
    showMessage(authMessage, "Cannot reach the authentication service.");
  }
}

$("login-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  showMessage(authMessage, "Signing in…");
  try {
    const data = await api("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        username: $("login-username").value,
        password: $("login-password").value,
        organizationId: $("login-organization").value || undefined
      })
    });
    if (data.requiresOrganizationSelection) {
      const selector = $("login-organization");
      selector.replaceChildren();
      for (const organization of data.organizations || []) {
        const option = document.createElement("option");
        option.value = organization.id;
        option.textContent = organization.name + " · " + organization.role;
        selector.append(option);
      }
      selector.required = true;
      selector.disabled = false;
      $("login-organization-field").classList.remove("hidden");
      showMessage(authMessage, "Choose a workspace, then sign in again.");
      return;
    }
    $("login-password").value = "";
    $("login-organization-field").classList.add("hidden");
    $("login-organization").required = false;
    $("login-organization").disabled = true;
    $("login-organization").replaceChildren();
    showMessage(authMessage, "");
    showWorkspace(data.user);
  } catch (error) {
    showMessage(authMessage, error.message);
  }
});

$("setup-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  showMessage(setupMessage, "Creating the first Owner account…");
  try {
    const data = await api("/api/auth/bootstrap", {
      method: "POST",
      body: JSON.stringify({
        bootstrapKey: $("bootstrap-key").value,
        username: $("setup-username").value,
        password: $("setup-password").value,
        displayName: $("setup-display").value,
        organizationName: $("setup-organization").value
      })
    });
    $("setup-form").reset();
    showMessage(setupMessage, "");
    showWorkspace(data.user);
  } catch (error) {
    showMessage(setupMessage, error.message);
  }
});

$("logout").addEventListener("click", async () => {
  try { await api("/api/auth/logout", { method: "POST", body: "{}" }); } catch (_) {}
  showLogin();
  $("login-password").value = "";
});


function securityNode(tag, className, value) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value !== undefined) node.textContent = value;
  return node;
}

function renderSecurity(data) {
  const memberList = $("security-members");
  memberList.replaceChildren();
  const members = data.members || [];
  $("security-member-count").textContent = members.length + " member" + (members.length === 1 ? "" : "s");
  for (const member of members) {
    const card = securityNode("article", "security-item");
    const heading = securityNode("div", "security-item-heading");
    const identity = securityNode("div", "");
    identity.append(
      securityNode("strong", "", member.display_name || member.username),
      securityNode("span", "hint", "@" + member.username + " · " + member.active_sessions + " active session(s)")
    );
    const state = securityNode("span", "security-status " + member.status, member.status);
    heading.append(identity, state);
    const controls = securityNode("div", "security-controls");
    const role = document.createElement("select");
    for (const value of ["owner", "admin", "developer", "viewer"]) {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = value[0].toUpperCase() + value.slice(1);
      role.append(option);
    }
    role.value = member.role;
    const status = document.createElement("select");
    for (const value of ["active", "suspended", "disabled"]) {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = value[0].toUpperCase() + value.slice(1);
      status.append(option);
    }
    status.value = member.status;
    const protectedTarget = activeUser?.role !== "owner" && ["owner", "admin"].includes(member.role);
    const self = member.id === activeUser?.id;
    role.disabled = self || protectedTarget;
    status.disabled = self || protectedTarget;
    if (activeUser?.role !== "owner") {
      for (const option of role.options) if (["owner", "admin"].includes(option.value)) option.disabled = true;
    }
    const save = securityNode("button", "small-button secondary", "Save");
    save.type = "button";
    save.disabled = self || protectedTarget;
    save.addEventListener("click", async () => {
      save.disabled = true;
      try {
        await api("/api/security/members/" + encodeURIComponent(member.id), {
          method: "PATCH", body: JSON.stringify({ role: role.value, status: status.value })
        });
        await loadSecurity();
        showMessage($("security-message"), "Member permissions updated.");
      } catch (error) {
        showMessage($("security-message"), error.message);
        save.disabled = false;
      }
    });
    const revoke = securityNode("button", "small-button secondary", "Revoke sessions");
    revoke.type = "button";
    revoke.disabled = protectedTarget || self;
    revoke.addEventListener("click", async () => {
      if (!confirm("Revoke all sessions for @" + member.username + "?")) return;
      revoke.disabled = true;
      try {
        const result = await api("/api/security/members/" + encodeURIComponent(member.id) + "/revoke-sessions", { method: "POST", body: "{}" });
        await loadSecurity();
        showMessage($("security-message"), result.revoked + " session(s) revoked.");
      } catch (error) {
        showMessage($("security-message"), error.message);
        revoke.disabled = false;
      }
    });
    controls.append(role, status, save, revoke);
    card.append(heading, controls);
    memberList.append(card);
  }

  const sessions = $("security-sessions");
  sessions.replaceChildren();
  for (const item of data.sessions || []) {
    const row = securityNode("div", "security-log-item");
    row.append(
      securityNode("strong", "", item.display_name || item.username),
      securityNode("span", "hint", "@" + item.username + " · " + item.role),
      securityNode("small", "hint", "Created " + new Date(item.created_at + (item.created_at.endsWith("Z") ? "" : "Z")).toLocaleString() + " · Expires " + new Date(item.expires_at).toLocaleString())
    );
    sessions.append(row);
  }
  if (!sessions.children.length) sessions.append(securityNode("p", "hint", "No active sessions."));

  const audit = $("security-audit");
  audit.replaceChildren();
  for (const item of data.auditLogs || []) {
    const row = securityNode("div", "security-log-item");
    row.append(
      securityNode("strong", "", item.action),
      securityNode("span", "hint", item.actor_type + " · " + item.outcome),
      securityNode("small", "hint", new Date(item.created_at + (item.created_at.endsWith("Z") ? "" : "Z")).toLocaleString())
    );
    audit.append(row);
  }
  if (!audit.children.length) audit.append(securityNode("p", "hint", "No audit events recorded yet."));
}

async function loadSecurity() {
  const data = await api("/api/security");
  renderSecurity(data);
  const ownerOnlyRoles = activeUser?.role !== "owner";
  for (const option of $("security-role").options) {
    if (["owner", "admin"].includes(option.value)) option.disabled = ownerOnlyRoles;
  }
  if (ownerOnlyRoles && ["owner", "admin"].includes($("security-role").value)) $("security-role").value = "developer";
  $("security-member-form").classList.toggle("hidden", !["owner", "admin"].includes(activeUser?.role));
}

$("open-security").addEventListener("click", async () => {
  $("dashboard-home").classList.add("hidden");
  for (const id of ["provider-center", "projects-center", "agents-center", "usage-center", "workflows-center"]) $(id).classList.add("hidden");
  $("security-center").classList.remove("hidden");
  showMessage($("security-message"), "Loading members, sessions, and audit history…");
  try {
    await loadSecurity();
    showMessage($("security-message"), "Security controls loaded. Changes are checked again by the server.");
  } catch (error) {
    showMessage($("security-message"), error.message);
  }
});

$("security-back").addEventListener("click", () => {
  $("security-center").classList.add("hidden");
  $("dashboard-home").classList.remove("hidden");
});

$("security-member-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const submit = $("security-create-member");
  submit.disabled = true;
  showMessage($("security-message"), "Creating workspace member…");
  try {
    await api("/api/security/members", {
      method: "POST",
      body: JSON.stringify({
        username: $("security-username").value,
        displayName: $("security-display").value,
        password: $("security-password").value,
        role: $("security-role").value
      })
    });
    $("security-member-form").reset();
    await loadSecurity();
    showMessage($("security-message"), "Member created. Share the temporary password securely.");
  } catch (error) {
    showMessage($("security-message"), error.message);
  } finally {
    submit.disabled = false;
  }
});

let providerCache = [];

function renderProviders(providers) {
  const list = $("provider-list");
  list.replaceChildren();
  for (const provider of providers) {
    const item = document.createElement("div");
    item.className = "provider-item";
    const details = document.createElement("div");
    details.className = "provider-item-details";
    const name = document.createElement("strong");
    name.textContent = provider.name;
    const meta = document.createElement("span");
    meta.className = "provider-meta";
    meta.textContent = provider.free_first
      ? "Free-first · binding required"
      : provider.connected
        ? "Credential saved · not verified"
        : provider.requires_api_key
          ? "Not connected"
          : "No API key required";
    details.append(name, meta);
    const actions = document.createElement("div");
    actions.className = "provider-item-actions";
    if (provider.docs_url) {
      const docs = document.createElement("a");
      docs.href = provider.docs_url;
      docs.target = "_blank";
      docs.rel = "noopener noreferrer";
      docs.textContent = "Docs";
      actions.append(docs);
    }
    if (provider.requires_api_key) {
      const choose = document.createElement("button");
      choose.type = "button";
      choose.className = "secondary small-button";
      choose.textContent = provider.connected ? "Add key" : "Connect";
      choose.addEventListener("click", () => {
        $("provider-select").value = provider.id;
        updateProviderForm();
        $("provider-api-key").focus();
      });
      actions.append(choose);
    }
    item.append(details, actions);
    list.append(item);
  }
}

function renderCredentials(credentials) {
  const list = $("credential-list");
  list.replaceChildren();
  if (!credentials.length) {
    const empty = document.createElement("p");
    empty.className = "hint";
    empty.textContent = "No provider keys saved yet.";
    list.append(empty);
    return;
  }
  for (const credential of credentials) {
    const item = document.createElement("div");
    item.className = "credential-item";
    const details = document.createElement("div");
    const name = document.createElement("strong");
    name.textContent = credential.provider_name + " · " + credential.label;
    const hint = document.createElement("span");
    hint.className = "provider-meta";
    hint.textContent = (credential.secret_hint || "Key saved") + " · stored encrypted, not verified";
    details.append(name, hint);
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "secondary small-button";
    remove.textContent = "Remove";
    remove.addEventListener("click", async () => {
      if (!window.confirm("Remove this saved provider credential?")) return;
      try {
        await api("/api/providers/credentials/" + encodeURIComponent(credential.id), { method: "DELETE" });
        showMessage($("provider-message"), "Credential removed.");
        await loadProviderCenter();
      } catch (error) {
        showMessage($("provider-message"), error.message);
      }
    });
    item.append(details, remove);
    list.append(item);
  }
}

function updateProviderForm() {
  const provider = providerCache.find(item => item.id === $("provider-select").value);
  const needsEndpoint = !!provider?.requires_custom_endpoint;
  $("provider-endpoint-field").classList.toggle("hidden", !needsEndpoint);
  $("provider-api-base").required = needsEndpoint;
  if (!needsEndpoint) $("provider-api-base").value = "";
  $("provider-form-note").textContent = needsEndpoint
    ? "This provider requires its public HTTPS endpoint. Keys are encrypted with AES-256-GCM before storage; no model request is made."
    : "Keys are encrypted with AES-256-GCM before storage. Saving a key does not call the provider or incur model usage.";
}

let modelCatalogPage = 1;
let modelCatalogPages = 1;
let modelCatalogRequest = 0;
let modelCatalogFacetsLoaded = false;

function modelCatalogProviders(model) {
  try {
    const value = Array.isArray(model.providers) ? model.providers : (typeof model.providers_json === "string" ? JSON.parse(model.providers_json) : model.providers_json);
    return Array.isArray(value) ? value.filter(item => typeof item === "string") : [];
  } catch (_) { return []; }
}

function renderModelCatalog(models, pagination) {
  const list = $("model-catalog-list");
  list.replaceChildren();
  $("model-catalog-count").textContent = Number(pagination.total || 0) + " models";
  modelCatalogPage = Number(pagination.page || 1);
  modelCatalogPages = Math.max(1, Number(pagination.pages || 1));
  $("model-catalog-page").textContent = "Page " + modelCatalogPage + " of " + modelCatalogPages;
  $("model-catalog-prev").disabled = modelCatalogPage <= 1;
  $("model-catalog-next").disabled = modelCatalogPage >= modelCatalogPages;
  if (!models.length) {
    const empty = document.createElement("p");
    empty.className = "hint model-catalog-empty";
    empty.textContent = "No models match these filters.";
    list.append(empty);
    return;
  }
  for (const model of models) {
    const card = document.createElement("article");
    card.className = "model-catalog-item";
    const heading = document.createElement("div");
    heading.className = "model-catalog-item-heading";
    const identity = document.createElement("div");
    identity.className = "model-catalog-identity";
    const name = document.createElement("strong");
    name.textContent = String(model.name || model.model_id || model.id || "Unnamed model");
    const id = document.createElement("code");
    id.textContent = String(model.model_id || model.id || "");
    identity.append(name, id);
    const status = document.createElement("span");
    status.className = "model-catalog-status";
    status.textContent = model.catalogOnly === false ? "Operational · Execution locked" : "Catalog only · Disabled";
    heading.append(identity, status);
    const meta = document.createElement("p");
    meta.className = "provider-meta";
    const providers = modelCatalogProviders(model);
    meta.textContent = String(model.modality || "unknown") + " · " +
      (providers.length ? providers.join(", ") : String(model.author || "Unknown provider"));
    card.append(heading, meta);
    list.append(card);
  }
}

async function loadModelCatalogFacets() {
  if (modelCatalogFacetsLoaded) return;
  const first = await api("/api/providers/unified-registry?page=1&limit=100");
  const pages = Number(first.pagination?.pages || 1);
  const responses = await Promise.all(Array.from({ length: Math.max(0, pages - 1) }, (_, index) =>
    api("/api/providers/unified-registry?page=" + (index + 2) + "&limit=100")));
  const allModels = [...(first.models || []), ...responses.flatMap(item => item.models || [])];
  const providers = [...new Set(allModels.flatMap(modelCatalogProviders))].sort((a, b) => a.localeCompare(b));
  const modalities = [...new Set(allModels.map(item => String(item.modality || "")).filter(Boolean))].sort();
  for (const provider of providers) {
    const option = document.createElement("option");
    option.value = provider;
    option.textContent = provider;
    $("model-catalog-provider").append(option);
  }
  for (const modality of modalities) {
    const option = document.createElement("option");
    option.value = modality;
    option.textContent = modality;
    $("model-catalog-modality").append(option);
  }
  modelCatalogFacetsLoaded = true;
}

async function loadModelCatalog() {
  const requestId = ++modelCatalogRequest;
  const status = $("model-catalog-status");
  const submit = $("model-catalog-search-button");
  submit.disabled = true;
  showMessage(status, "Loading model catalog…");
  try {
    await loadModelCatalogFacets();
    const params = new URLSearchParams({
      q: $("model-catalog-search").value.trim(),
      provider: $("model-catalog-provider").value,
      modality: $("model-catalog-modality").value,
      page: String(modelCatalogPage),
      limit: "25"
    });
    const data = await api("/api/providers/unified-registry?" + params.toString());
    if (requestId !== modelCatalogRequest) return;
    renderModelCatalog(data.models || [], data.pagination || {});
    showMessage(status, "Unified model registry loaded. No AI calls have been made.");
  } catch (error) {
    if (requestId === modelCatalogRequest) showMessage(status, error.message);
  } finally {
    if (requestId === modelCatalogRequest) submit.disabled = false;
  }
}

$("model-catalog-filters").addEventListener("submit", event => {
  event.preventDefault();
  modelCatalogPage = 1;
  loadModelCatalog();
});
$("model-catalog-prev").addEventListener("click", () => {
  if (modelCatalogPage > 1) { modelCatalogPage--; loadModelCatalog(); }
});
$("model-catalog-next").addEventListener("click", () => {
  if (modelCatalogPage < modelCatalogPages) { modelCatalogPage++; loadModelCatalog(); }
});

async function loadProviderCenter() {
  const [providerData, credentialData] = await Promise.all([
    api("/api/providers"),
    api("/api/providers/credentials")
  ]);
  providerCache = providerData.providers || [];
  renderProviders(providerCache);
  renderCredentials(credentialData.credentials || []);
  const select = $("provider-select");
  const previous = select.value;
  select.replaceChildren();
  for (const provider of providerCache.filter(item => item.requires_api_key)) {
    const option = document.createElement("option");
    option.value = provider.id;
    option.textContent = provider.name;
    select.append(option);
  }
  if (providerCache.some(item => item.id === previous && item.requires_api_key)) select.value = previous;
  updateProviderForm();
}

$("open-providers").addEventListener("click", async () => {
  $("dashboard").classList.remove("hidden");
  $("dashboard-home").classList.add("hidden");
  $("agents-center").classList.add("hidden");
  $("workflows-center").classList.add("hidden");
  $("provider-center").classList.remove("hidden");
  $("usage-center").classList.add("hidden");
  $("projects-center").classList.add("hidden");
  $("agents-center").classList.add("hidden");
  $("workflows-center").classList.add("hidden");
  showMessage($("provider-message"), "Loading providers…");
  try {
    await loadProviderCenter();
    await loadModelCatalog();
    showMessage($("provider-message"), "Provider registry loaded. No AI calls have been made.");
  } catch (error) {
    showMessage($("provider-message"), error.message);
  }
});

$("provider-back").addEventListener("click", () => {
  $("provider-center").classList.add("hidden");
  $("dashboard-home").classList.remove("hidden");
  $("dashboard").classList.remove("hidden");
});

$("provider-select").addEventListener("change", updateProviderForm);

$("provider-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const apiKey = $("provider-api-key").value;
  const payload = {
    providerId: $("provider-select").value,
    label: $("provider-label").value,
    apiKey,
    apiBaseUrl: $("provider-api-base").value
  };
  $("provider-api-key").value = "";
  const submit = $("save-provider-key");
  submit.disabled = true;
  showMessage($("provider-message"), "Encrypting and saving credential…");
  try {
    await api("/api/providers/credentials", { method: "POST", body: JSON.stringify(payload) });
    $("provider-form").reset();
    $("provider-label").value = "Primary";
    $("provider-api-base").value = "";
    await loadProviderCenter();
    showMessage($("provider-message"), "Credential saved encrypted. Provider connection has not been tested.");
  } catch (error) {
    showMessage($("provider-message"), error.message);
  } finally {
    submit.disabled = false;
  }
});

function projectTypeLabel(value) {
  return String(value || "website").replaceAll("_", " ");
}

function renderProjects(projects) {
  const list = $("project-list");
  list.replaceChildren();
  $("project-count").textContent = projects.length + (projects.length === 1 ? " project" : " projects");
  if (!projects.length) {
    const empty = document.createElement("p");
    empty.className = "hint";
    empty.textContent = "No projects yet. Create your first workspace to start organizing code and tasks.";
    list.append(empty);
    return;
  }
  for (const project of projects) {
    const card = document.createElement("article");
    card.className = "project-item";
    const header = document.createElement("div");
    header.className = "project-item-heading";
    const titleBlock = document.createElement("div");
    const title = document.createElement("strong");
    title.textContent = project.name;
    const meta = document.createElement("span");
    meta.className = "provider-meta";
    meta.textContent = projectTypeLabel(project.project_type) + " · " + project.default_language + " · " + project.visibility;
    titleBlock.append(title, meta);
    const status = document.createElement("span");
    status.className = "project-status status-" + project.status;
    status.textContent = project.status;
    header.append(titleBlock, status);
    const description = document.createElement("p");
    description.className = "project-description";
    description.textContent = project.description || "No description provided.";
    const stats = document.createElement("div");
    stats.className = "project-stats";
    for (const [label, value] of [["Tasks", project.task_count], ["Artifacts", project.artifact_count], ["Workflow runs", project.workflow_run_count]]) {
      const stat = document.createElement("span");
      stat.textContent = label + ": " + Number(value || 0);
      stats.append(stat);
    }
    const footer = document.createElement("div");
    footer.className = "project-item-footer";
    if (project.repository_url) {
      const repo = document.createElement("a");
      repo.href = project.repository_url;
      repo.target = "_blank";
      repo.rel = "noopener noreferrer";
      repo.textContent = project.repository_provider + " · " + project.default_branch;
      footer.append(repo);
    } else {
      const noRepo = document.createElement("span");
      noRepo.className = "provider-meta";
      noRepo.textContent = "No repository linked";
      footer.append(noRepo);
    }
    if (["owner", "admin"].includes(activeUser?.role) && project.status !== "archived") {
      const archive = document.createElement("button");
      archive.type = "button";
      archive.className = "secondary small-button";
      archive.textContent = "Archive";
      archive.addEventListener("click", async () => {
        if (!window.confirm("Archive project “" + project.name + "”? Its tasks and artifacts will be retained.")) return;
        try {
          await api("/api/projects/" + encodeURIComponent(project.id), { method: "PATCH", body: JSON.stringify({ status: "archived" }) });
          showMessage($("projects-message"), "Project archived. Its data has been retained.");
          await loadProjects();
        } catch (error) {
          showMessage($("projects-message"), error.message);
        }
      });
      footer.append(archive);
    }
    card.append(header, description, stats, footer);
    list.append(card);
  }
}

async function loadProjects() {
  const data = await api("/api/projects");
  renderProjects(data.projects || []);
  const canCreate = ["owner", "admin", "developer"].includes(activeUser?.role);
  for (const control of $("project-form").querySelectorAll("input,textarea,select,button")) control.disabled = !canCreate;
  if (!canCreate) showMessage($("projects-message"), "Read-only: your role cannot create or update projects.");
}

$("open-projects").addEventListener("click", async () => {
  $("dashboard").classList.remove("hidden");
  $("dashboard-home").classList.add("hidden");
  $("provider-center").classList.add("hidden");
  $("usage-center").classList.add("hidden");
  $("agents-center").classList.add("hidden");
  $("workflows-center").classList.add("hidden");
  $("projects-center").classList.remove("hidden");
  showMessage($("projects-message"), "Loading projects…");
  try {
    await loadProjects();
    if (["owner", "admin", "developer"].includes(activeUser?.role)) showMessage($("projects-message"), "Projects are isolated to your organization.");
  } catch (error) {
    showMessage($("projects-message"), error.message);
  }
});

$("projects-back").addEventListener("click", () => {
  $("projects-center").classList.add("hidden");
  $("agents-center").classList.add("hidden");
  $("workflows-center").classList.add("hidden");
  $("dashboard-home").classList.remove("hidden");
});

$("project-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const submit = $("create-project");
  submit.disabled = true;
  showMessage($("projects-message"), "Creating project…");
  const payload = {
    name: $("project-name").value,
    description: $("project-description").value,
    projectType: $("project-type").value,
    defaultLanguage: $("project-language").value,
    repositoryUrl: $("project-repository").value,
    defaultBranch: $("project-branch").value
  };
  try {
    await api("/api/projects", { method: "POST", body: JSON.stringify(payload) });
    $("project-form").reset();
    $("project-branch").value = "main";
    await loadProjects();
    showMessage($("projects-message"), "Project created. No repository was cloned and no external API was called.");
  } catch (error) {
    showMessage($("projects-message"), error.message);
  } finally {
    submit.disabled = !["owner", "admin", "developer"].includes(activeUser?.role);
  }
});

function money(value) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(Number(value || 0));
}

async function loadUsagePolicy() {
  const data = await api("/api/usage/policy");
  const policy = data.policy;
  $("allow-ai-execution").checked = !!policy.allowAiExecution;
  $("allow-paid-models").checked = !!policy.allowPaidModels;
  $("require-approval").checked = !!policy.requireApproval;
  $("monthly-budget").value = policy.monthlyBudgetUsd;
  $("daily-budget").value = policy.dailyBudgetUsd;
  $("max-concurrent-runs").value = policy.maxConcurrentRuns;
  $("max-tokens-per-request").value = policy.maxTokensPerRequest;
  $("monthly-used").textContent = money(policy.monthlyUsedUsd);
  $("daily-used").textContent = money(policy.dailyUsedUsd);
  $("monthly-remaining").textContent = "Remaining: " + money(policy.monthlyRemainingUsd);
  $("daily-remaining").textContent = "Remaining: " + money(policy.dailyRemainingUsd);
  const isOwner = activeUser?.role === "owner";
  // These two switches are intentionally locked at the UI as well as the API.
  // The global execution gate remains hard-disabled; paid models are never available.
  $("allow-ai-execution").checked = false;
  $("allow-ai-execution").disabled = true;
  $("allow-paid-models").checked = false;
  $("allow-paid-models").disabled = true;
  for (const id of ["require-approval","monthly-budget","daily-budget","max-concurrent-runs","max-tokens-per-request"]) {
    $(id).disabled = !isOwner;
  }
  $("save-usage-policy").disabled = !isOwner;
  if (!isOwner) showMessage($("usage-message"), "Read-only: only the Owner can change approval and budget policy.");
  else showMessage($("usage-message"), "AI execution is globally locked. Free-only inference is not ready; paid models and paid fallback are permanently disabled.");
}

$("open-usage").addEventListener("click", async () => {
  $("dashboard").classList.remove("hidden");
  $("dashboard-home").classList.add("hidden");
  $("provider-center").classList.add("hidden");
  $("projects-center").classList.add("hidden");
  $("agents-center").classList.add("hidden");
  $("workflows-center").classList.add("hidden");
  $("agents-center").classList.add("hidden");
  $("workflows-center").classList.add("hidden");
  $("usage-center").classList.remove("hidden");
  showMessage($("usage-message"), "Loading usage policy…");
  try {
    await loadUsagePolicy();
    if (activeUser?.role === "owner") showMessage($("usage-message"), "AI execution remains disabled until the Owner explicitly enables it.");
  } catch (error) {
    showMessage($("usage-message"), error.message);
  }
});

$("usage-back").addEventListener("click", () => {
  $("usage-center").classList.add("hidden");
  $("dashboard-home").classList.remove("hidden");
});

$("usage-policy-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const submit = $("save-usage-policy");
  submit.disabled = true;
  showMessage($("usage-message"), "Saving policy…");
  const payload = {
    allowAiExecution: $("allow-ai-execution").checked,
    allowPaidModels: $("allow-paid-models").checked,
    requireApproval: $("require-approval").checked,
    monthlyBudgetUsd: Number($("monthly-budget").value),
    dailyBudgetUsd: Number($("daily-budget").value),
    maxConcurrentRuns: Number($("max-concurrent-runs").value),
    maxTokensPerRequest: Number($("max-tokens-per-request").value)
  };
  try {
    await api("/api/usage/policy", { method: "PATCH", body: JSON.stringify(payload) });
    await loadUsagePolicy();
    showMessage($("usage-message"), "AI execution policy saved. No provider was called.");
  } catch (error) {
    showMessage($("usage-message"), error.message);
  } finally {
    submit.disabled = activeUser?.role !== "owner";
  }
});


const AGENT_LABELS = {
  research: "Research", architecture: "Architecture", coding: "Coding",
  qa: "Quality Assurance", security: "Security", deployment: "Deployment",
  product: "Product", documentation: "Documentation"
};

function renderAgents(agents) {
  const list = $("agent-list");
  list.replaceChildren();
  $("agent-count").textContent = agents.length + (agents.length === 1 ? " agent" : " agents");
  if (!agents.length) {
    const empty = document.createElement("p");
    empty.className = "hint";
    empty.textContent = "No agent profiles yet. Create your first profile to define your AI team's departments.";
    list.append(empty);
    return;
  }
  for (const agent of agents) {
    const card = document.createElement("article");
    card.className = "agent-item";
    const heading = document.createElement("div");
    heading.className = "agent-item-heading";
    const identity = document.createElement("div");
    const name = document.createElement("strong");
    name.textContent = agent.name;
    const department = document.createElement("span");
    department.className = "provider-meta";
    department.textContent = AGENT_LABELS[agent.department] || agent.department;
    identity.append(name, department);
    const status = document.createElement("span");
    status.className = "agent-status status-" + agent.status;
    status.textContent = agent.status;
    heading.append(identity, status);
    const description = document.createElement("p");
    description.className = "project-description";
    description.textContent = agent.role_description || "No role description provided.";
    const footer = document.createElement("div");
    footer.className = "agent-item-footer";
    const assigned = document.createElement("span");
    assigned.className = "provider-meta";
    assigned.textContent = Number(agent.assigned_task_count || 0) + " assigned tasks";
    footer.append(assigned);
    if (["owner", "admin"].includes(activeUser?.role)) {
      const controls = document.createElement("div");
      controls.className = "agent-controls";
      const select = document.createElement("select");
      for (const value of ["idle", "active", "paused", "disabled"]) {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = value[0].toUpperCase() + value.slice(1);
        select.append(option);
      }
      select.value = agent.status;
      const save = document.createElement("button");
      save.type = "button";
      save.className = "secondary small-button";
      save.textContent = "Update";
      save.addEventListener("click", async () => {
        save.disabled = true;
        try {
          await api("/api/agents/" + encodeURIComponent(agent.id), {
            method: "PATCH", body: JSON.stringify({ status: select.value })
          });
          showMessage($("agents-message"), "Agent profile updated. No AI execution was started.");
          await loadAgents();
        } catch (error) {
          showMessage($("agents-message"), error.message);
        } finally {
          save.disabled = false;
        }
      });
      controls.append(select, save);
      footer.append(controls);
    }
    card.append(heading, description, footer);
    list.append(card);
  }
}

async function loadAgents() {
  const data = await api("/api/agents");
  renderAgents(data.agents || []);
  const canManage = ["owner", "admin"].includes(activeUser?.role);
  for (const control of $("agent-form").querySelectorAll("input,textarea,select,button")) control.disabled = !canManage;
  if (!canManage) showMessage($("agents-message"), "Read-only: only Owner or Admin can create or update agent profiles.");
}

$("open-agents").addEventListener("click", async () => {
  $("dashboard").classList.remove("hidden");
  $("dashboard-home").classList.add("hidden");
  $("provider-center").classList.add("hidden");
  $("projects-center").classList.add("hidden");
  $("usage-center").classList.add("hidden");
  $("agents-center").classList.remove("hidden");
  showMessage($("agents-message"), "Loading agent profiles…");
  try {
    await loadAgents();
    if (["owner", "admin"].includes(activeUser?.role)) showMessage($("agents-message"), "Organization-scoped agent registry loaded. Profiles are idle configuration; no model has been called.");
  } catch (error) {
    showMessage($("agents-message"), error.message);
  }
});

$("agents-back").addEventListener("click", () => {
  $("agents-center").classList.add("hidden");
  $("workflows-center").classList.add("hidden");
  $("dashboard-home").classList.remove("hidden");
});

$("agent-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const submit = $("create-agent");
  submit.disabled = true;
  showMessage($("agents-message"), "Creating agent profile…");
  try {
    await api("/api/agents", {
      method: "POST",
      body: JSON.stringify({
        name: $("agent-name").value,
        department: $("agent-department").value,
        roleDescription: $("agent-description").value
      })
    });
    $("agent-form").reset();
    await loadAgents();
    showMessage($("agents-message"), "Agent profile created. No AI model was called and no task was run.");
  } catch (error) {
    showMessage($("agents-message"), error.message);
  } finally {
    submit.disabled = !["owner", "admin"].includes(activeUser?.role);
  }
});


function addWorkflowStepRow(step) {
  const row = document.createElement("div");
  row.className = "workflow-step-row";
  const heading = document.createElement("div");
  heading.className = "workflow-step-heading";
  const label = document.createElement("strong");
  label.textContent = "Step " + ($("workflow-step-editor").children.length + 1);
  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "secondary small-button";
  remove.textContent = "Remove";
  remove.addEventListener("click", () => {
    row.remove();
    Array.from($("workflow-step-editor").children).forEach((item, index) => {
      const strong = item.querySelector(".workflow-step-heading strong");
      if (strong) strong.textContent = "Step " + (index + 1);
    });
  });
  heading.append(label, remove);
  const titleField = document.createElement("div");
  titleField.className = "field";
  const titleLabel = document.createElement("label");
  titleLabel.textContent = "Task title";
  const title = document.createElement("input");
  title.maxLength = 120;
  title.required = true;
  title.placeholder = "Describe the task";
  title.value = step?.title || "";
  titleLabel.append(title);
  titleField.append(titleLabel, title);
  const descriptionField = document.createElement("div");
  descriptionField.className = "field";
  const descriptionLabel = document.createElement("label");
  descriptionLabel.textContent = "Task instructions";
  const description = document.createElement("textarea");
  description.rows = 2;
  description.maxLength = 2000;
  description.placeholder = "Optional details and acceptance criteria";
  description.value = step?.description || "";
  descriptionLabel.append(description);
  descriptionField.append(descriptionLabel, description);
  const agentField = document.createElement("div");
  agentField.className = "field";
  const agentLabel = document.createElement("label");
  agentLabel.textContent = "Assign agent (optional)";
  const agent = document.createElement("select");
  const unassigned = document.createElement("option");
  unassigned.value = "";
  unassigned.textContent = "Unassigned";
  agent.append(unassigned);
  for (const item of window.workflowAgents || []) {
    if (item.status === "disabled") continue;
    const option = document.createElement("option");
    option.value = item.id;
    option.textContent = item.name + " · " + (item.department || "agent");
    agent.append(option);
  }
  agent.value = step?.agentId || "";
  agentLabel.append(agent);
  agentField.append(agentLabel, agent);
  row.append(heading, titleField, descriptionField, agentField);
  $("workflow-step-editor").append(row);
}

function renderWorkflows(workflows) {
  const list = $("workflow-list");
  list.replaceChildren();
  $("workflow-count").textContent = workflows.length + (workflows.length === 1 ? " workflow" : " workflows");
  if (!workflows.length) {
    const empty = document.createElement("p");
    empty.className = "hint";
    empty.textContent = "No workflow plans yet. Create a plan and submit it for Owner approval.";
    list.append(empty);
    return;
  }
  for (const workflow of workflows) {
    const card = document.createElement("article");
    card.className = "workflow-item";
    const header = document.createElement("div");
    header.className = "workflow-item-heading";
    const identity = document.createElement("div");
    const title = document.createElement("strong");
    title.textContent = workflow.name;
    const project = document.createElement("span");
    project.className = "provider-meta";
    project.textContent = workflow.project_name + " · " + Number(workflow.step_count || 0) + " steps";
    identity.append(title, project);
    const status = document.createElement("span");
    status.className = "workflow-status status-" + workflow.status;
    status.textContent = String(workflow.status).replaceAll("_", " ");
    header.append(identity, status);
    const detail = document.createElement("div");
    detail.className = "workflow-detail hidden";
    const footer = document.createElement("div");
    footer.className = "workflow-item-footer";
    const view = document.createElement("button");
    view.type = "button";
    view.className = "secondary small-button";
    view.textContent = "View steps";
    view.addEventListener("click", async () => {
      view.disabled = true;
      try {
        const data = await api("/api/workflows/" + encodeURIComponent(workflow.id));
        detail.replaceChildren();
        for (const step of data.steps || []) {
          const line = document.createElement("div");
          line.className = "workflow-detail-step";
          const name = document.createElement("strong");
          name.textContent = step.title || step.step_name;
          const meta = document.createElement("span");
          meta.textContent = (step.agent_name ? step.agent_name + " · " : "") + step.status;
          const description = document.createElement("p");
          description.textContent = step.description || "No additional instructions.";
          line.append(name, meta, description);
          detail.append(line);
        }
        detail.classList.toggle("hidden");
        view.textContent = detail.classList.contains("hidden") ? "View steps" : "Hide steps";
      } catch (error) {
        showMessage($("workflows-message"), error.message);
      } finally {
        view.disabled = false;
      }
    });
    footer.append(view);
    if (workflow.status === "approved" && activeUser?.role === "owner") {
      const queue = document.createElement("button");
      queue.type = "button";
      queue.className = "small-button";
      queue.textContent = "Queue dry-run";
      queue.addEventListener("click", async () => {
        queue.disabled = true;
        try {
          await api("/api/workflows/" + encodeURIComponent(workflow.id) + "/enqueue", {
            method: "POST", body: JSON.stringify({ mode: "dry_run" })
          });
          showMessage($("workflows-message"), "Execution queued in dry-run mode. No provider was called.");
          await loadWorkflows();
        } catch (error) {
          showMessage($("workflows-message"), error.message);
          queue.disabled = false;
        }
      });
      footer.append(queue);
    }
    if (workflow.status === "pending_approval" && ["owner", "admin"].includes(activeUser?.role)) {
      for (const decision of ["approved", "rejected"]) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = decision === "approved" ? "small-button" : "secondary small-button";
        button.textContent = decision === "approved" ? "Approve plan" : "Reject";
        button.addEventListener("click", async () => {
          if (decision === "rejected" && !window.confirm("Reject this workflow plan? Its pending tasks will be cancelled.")) return;
          button.disabled = true;
          try {
            await api("/api/workflows/" + encodeURIComponent(workflow.id) + "/decision", {
              method: "POST", body: JSON.stringify({ decision })
            });
            showMessage($("workflows-message"), "Workflow " + decision + ". No AI execution was started.");
            await loadWorkflows();
          } catch (error) {
            showMessage($("workflows-message"), error.message);
            button.disabled = false;
          }
        });
        footer.append(button);
      }
    }
    card.append(header, detail, footer);
    list.append(card);
  }
}

function renderExecutionAnalytics(data) {
  const panel = $("execution-analytics");
  if (!panel) return;
  panel.replaceChildren();
  if (!data || activeUser?.role !== "owner") {
    panel.classList.add("hidden");
    return;
  }
  panel.classList.remove("hidden");
  const heading = document.createElement("h3");
  heading.textContent = "Execution analytics · Last " + Number(data.days || 30) + " days";
  const summary = data.summary || {};
  const total = Number(summary.total || 0);
  const completed = Number(summary.completed || 0);
  const failed = Number(summary.failed || 0);
  const successRate = total ? Math.round((completed / Math.max(1, completed + failed + Number(summary.cancelled || 0))) * 100) : 0;
  const metrics = document.createElement("p");
  metrics.className = "hint";
  metrics.textContent = total + " jobs · " + completed + " completed · " + failed + " failed · " + successRate + "% completion rate · Avg duration " + Number(summary.avgDurationMs || 0) + " ms";
  const retry = document.createElement("p");
  retry.className = "hint";
  retry.textContent = "Retries: " + Number(summary.retrySucceeded || 0) + " successful / " + Number(summary.retryTotal || 0) + " attempts" +
    (summary.retrySuccessRate === null ? "" : " · " + Number(summary.retrySuccessRate) + "% success");
  const scope = document.createElement("p");
  scope.className = "hint";
  scope.textContent = "Dry-run analytics only · Provider requests: 0 · Usage charged: No";
  panel.append(heading, metrics, retry, scope);

  const reportActions = document.createElement("div");
  reportActions.className = "execution-report-actions";
  const printButton = document.createElement("button");
  printButton.type = "button";
  printButton.className = "secondary";
  printButton.textContent = ["Print / Save PDF"].join("");
  printButton.addEventListener("click", () => window.print());
  reportActions.append(printButton);
  panel.append(reportActions);

  const previous = data.comparison || {};
  const previousTotal = Number(previous.total || 0);
  const previousCompleted = Number(previous.completed || 0);
  const previousFailed = Number(previous.failed || 0);
  const comparisonTitle = document.createElement("h4");
  comparisonTitle.textContent = ["Period comparison"].join("");
  const comparisonText = document.createElement("p");
  comparisonText.className = "hint";
  const delta = total - previousTotal;
  const deltaLabel = previousTotal ? (delta > 0 ? "+" : "") + delta : (total ? "+" + total : "0");
  const currentRate = total ? Math.round(completed / total * 100) : 0;
  const previousRate = previousTotal ? Math.round(previousCompleted / previousTotal * 100) : 0;
  comparisonText.textContent = ["Previous"].join("") + " " + Number(data.days || 30) + " " + ["days"].join("") + ": " +
    previousTotal + " " + ["jobs"].join("") + " · " + previousCompleted + " " + ["completed"].join("") + " · " +
    previousFailed + " " + ["failed"].join("") + ". " + ["Change"].join("") + ": " + deltaLabel +
    " " + ["jobs"].join("") + " · " + ["completion rate"].join("") + ": " + currentRate + "% vs " + previousRate + "%.";
  panel.append(comparisonTitle, comparisonText);

  const trend = Array.isArray(data.trend) ? data.trend : [];
  const chartTitle = document.createElement("h4");
  chartTitle.textContent = "Execution trend";
  panel.append(chartTitle);
  if (!trend.length) {
    const empty = document.createElement("p");
    empty.className = "hint";
    empty.textContent = "No history data for this period.";
    panel.append(empty);
  } else {
    const chart = document.createElement("div");
    chart.className = "execution-trend-chart";
    chart.setAttribute("role", "img");
    chart.setAttribute("aria-label", "Daily execution trend chart");
    const max = Math.max(1, ...trend.map(day => Number(day.total || 0)));
    for (const day of trend) {
      const item = document.createElement("div");
      item.className = "execution-trend-item";
      const label = document.createElement("span");
      label.className = "execution-trend-date";
      label.textContent = String(day.day || "").slice(5);
      const track = document.createElement("div");
      track.className = "execution-trend-track";
      const done = document.createElement("span");
      done.className = "execution-trend-completed";
      done.style.width = (Number(day.completed || 0) / max * 100) + "%";
      const bad = document.createElement("span");
      bad.className = "execution-trend-failed";
      bad.style.width = (Number(day.failed || 0) / max * 100) + "%";
      track.append(done, bad);
      const count = document.createElement("span");
      count.className = "execution-trend-count";
      count.textContent = String(day.total || 0);
      item.append(label, track, count);
      chart.append(item);
    }
    panel.append(chart);
    const legend = document.createElement("p");
    legend.className = "hint";
    legend.textContent = "Completed · Failed (bar lengths use daily total)";
    panel.append(legend);
  }

  const projects = Array.isArray(data.projects) ? data.projects : [];
  if (projects.length) {
    const title = document.createElement("h4");
    title.textContent = "Performance by project";
    panel.append(title);
    const maxProject = Math.max(1, ...projects.map(project => Number(project.total || 0)));
    for (const project of projects) {
      const row = document.createElement("div");
      row.className = "execution-project-chart-row";
      const name = document.createElement("strong");
      name.textContent = String(project.name || "Project");
      const count = document.createElement("span");
      count.className = "hint";
      count.textContent = Number(project.total || 0) + " jobs · " + Number(project.completed || 0) + " completed · " + Number(project.failed || 0) + " failed";
      const track = document.createElement("div");
      track.className = "execution-project-track";
      const bar = document.createElement("span");
      bar.style.width = (Number(project.total || 0) / maxProject * 100) + "%";
      track.append(bar);
      row.append(name, count, track);
      panel.append(row);
    }
  }

  const workflows = Array.isArray(data.workflows) ? data.workflows : [];
  const workflowTitle = document.createElement("h4");
  workflowTitle.textContent = ["Workflow performance"].join("");
  panel.append(workflowTitle);
  if (!workflows.length) {
    const empty = document.createElement("p");
    empty.className = "hint";
    empty.textContent = ["No workflow execution history for this period."].join("");
    panel.append(empty);
  } else {
    const table = document.createElement("div");
    table.className = "execution-workflow-breakdown";
    for (const workflow of workflows) {
      const row = document.createElement("div");
      row.className = "execution-workflow-row";
      const name = document.createElement("strong");
      name.textContent = String(workflow.name || "Workflow");
      const stats = document.createElement("span");
      stats.className = "hint";
      const count = Number(workflow.total || 0);
      const done = Number(workflow.completed || 0);
      const rate = count ? Math.round(done / count * 100) : 0;
      stats.textContent = count + " " + ["jobs"].join("") + " · " + done + " " + ["completed"].join("") +
        " · " + Number(workflow.failed || 0) + " " + ["failed"].join("") + " · " + rate + "% " + ["completion rate"].join("") +
        " · " + Number(workflow.avgDurationMs || 0) + " ms";
      row.append(name, stats);
      table.append(row);
    }
    panel.append(table);
  }
}

function renderExecutionQueue(executions, monitoring) {
  const list = $("execution-list");
  list.replaceChildren();
  $("execution-count").textContent = executions.length + (executions.length === 1 ? " job" : " jobs");
  const monitor = $("execution-monitoring");
  if (monitor) {
    monitor.replaceChildren();
    const summary = document.createElement("p");
    summary.className = "hint";
    const stats = monitoring || {};
    summary.textContent = `Queue: ${Number(stats.queued || 0)} queued · ${Number(stats.running || 0)} running · ${Number(stats.retryWaiting || 0)} retry waiting · ${Number(stats.retryDue || 0)} retries due · ${Number(stats.expiredLeases || 0)} expired leases`;
    monitor.append(summary);
    if (Number(stats.oldestQueuedSeconds || 0) > 0) {
      const oldest = document.createElement("p");
      oldest.className = "hint";
      const age = Number(stats.oldestQueuedSeconds);
      oldest.textContent = `Oldest queued job: ${age >= 3600 ? Math.floor(age / 3600) + "h" : age >= 60 ? Math.floor(age / 60) + "m" : age + "s"}`;
      monitor.append(oldest);
    }
  }
  if (!executions.length) {
    const empty = document.createElement("p");
    empty.className = "hint";
    empty.textContent = "No execution jobs yet.";
    list.append(empty);
    return;
  }
  for (const execution of executions) {
    const card = document.createElement("article");
    card.className = "workflow-item";
    const heading = document.createElement("div");
    heading.className = "workflow-item-heading";
    const identity = document.createElement("div");
    const title = document.createElement("strong");
    title.textContent = execution.workflow_name || "Workflow";
    const meta = document.createElement("span");
    meta.className = "provider-meta";
    meta.textContent = (execution.project_name || "Project") + " · " + execution.execution_mode;
    identity.append(title, meta);
    const status = document.createElement("span");
    status.className = "workflow-status status-" + execution.status;
    status.textContent = String(execution.status).replaceAll("_", " ");
    heading.append(identity, status);
    const footer = document.createElement("div");
    footer.className = "workflow-item-footer";
    const detail = document.createElement("span");
    detail.className = "hint";
    detail.textContent = execution.status === "completed"
      ? "Dry-run completed. No AI provider was called and no usage was charged."
      : "Dry-run preview only. Tasks are not actually executed.";
    footer.append(detail);
    if (activeUser?.role === "owner") {
      const logsButton = document.createElement("button");
      logsButton.type = "button";
      logsButton.className = "secondary small-button";
      logsButton.textContent = "View execution logs";
      logsButton.setAttribute("aria-expanded", "false");
      logsButton.addEventListener("click", async () => {
        let logPanel = card.querySelector(".execution-log-panel");
        if (logPanel && !logPanel.classList.contains("hidden")) {
          logPanel.classList.add("hidden");
          logsButton.textContent = "View execution logs";
          logsButton.setAttribute("aria-expanded", "false");
          return;
        }
        if (!logPanel) {
          logPanel = document.createElement("section");
          logPanel.className = "execution-log-panel";
          logPanel.setAttribute("aria-label", "Execution event logs");
          card.append(logPanel);
        }
        logPanel.classList.remove("hidden");
        logPanel.replaceChildren();
        const loading = document.createElement("p");
        loading.className = "hint";
        loading.textContent = "Loading execution logs…";
        logPanel.append(loading);
        logsButton.disabled = true;
        logsButton.textContent = "Loading logs…";
        logsButton.setAttribute("aria-expanded", "true");
        try {
          const result = await api("/api/executions/" + encodeURIComponent(execution.id) + "/logs");
          logPanel.replaceChildren();
          const exportDetails = document.createElement("button");
          exportDetails.type = "button";
          exportDetails.className = "secondary small-button";
          exportDetails.textContent = "Export execution details (CSV)";
          exportDetails.addEventListener("click", async () => {
            exportDetails.disabled = true;
            try {
              const response = await fetch("/api/executions/" + encodeURIComponent(execution.id) + "/export", { credentials: "same-origin" });
              if (!response.ok) {
                const data = await response.json().catch(() => ({}));
                throw new Error(data.error || "Execution detail export failed");
              }
              const blob = await response.blob();
              const url = URL.createObjectURL(blob);
              const link = document.createElement("a");
              link.href = url;
              link.download = "execution-details-" + String(execution.id).slice(0, 8) + ".csv";
              document.body.append(link);
              link.click();
              link.remove();
              setTimeout(() => URL.revokeObjectURL(url), 1000);
            } catch (error) {
              showMessage($("workflows-message"), error.message);
            } finally {
              exportDetails.disabled = false;
            }
          });
          logPanel.append(exportDetails);
          const attempts = Array.isArray(result.attempts) ? result.attempts : [];
          if (attempts.length) {
            const attemptsSection = document.createElement("section");
            attemptsSection.className = "execution-attempt-history";
            const attemptsTitle = document.createElement("h4");
            attemptsTitle.textContent = "Execution attempts";
            attemptsSection.append(attemptsTitle);
            for (const attempt of attempts) {
              const attemptRow = document.createElement("article");
              attemptRow.className = "execution-log-event";
              const attemptHeading = document.createElement("div");
              attemptHeading.className = "execution-log-heading";
              const attemptName = document.createElement("strong");
              attemptName.textContent = "Attempt #" + String(attempt.attempt_number || "");
              const attemptStatus = document.createElement("span");
              attemptStatus.className = "execution-log-level";
              attemptStatus.textContent = String(attempt.status || "unknown").replaceAll("_", " ");
              attemptHeading.append(attemptName, attemptStatus);
              attemptRow.append(attemptHeading);
              const attemptTime = document.createElement("p");
              attemptTime.className = "hint";
              const started = attempt.started_at ? String(attempt.started_at) : "—";
              const finished = attempt.finished_at ? String(attempt.finished_at) : "—";
              attemptTime.textContent = "Started: " + started + " · Finished: " + finished;
              attemptRow.append(attemptTime);
              if (attempt.duration_ms !== null && attempt.duration_ms !== undefined) {
                const duration = document.createElement("p");
                duration.className = "hint";
                duration.textContent = "Duration: " + Number(attempt.duration_ms) + " ms";
                attemptRow.append(duration);
              }
              if (attempt.error_json) {
                const errorDetails = document.createElement("details");
                const errorSummary = document.createElement("summary");
                errorSummary.textContent = "Attempt error";
                const errorText = document.createElement("pre");
                try { errorText.textContent = JSON.stringify(JSON.parse(attempt.error_json), null, 2); }
                catch (_) { errorText.textContent = String(attempt.error_json); }
                errorDetails.append(errorSummary, errorText);
                attemptRow.append(errorDetails);
              }
              attemptsSection.append(attemptRow);
            }
            logPanel.append(attemptsSection);
          }
          const steps = Array.isArray(result.steps) ? result.steps : [];
          const stepsSection = document.createElement("section");
          stepsSection.className = "execution-step-history";
          const stepsTitle = document.createElement("h4");
          stepsTitle.textContent = "Workflow step details";
          stepsSection.append(stepsTitle);
          if (!steps.length) {
            const emptySteps = document.createElement("p");
            emptySteps.className = "hint";
            emptySteps.textContent = "No workflow steps are attached to this execution.";
            stepsSection.append(emptySteps);
          }
          for (const step of steps) {
            const stepRow = document.createElement("article");
            stepRow.className = "execution-log-event";
            const stepHeading = document.createElement("div");
            stepHeading.className = "execution-log-heading";
            const stepName = document.createElement("strong");
            stepName.textContent = String(step.step_name || step.task_title || "Workflow step");
            const stepStatus = document.createElement("span");
            stepStatus.className = "execution-log-level";
            stepStatus.textContent = String(step.status || step.task_status || "unknown").replaceAll("_", " ");
            stepHeading.append(stepName, stepStatus);
            stepRow.append(stepHeading);
            if (step.task_title) {
              const taskTitle = document.createElement("p");
              taskTitle.className = "hint";
              taskTitle.textContent = "Task: " + String(step.task_title) + " · Task status: " + String(step.task_status || "unknown");
              stepRow.append(taskTitle);
            }
            if (Number(step.attempt || 0) > 0) {
              const attemptLabel = document.createElement("p");
              attemptLabel.className = "hint";
              attemptLabel.textContent = "Step attempts: " + Number(step.attempt);
              stepRow.append(attemptLabel);
            }
            for (const [label, value] of [["Step result", step.result_json], ["Step error", step.error_json], ["Task output", step.task_output_json]]) {
              if (!value) continue;
              const details = document.createElement("details");
              const summary = document.createElement("summary");
              summary.textContent = label;
              const content = document.createElement("pre");
              try { content.textContent = JSON.stringify(JSON.parse(value), null, 2); }
              catch (_) { content.textContent = String(value); }
              details.append(summary, content);
              stepRow.append(details);
            }
            stepsSection.append(stepRow);
          }
          logPanel.append(stepsSection);

          const events = Array.isArray(result.events) ? result.events : [];
          if (!events.length) {
            const empty = document.createElement("p");
            empty.className = "hint";
            empty.textContent = "No execution events have been recorded yet.";
            logPanel.append(empty);
          }
          for (const event of events) {
            const row = document.createElement("article");
            row.className = "execution-log-event level-" + (["info", "warning", "error"].includes(event.level) ? event.level : "info");
            const top = document.createElement("div");
            top.className = "execution-log-heading";
            const type = document.createElement("strong");
            type.textContent = String(event.event_type || "event").replaceAll(".", " · ");
            const level = document.createElement("span");
            level.className = "execution-log-level";
            level.textContent = event.level || "info";
            top.append(type, level);
            const message = document.createElement("p");
            message.textContent = event.message || "";
            const timestamp = document.createElement("time");
            timestamp.className = "hint";
            const date = new Date(String(event.created_at || "").replace(" ", "T") + (String(event.created_at || "").endsWith("Z") ? "" : "Z"));
            timestamp.dateTime = Number.isNaN(date.getTime()) ? "" : date.toISOString();
            timestamp.textContent = Number.isNaN(date.getTime()) ? String(event.created_at || "") : date.toLocaleString();
            row.append(top, message, timestamp);
            if (event.metadata_json) {
              const details = document.createElement("details");
              const summary = document.createElement("summary");
              summary.textContent = "Event metadata";
              const metadata = document.createElement("pre");
              try { metadata.textContent = JSON.stringify(JSON.parse(event.metadata_json), null, 2); }
              catch (_) { metadata.textContent = String(event.metadata_json); }
              details.append(summary, metadata);
              row.append(details);
            }
            logPanel.append(row);
          }
          logsButton.textContent = "Hide execution logs";
        } catch (error) {
          logPanel.replaceChildren();
          const failure = document.createElement("p");
          failure.className = "execution-log-error";
          failure.textContent = error.message || "Unable to load execution logs.";
          logPanel.append(failure);
          logsButton.textContent = "Retry execution logs";
        } finally {
          logsButton.disabled = false;
        }
      });
      footer.append(logsButton);
      const preflightButton = document.createElement("button");
      preflightButton.type = "button";
      preflightButton.className = "secondary small-button";
      preflightButton.textContent = "Check readiness";
      preflightButton.addEventListener("click", async () => {
        preflightButton.disabled = true;
        try {
          const result = await api("/api/executions/" + encodeURIComponent(execution.id) + "/preflight");
          let report = card.querySelector(".execution-preflight");
          if (!report) {
            report = document.createElement("div");
            report.className = "execution-preflight";
            card.append(report);
          }
          report.replaceChildren();
          const summary = document.createElement("p");
          summary.className = "hint";
          summary.textContent = result.summary;
          report.append(summary);
          for (const check of result.checks || []) {
            const line = document.createElement("p");
            line.className = "hint";
            line.textContent = (check.passed ? "✓ " : "• ") + check.detail;
            report.append(line);
          }
        } catch (error) {
          showMessage($("workflows-message"), error.message);
        } finally {
          preflightButton.disabled = false;
        }
      });
      footer.append(preflightButton);
    }
    if (execution.status === "failed" && activeUser?.role === "owner" &&
        Number(execution.last_attempt_retryable) === 1 &&
        Number(execution.attempt_count) < Number(execution.max_attempts)) {
      const retry = document.createElement("button");
      retry.type = "button";
      retry.className = "small-button";
      retry.textContent = "Retry failed job";
      retry.addEventListener("click", async () => {
        if (!window.confirm("Retry this failed execution job?")) return;
        retry.disabled = true;
        try {
          const result = await api("/api/executions/" + encodeURIComponent(execution.id) + "/retry", { method: "POST" });
          showMessage($("workflows-message"), "Execution retry queued. Attempt " + result.attemptNumber + " of " + result.maxAttempts + ".");
          await loadWorkflows();
        } catch (error) {
          showMessage($("workflows-message"), error.message);
          retry.disabled = false;
        }
      });
      footer.append(retry);
    }
    if (execution.status === "queued" && activeUser?.role === "owner") {
      const run = document.createElement("button");
      run.type = "button";
      run.className = "small-button";
      run.textContent = "Run dry-run";
      run.addEventListener("click", async () => {
        run.disabled = true;
        try {
          await api("/api/executions/" + encodeURIComponent(execution.id) + "/dry-run", { method: "POST" });
          showMessage($("workflows-message"), "Dry-run completed. No AI provider was called and no usage was charged.");
          await loadWorkflows();
        } catch (error) {
          showMessage($("workflows-message"), error.message);
          run.disabled = false;
        }
      });
      const cancel = document.createElement("button");
      cancel.type = "button";
      cancel.className = "secondary small-button";
      cancel.textContent = "Cancel job";
      cancel.addEventListener("click", async () => {
        if (!window.confirm("Cancel this queued execution job?")) return;
        cancel.disabled = true;
        try {
          await api("/api/executions/" + encodeURIComponent(execution.id) + "/cancel", { method: "POST" });
          showMessage($("workflows-message"), "Execution job cancelled.");
          await loadWorkflows();
        } catch (error) {
          showMessage($("workflows-message"), error.message);
          cancel.disabled = false;
        }
      });
      footer.append(run, cancel);
    }
    card.append(heading, footer);
    list.append(card);
  }
}

async function exportExecutionReport() {
  const params = new URLSearchParams({days:$("execution-days")?.value||"30",status:$("execution-status")?.value||"all"});
  const projectId=$("execution-project")?.value||"",q=$("execution-search")?.value.trim()||"";
  if(projectId)params.set("projectId",projectId);if(q)params.set("q",q);
  const response=await fetch("/api/executions/export?"+params.toString(),{credentials:"same-origin"});
  if(!response.ok){const data=await response.json().catch(()=>({}));throw new Error(data.error||"CSV export failed");}
  const blob=await response.blob(),url=URL.createObjectURL(blob),link=document.createElement("a");
  link.href=url;link.download="execution-report-"+params.get("days")+"d.csv";document.body.append(link);link.click();link.remove();URL.revokeObjectURL(url);
}
$("execution-export")?.addEventListener("click",async()=>{const button=$("execution-export");button.disabled=true;try{await exportExecutionReport();}catch(error){showMessage($("workflows-message"),error.message);}finally{button.disabled=activeUser?.role!=="owner";}});

async function loadExecutionQueue() {
  const days = $("execution-days")?.value || "30";
  const status = $("execution-status")?.value || "all";
  const projectId = $("execution-project")?.value || "";
  const q = $("execution-search")?.value.trim() || "";
  const params = new URLSearchParams({ days, status });
  if (projectId) params.set("projectId", projectId);
  if (q) params.set("q", q);
  const analyticsRequest = activeUser?.role === "owner"
    ? api("/api/executions/analytics?days=" + encodeURIComponent(days))
    : Promise.resolve(null);
  const [executionData, monitoringData, analyticsData] = await Promise.all([
    api("/api/executions?" + params.toString()),
    api("/api/executions/monitoring"),
    analyticsRequest
  ]);
  renderExecutionQueue(executionData.executions || [], monitoringData.monitoring || {});
  renderExecutionAnalytics(analyticsData);
}

$("execution-filters")?.addEventListener("submit", async event => {
  event.preventDefault();
  const button = $("execution-filter-apply");
  button.disabled = true;
  try { await loadExecutionQueue(); }
  catch (error) { showMessage($("workflows-message"), error.message); }
  finally { button.disabled = false; }
});
$("execution-filter-clear")?.addEventListener("click", async () => {
  $("execution-days").value = "30";
  $("execution-status").value = "all";
  $("execution-project").value = "";
  $("execution-search").value = "";
  try { await loadExecutionQueue(); }
  catch (error) { showMessage($("workflows-message"), error.message); }
});

async function loadWorkflows() {
  const [workflowData, projectData, agentData] = await Promise.all([
    api("/api/workflows"),
    api("/api/projects"),
    api("/api/agents")
  ]);
  renderWorkflows(workflowData.workflows || []);
  const projects = projectData.projects || [];
  const projectSelect = $("workflow-project");
  const selectedProject = projectSelect.value;
  projectSelect.replaceChildren();
  for (const project of projects) {
    if (project.status === "archived") continue;
    const option = document.createElement("option");
    option.value = project.id;
    option.textContent = project.name;
    projectSelect.append(option);
  }
  if (Array.from(projectSelect.options).some(option => option.value === selectedProject)) projectSelect.value = selectedProject;
  const executionProject = $("execution-project");
  const selectedExecutionProject = executionProject.value;
  executionProject.replaceChildren(new Option("All projects", ""));
  for (const project of projects) {
    if (project.status === "archived") continue;
    executionProject.append(new Option(project.name, project.id));
  }
  if (Array.from(executionProject.options).some(option => option.value === selectedExecutionProject)) executionProject.value = selectedExecutionProject;
  await loadExecutionQueue();
  window.workflowAgents = agentData.agents || [];
  const canCreate = ["owner", "admin", "developer"].includes(activeUser?.role);
  for (const control of $("workflow-form").querySelectorAll("input,textarea,select,button")) control.disabled = !canCreate;
  if (!canCreate) showMessage($("workflows-message"), "Read-only: your role cannot create workflow plans.");
}

$("open-workflows").addEventListener("click", async () => {
  $("dashboard").classList.remove("hidden");
  $("dashboard-home").classList.add("hidden");
  for (const id of ["provider-center", "projects-center", "agents-center", "usage-center"]) $(id).classList.add("hidden");
  $("workflows-center").classList.remove("hidden");
  showMessage($("workflows-message"), "Loading workflow plans…");
  try {
    await loadWorkflows();
    if (["owner", "admin", "developer"].includes(activeUser?.role)) {
      if (!$("workflow-step-editor").children.length) addWorkflowStepRow();
      showMessage($("workflows-message"), "Only the Owner can queue or run dry-run jobs. No AI provider is called.");
    }
  } catch (error) {
    showMessage($("workflows-message"), error.message);
  }
});

$("workflows-back").addEventListener("click", () => {
  $("workflows-center").classList.add("hidden");
  $("dashboard-home").classList.remove("hidden");
});

$("add-workflow-step").addEventListener("click", () => {
  if ($("workflow-step-editor").children.length >= 12) {
    showMessage($("workflows-message"), "A workflow can contain at most 12 steps.");
    return;
  }
  addWorkflowStepRow();
});

$("workflow-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const submit = $("create-workflow");
  submit.disabled = true;
  const steps = Array.from($("workflow-step-editor").children).map(row => ({
    title: row.querySelector("input").value,
    description: row.querySelector("textarea").value,
    agentId: row.querySelector("select").value || null
  }));
  try {
    await api("/api/workflows", {
      method: "POST",
      body: JSON.stringify({
        projectId: $("workflow-project").value,
        name: $("workflow-name").value,
        steps
      })
    });
    $("workflow-form").reset();
    $("workflow-step-editor").replaceChildren();
    addWorkflowStepRow();
    await loadWorkflows();
    showMessage($("workflows-message"), "Workflow submitted for Owner approval. Tasks are pending and no AI execution was started.");
  } catch (error) {
    showMessage($("workflows-message"), error.message);
  } finally {
    submit.disabled = !["owner", "admin", "developer"].includes(activeUser?.role);
  }
});


function renderSecurityCenter(data) {
  const members = $("security-members");
  members.replaceChildren();
  $("security-member-count").textContent = (data.members || []).length + " members";
  for (const member of data.members || []) {
    const card = document.createElement("article");
    card.className = "security-item";
    const heading = document.createElement("strong");
    heading.textContent = member.display_name || member.username;
    const meta = document.createElement("span");
    meta.className = "provider-meta";
    meta.textContent = "@" + member.username + " · " + member.role + " · " + member.status + " · " + Number(member.active_sessions || 0) + " active sessions";
    const actions = document.createElement("div");
    actions.className = "actions";
    const role = document.createElement("select");
    const roleOptions = activeUser?.role === "owner" ? ["owner","admin","developer","viewer"] : ["developer","viewer"];
    for (const value of roleOptions) {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = value[0].toUpperCase() + value.slice(1);
      role.append(option);
    }
    role.value = member.role;
    role.disabled = member.id === activeUser?.id || (!roleOptions.includes(member.role));
    role.addEventListener("change", async () => {
      role.disabled = true;
      try {
        await api("/api/security/members/" + encodeURIComponent(member.id), {
          method: "PATCH", body: JSON.stringify({ role: role.value })
        });
        showMessage($("security-message"), "Role updated.");
        await loadSecurityCenter();
      } catch (error) {
        showMessage($("security-message"), error.message);
        role.value = member.role;
        role.disabled = false;
      }
    });
    actions.append(role);
    if (member.id !== activeUser?.id) {
      const status = document.createElement("select");
      for (const value of ["active","suspended","disabled"]) {
        const option = document.createElement("option");
        option.value = value; option.textContent = value[0].toUpperCase()+value.slice(1); status.append(option);
      }
      status.value = member.status;
      status.addEventListener("change", async () => {
        status.disabled = true;
        try {
          await api("/api/security/members/" + encodeURIComponent(member.id), {
            method: "PATCH", body: JSON.stringify({ status: status.value })
          });
          showMessage($("security-message"), "Membership status updated. Sessions in this workspace are revoked when access is suspended or disabled.");
          await loadSecurityCenter();
        } catch (error) { showMessage($("security-message"), error.message); status.value = member.status; status.disabled = false; }
      });
      actions.append(status);
    }
    if (Number(member.active_sessions || 0) > 0) {
      const revoke = document.createElement("button");
      revoke.type = "button"; revoke.className = "secondary small-button"; revoke.textContent = "Revoke sessions";
      revoke.addEventListener("click", async () => {
        if (!window.confirm("Revoke every active session for @" + member.username + "?")) return;
        revoke.disabled = true;
        try {
          const result = await api("/api/security/members/" + encodeURIComponent(member.id) + "/revoke-sessions", { method:"POST", body:"{}" });
          showMessage($("security-message"), "Revoked " + Number(result.revoked || 0) + " session(s).");
          await loadSecurityCenter();
        } catch(error) { showMessage($("security-message"), error.message); revoke.disabled = false; }
      });
      actions.append(revoke);
    }
    card.append(heading, meta, actions);
    members.append(card);
  }

  const sessions = $("security-sessions");
  sessions.replaceChildren();
  for (const session of data.sessions || []) {
    const card = document.createElement("article"); card.className = "security-item";
    const heading = document.createElement("strong"); heading.textContent = session.username;
    const meta = document.createElement("span"); meta.className = "provider-meta";
    meta.textContent = session.role + " · started " + session.created_at + " · expires " + session.expires_at;
    card.append(heading, meta); sessions.append(card);
  }
  if (!(data.sessions || []).length) {
    const empty = document.createElement("p"); empty.className = "hint"; empty.textContent = "No active sessions."; sessions.append(empty);
  }

  const audit = $("security-audit");
  audit.replaceChildren();
  for (const entry of data.auditLogs || []) {
    const card = document.createElement("article"); card.className = "security-item";
    const heading = document.createElement("strong"); heading.textContent = entry.action;
    const meta = document.createElement("span"); meta.className = "provider-meta";
    meta.textContent = entry.outcome + " · " + entry.created_at + " · " + entry.actor_type;
    card.append(heading, meta); audit.append(card);
  }
  if (!(data.auditLogs || []).length) {
    const empty = document.createElement("p"); empty.className = "hint"; empty.textContent = "No audit events recorded yet."; audit.append(empty);
  }
}

async function loadAuditSearch() {
  const params=new URLSearchParams({days:$("audit-days")?.value||"30",source:$("audit-source")?.value||"all",level:$("audit-level")?.value||"all",outcome:$("audit-outcome")?.value||"all"});
  const action=$("audit-action")?.value.trim()||"",q=$("audit-search")?.value.trim()||"";
  if(action)params.set("action",action);if(q)params.set("q",q);
  const data=await api("/api/security/timeline?"+params.toString()),audit=$("security-audit");audit.replaceChildren();
  for(const entry of data.events||[]){
    const card=document.createElement("article");card.className="security-item timeline-item";
    const heading=document.createElement("strong");heading.textContent=entry.event_type||entry.message||"Event";
    const meta=document.createElement("span");meta.className="provider-meta";meta.textContent=[entry.source,entry.level,entry.outcome,entry.created_at,entry.actor_type].filter(Boolean).join(" · ");
    const detail=document.createElement("span");detail.className="provider-meta";detail.textContent=[entry.message,entry.project_name,entry.resource_type,entry.resource_id].filter(Boolean).join(" · ");
    card.append(heading,meta);if(detail.textContent)card.append(detail);audit.append(card);
  }
  if(!(data.events||[]).length){const empty=document.createElement("p");empty.className="hint";empty.textContent="No timeline events for these filters.";audit.append(empty);}
}
$("audit-filters")?.addEventListener("submit",async event=>{event.preventDefault();try{await loadAuditSearch();}catch(error){showMessage($("security-message"),error.message);}});
$("audit-filter-clear")?.addEventListener("click",async()=>{$("audit-days").value="30";$("audit-source").value="all";$("audit-level").value="all";$("audit-action").value="";$("audit-outcome").value="all";$("audit-search").value="";try{await loadAuditSearch();}catch(error){showMessage($("security-message"),error.message);}});

async function loadSecurityCenter() {
  const data = await api("/api/security");
  renderSecurityCenter(data);
  await loadAuditSearch();
  const canCreatePrivileged = activeUser?.role === "owner";
  for (const option of $("security-role").options) {
    option.disabled = ["admin","owner"].includes(option.value) && !canCreatePrivileged;
  }
}

$("open-security").addEventListener("click", async () => {
  $("dashboard-home").classList.add("hidden");
  for (const id of ["provider-center","projects-center","agents-center","usage-center","workflows-center"]) $(id).classList.add("hidden");
  $("security-center").classList.remove("hidden");
  showMessage($("security-message"), "Loading workspace security…");
  try { await loadSecurityCenter(); showMessage($("security-message"), "Workspace access controls loaded."); }
  catch (error) { showMessage($("security-message"), error.message); }
});

$("security-back").addEventListener("click", () => {
  $("security-center").classList.add("hidden");
  $("dashboard-home").classList.remove("hidden");
});

$("security-member-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const submit = $("security-create-member");
  submit.disabled = true;
  try {
    const result = await api("/api/security/members", {
      method: "POST",
      body: JSON.stringify({
        username: $("security-username").value,
        displayName: $("security-display").value,
        password: $("security-password").value,
        role: $("security-role").value
      })
    });
    $("security-member-form").reset();
    showMessage($("security-message"), "Created @" + result.member.username + ". Share the temporary password securely; it is not shown again.");
    await loadSecurityCenter();
  } catch (error) {
    showMessage($("security-message"), error.message);
  } finally {
    submit.disabled = !["owner","admin"].includes(activeUser?.role);
  }
});


let assistantConversationId = null;

function renderAssistantTaskPlan(plan) {
  const tasks = plan?.orchestration?.tasks;
  if (!Array.isArray(tasks) || !tasks.length) return null;
  const section = document.createElement("section");
  section.className = "assistant-task-plan";
  const heading = document.createElement("div");
  heading.className = "assistant-task-plan-heading";
  const title = document.createElement("strong");
  title.textContent = "Specialist workflow";
  const state = document.createElement("span");
  state.textContent = "Execution paused";
  heading.append(title, state);
  section.append(heading);
  const routing = plan?.unifiedRouting;
  if (routing && typeof routing.modality === "string") {
    const routePanel = document.createElement("div");
    routePanel.className = "assistant-routing-preview";
    const routeHeading = document.createElement("strong");
    routeHeading.textContent = "Unified AI routing";
    const routeMeta = document.createElement("p");
    routeMeta.className = "assistant-routing-meta";
    const modalityLabel = document.createElement("span");
    modalityLabel.textContent = "Requested modality:";
    const modalityValue = document.createElement("strong");
    modalityValue.textContent = String(routing.modality);
    const catalogCount = document.createElement("span");
    catalogCount.textContent = Number(routing.totalCatalogCandidates || 0) + " catalog models";
    routeMeta.append(modalityLabel, modalityValue, catalogCount);
    const routeState = document.createElement("span");
    routeState.className = "assistant-routing-state";
    routeState.textContent = "No enabled free model supports this modality.";
    routePanel.append(routeHeading, routeMeta, routeState);
    const candidates = Array.isArray(routing.catalogCandidates) ? routing.catalogCandidates : [];
    if (candidates.length) {
      const candidateTitle = document.createElement("p");
      candidateTitle.className = "assistant-routing-candidates-title";
      candidateTitle.textContent = "Catalog candidates";
      const candidateList = document.createElement("ul");
      candidateList.className = "assistant-routing-candidates";
      for (const candidate of candidates.slice(0, 3)) {
        const item = document.createElement("li");
        const name = document.createElement("strong");
        name.textContent = String(candidate.name || candidate.modelId || "Model");
        const providers = document.createElement("span");
        providers.textContent = (Array.isArray(candidate.providers) ? candidate.providers.join(", ") : "") + " · Catalog only · Disabled";
        item.append(name, providers);
        candidateList.append(item);
      }
      routePanel.append(candidateTitle, candidateList);
    }
    const routeNote = document.createElement("p");
    routeNote.className = "assistant-routing-note";
    routeNote.textContent = "Routing is a preview only. No provider calls or AI execution are allowed.";
    routePanel.append(routeNote);
    section.append(routePanel);
  }
  const collaboration = plan?.collaboration;
  if (collaboration && Array.isArray(collaboration.tasks)) {
    const panel = document.createElement("section"); panel.className = "assistant-collaboration-preview";
    const heading = document.createElement("strong"); heading.textContent = "Multi-AI collaboration";
    const state = document.createElement("span"); state.textContent = "Planning preview · execution locked";
    panel.append(heading,state);
    const summary = document.createElement("p");
    const routed = collaboration.tasks.filter(task => Array.isArray(task.candidateModelIds) && task.candidateModelIds.length).length;
    summary.textContent = String(collaboration.tasks.length)+" specialist tasks · "+String(routed)+" with eligible model routes · "+String(collaboration.workspace?.artifactCount||0)+" workspace artifacts";
    panel.append(summary);
    if(collaboration.qualityControl&&Array.isArray(collaboration.qualityControl.checks)){
      const title=document.createElement("strong");title.textContent="Quality control";const checks=document.createElement("ul");checks.className="assistant-collaboration-checks";
      for(const check of collaboration.qualityControl.checks){const item=document.createElement("li");item.textContent=(check.passed?"✓ ":"○ ")+String(check.label||check.id||"Review check");checks.append(item);}
      panel.append(title,checks);
    }
    const workspace=document.createElement("p");workspace.className="assistant-collaboration-workspace";workspace.textContent="Unified workspace: "+String(collaboration.workspace?.status||"empty")+". Final semantic review is still required.";panel.append(workspace);
    section.append(panel);
  }
  const list = document.createElement("ol");
  list.className = "assistant-task-list";
  for (const task of tasks) {
    const item = document.createElement("li");
    item.className = "assistant-task-item";
    const top = document.createElement("div");
    top.className = "assistant-task-item-top";
    const number = document.createElement("span");
    number.className = "assistant-task-number";
    number.textContent = "Step " + String(task.order);
    const specialist = document.createElement("strong");
    specialist.textContent = String(task.specialist || "Specialist");
    const status = document.createElement("span");
    status.className = "assistant-task-status";
    status.textContent = String(task.status || "blocked");
    top.append(number, specialist, status);
    const objective = document.createElement("p");
    objective.className = "assistant-task-objective";
    objective.textContent = String(task.objective || "");
    const deliverable = document.createElement("p");
    deliverable.className = "assistant-task-deliverable";
    deliverable.textContent = "Deliverable: " + String(task.deliverable || "");
    item.append(top, objective, deliverable);
    if (Array.isArray(task.dependsOn) && task.dependsOn.length) {
      const dependencies = document.createElement("p");
      dependencies.className = "assistant-task-dependencies";
      dependencies.textContent = "Depends on: " + task.dependsOn.length + " previous task(s)";
      item.append(dependencies);
    }
    list.append(item);
  }
  section.append(list);
  const note = document.createElement("p");
  note.className = "assistant-task-plan-note";
  note.textContent = "This is the saved execution plan, not completed AI work.";
  section.append(note);
  return section;
}

function renderAssistantMessages(messages) {
  const root = $("assistant-messages");
  root.replaceChildren();
  if (!messages.length) {
    const empty = document.createElement("div");
    empty.className = "assistant-empty";
    empty.textContent = "Start by describing a task you want completed.";
    root.append(empty);
    return;
  }
  for (const message of messages) {
    const item = document.createElement("article");
    item.className = "assistant-message assistant-message-" + (message.role === "user" ? "user" : "assistant");
    const role = document.createElement("strong");
    role.textContent = message.role === "user" ? "You" : "Unified AI Assistant";
    const content = document.createElement("p");
    content.textContent = message.content;
    item.append(role, content);
    if (message.role !== "user" && message.plan) {
      const taskPlan = renderAssistantTaskPlan(message.plan);
      if (taskPlan) item.append(taskPlan);
    }
    if (message.status === "blocked") {
      const state = document.createElement("span");
      state.className = "assistant-blocked-label";
      state.textContent = "Execution paused";
      item.append(state);
    }
    root.append(item);
  }
  root.scrollTop = root.scrollHeight;
}

async function loadAssistantConversations() {
  const data = await api("/api/assistant/conversations");
  const list = $("assistant-conversation-list");
  list.replaceChildren();
  for (const conversation of data.conversations || []) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "assistant-history-item" + (conversation.id === assistantConversationId ? " active" : "");
    button.textContent = conversation.title;
    button.addEventListener("click", async () => {
      assistantConversationId = conversation.id;
      await loadAssistantThread(conversation.id);
      await loadAssistantConversations();
    });
    list.append(button);
  }
  if (!list.children.length) {
    const empty = document.createElement("p");
    empty.className = "hint";
    empty.textContent = "No conversations yet.";
    list.append(empty);
  }
}

async function loadAssistantThread(conversationId) {
  const data = await api("/api/assistant/conversations/" + encodeURIComponent(conversationId) + "/messages");
  renderAssistantMessages(data.messages || []);
}

async function loadAssistant() {
  const data = await api("/api/assistant/conversations");
  const conversations = data.conversations || [];
  if (!assistantConversationId || !conversations.some(item => item.id === assistantConversationId)) {
    assistantConversationId = conversations[0]?.id || null;
  }
  if (assistantConversationId) await loadAssistantThread(assistantConversationId);
  else renderAssistantMessages([]);
  await loadAssistantConversations();
}

$("assistant-new").addEventListener("click", () => {
  assistantConversationId = null;
  renderAssistantMessages([]);
  $("assistant-input").focus();
  loadAssistantConversations().catch(error => showMessage($("assistant-message"), error.message));
});

$("assistant-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const input = $("assistant-input");
  const submit = $("assistant-send");
  const content = input.value.trim();
  if (!content) return;
  submit.disabled = true;
  showMessage($("assistant-message"), "Saving your request…");
  try {
    const result = await api("/api/assistant/messages", {
      method: "POST",
      body: JSON.stringify({ conversationId: assistantConversationId, content })
    });
    assistantConversationId = result.conversationId;
    input.value = "";
    const existing = await api("/api/assistant/conversations/" + encodeURIComponent(assistantConversationId) + "/messages");
    renderAssistantMessages(existing.messages || []);
    await loadAssistantConversations();
    showMessage($("assistant-message"), "Request saved. AI execution remains paused; no model was called.");
  } catch (error) {
    showMessage($("assistant-message"), error.message);
  } finally {
    submit.disabled = false;
    input.focus();
  }
});

initialize();
