const $ = (id) => document.getElementById(id);
const loginPanel = $("login-panel");
const setupPanel = $("setup-panel");
const dashboard = $("dashboard");
const authMessage = $("auth-message");
const setupMessage = $("setup-message");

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
  loginPanel.classList.add("hidden");
  setupPanel.classList.add("hidden");
  dashboard.classList.remove("hidden");
  $("hero").classList.add("hidden");
  $("foundation").classList.add("hidden");
  $("welcome").textContent = `Welcome, ${user.display_name || user.username}`;
  $("user-handle").textContent = `@${user.username}`;
}

function showLogin() {
  dashboard.classList.add("hidden");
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

initialize();
