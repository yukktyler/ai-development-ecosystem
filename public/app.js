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
  $("hero").classList.add("hidden");
  $("foundation").classList.add("hidden");
  $("welcome").textContent = `Welcome, ${user.display_name || user.username}`;
  $("user-handle").textContent = `@${user.username}`;
}

function showLogin() {
  dashboard.classList.add("hidden");
  $("provider-center").classList.add("hidden");
  $("usage-center").classList.add("hidden");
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
        password: $("login-password").value
      })
    });
    $("login-password").value = "";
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
  $("provider-center").classList.remove("hidden");
  showMessage($("provider-message"), "Loading providers…");
  try {
    await loadProviderCenter();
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
  for (const id of ["allow-ai-execution","allow-paid-models","require-approval","monthly-budget","daily-budget","max-concurrent-runs","max-tokens-per-request"]) {
    $(id).disabled = !isOwner;
  }
  $("save-usage-policy").disabled = !isOwner;
  if (!isOwner) showMessage($("usage-message"), "Read-only: only the Owner can change AI execution and budget policy.");
}

$("open-usage").addEventListener("click", async () => {
  $("dashboard").classList.remove("hidden");
  $("dashboard-home").classList.add("hidden");
  $("provider-center").classList.add("hidden");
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

initialize();
