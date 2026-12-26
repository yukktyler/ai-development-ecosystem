(() => {
  "use strict";
  const byId = (id) => document.getElementById(id);
  const dashboard = byId("dashboard");
  if (!dashboard || dashboard.dataset.newShell === "true") return;
  dashboard.dataset.newShell = "true";

  const iconPaths = {
    overview: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="5" rx="2"/><rect x="14" y="12" width="7" height="9" rx="2"/><rect x="3" y="13" width="7" height="8" rx="2"/>',
    assistant: '<path d="M12 3v3m0 12v3M3 12h3m12 0h3M5.64 5.64l2.12 2.12m8.48 8.48 2.12 2.12m0-12.72-2.12 2.12m-8.48 8.48-2.12 2.12"/><circle cx="12" cy="12" r="4"/>',
    models: '<path d="m12 2 9 5v10l-9 5-9-5V7z"/><path d="m3.5 7.5 8.5 5 8.5-5M12 22V12.5"/>',
    providers: '<circle cx="6" cy="6" r="3"/><circle cx="18" cy="6" r="3"/><circle cx="12" cy="18" r="3"/><path d="M8.5 7.5 10.5 15m5-7.5L13.5 15M9 6h6"/>',
    projects: '<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H10l2 2h6.5A2.5 2.5 0 0 1 21 9.5v8a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z"/>',
    agents: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c.6-3.2 3.2-5 7-5s6.4 1.8 7 5M4 8h2m12 0h2M12 2v2"/>',
    workflows: '<rect x="3" y="3" width="7" height="6" rx="2"/><rect x="14" y="15" width="7" height="6" rx="2"/><path d="M10 6h3a3 3 0 0 1 3 3v6M14 18h-3a3 3 0 0 1-3-3v-2"/>',
    security: '<path d="M12 2 20 5v6c0 5-3.4 8.5-8 11-4.6-2.5-8-6-8-11V5z"/><path d="m9 12 2 2 4-4"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.6a8 8 0 0 1-1.5.9l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.5-.9l-1.7.6-1.4-2.4 1.4-1.1a7 7 0 0 1 0-1.8l-1.4-1.1 1.4-2.4 1.7.6a8 8 0 0 1 1.5-.9l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.5.9l1.7-.6 1.4 2.4-1.4 1.1a7 7 0 0 1 0 1.8Z"/>'
  };
  const svg = (name) => '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">' + (iconPaths[name] || iconPaths.overview) + '</g></svg>';
  const navItems = [
    ["overview","Overview"],["assistant","AI Workspace"],["models","AI Models"],
    ["providers","Providers"],["projects","Code Workspace"],["agents","AI Teams"],
    ["workflows","Automation"],["security","Security"],["settings","Settings"]
  ];

  const sidebar = document.createElement("aside");
  sidebar.className = "workspace-sidebar";
  sidebar.setAttribute("aria-label", "Workspace navigation");
  sidebar.innerHTML = '<div class="sidebar-brand"><span class="sidebar-brand-mark">✦</span><span><strong>NEXUS AI</strong><small>DEVELOPMENT ECOSYSTEM</small></span></div><div class="sidebar-label">WORKSPACE</div><nav class="workspace-nav" aria-label="Main navigation">' +
    navItems.map(([page,label]) => '<button type="button" data-page="' + page + '"' + (page === "overview" ? ' aria-current="page"' : '') + '><span class="nav-icon">' + svg(page) + '</span><span>' + label + '</span></button>').join("") +
    '</nav><div class="sidebar-spacer"></div><div class="sidebar-user"><div class="avatar" id="workspace-avatar">AI</div><div class="sidebar-user-info"><strong id="workspace-user-name">Workspace Owner</strong></div></div>';

  const content = document.createElement("div");
  content.className = "workspace-content";
  const heading = document.createElement("header");
  heading.className = "workspace-page-heading";
  heading.innerHTML = '<div><div class="eyebrow">NEXUS AI · COMMAND CENTER</div><h2 id="workspace-page-title">Overview</h2><p id="workspace-page-description">Your unified command center for projects, models and AI teams.</p></div><div class="workspace-heading-status"><span class="workspace-live-dot"></span><span>Private workspace</span></div>';
  content.append(heading);

  const originalChildren = [...dashboard.childNodes];
  dashboard.append(sidebar, content);
  for (const node of originalChildren) {
    if (node.nodeType === Node.ELEMENT_NODE && node.matches(".workspace-sidebar,.workspace-content")) continue;
    content.append(node);
  }
  const foundation = byId("foundation");
  const foot = document.querySelector("main > .foot");
  if (foundation) content.append(foundation);
  if (foot) content.append(foot);

  const identitySlot = sidebar.querySelector(".sidebar-user-info");
  if (byId("user-handle")) identitySlot.append(byId("user-handle"));
  if (byId("logout")) sidebar.querySelector(".sidebar-user").append(byId("logout"));

  const topbarTools = document.querySelector(".topbar-tools");
  if (topbarTools && !byId("theme-toggle")) {
    const themeButton = document.createElement("button");
    themeButton.id = "theme-toggle";
    themeButton.className = "theme-toggle";
    themeButton.type = "button";
    themeButton.setAttribute("aria-label", "Switch appearance");
    themeButton.innerHTML = '<span class="theme-toggle-icon">' + svg("settings") + '</span><span class="theme-toggle-label">Appearance</span>';
    topbarTools.prepend(themeButton);
    const savedTheme = (() => { try { return localStorage.getItem("aide-theme"); } catch (_) { return ""; } })();
    document.documentElement.dataset.theme = savedTheme === "light" ? "light" : "dark";
    themeButton.addEventListener("click", () => {
      const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
      document.documentElement.dataset.theme = next;
      try { localStorage.setItem("aide-theme", next); } catch (_) {}
      themeButton.setAttribute("aria-label", next === "light" ? "Switch to dark appearance" : "Switch to light appearance");
    });
  }

  const pages = {
    overview: ["Overview", "Your unified command center for projects, models and AI teams."],
    assistant: ["AI Workspace", "Describe an outcome and manage your conversations with the unified assistant."],
    models: ["AI Models", "Explore the unified public model catalog. Catalog entries are informational until separately approved."],
    providers: ["Providers", "Manage provider information and encrypted credentials in this workspace."],
    projects: ["Code Workspace", "Organize your software projects and repository connections."],
    agents: ["AI Teams", "Manage specialist profiles and departments for your AI team."],
    workflows: ["Automation", "Design and monitor task plans with approval and execution safeguards."],
    security: ["Security", "Manage workspace members, sessions, permissions and audit history."],
    settings: ["Settings", "Control execution policy, approval requirements and budget limits."]
  };
  const nav = [...sidebar.querySelectorAll("[data-page]")];
  const pageSections = ["provider-center","projects-center","agents-center","workflows-center","security-center","usage-center"];
  const hideSections = () => pageSections.forEach((id) => byId(id)?.classList.add("hidden"));
  const showHome = () => { hideSections(); byId("dashboard-home")?.classList.remove("hidden"); };
  const setActive = (page) => {
    nav.forEach((button) => button.dataset.page === page ? button.setAttribute("aria-current", "page") : button.removeAttribute("aria-current"));
    const [title, description] = pages[page] || pages.overview;
    byId("workspace-page-title").textContent = title;
    byId("workspace-page-description").textContent = description;
  };
  const clickLegacy = (id) => {
    const button = byId(id);
    if (button && !button.disabled && !button.hidden) button.click();
  };
  const openPage = (page) => {
    setActive(page);
    if (page === "overview" || page === "assistant") {
      showHome();
      if (page === "assistant") {
        byId("assistant-workspace")?.scrollIntoView({ behavior: "smooth", block: "start" });
        byId("assistant-input")?.focus({ preventScroll: true });
      } else window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    const actions = {
      models: ["open-providers", "model-explorer"],
      providers: ["open-providers", "provider-list"],
      projects: ["open-projects", "projects-center"],
      agents: ["open-agents", "agents-center"],
      workflows: ["open-workflows", "workflows-center"],
      security: ["open-security", "security-center"],
      settings: ["open-usage", "usage-center"]
    };
    const action = actions[page];
    if (!action) return;
    if (page === "security" && byId("open-security")?.hidden) { openPage("overview"); return; }
    clickLegacy(action[0]);
    window.setTimeout(() => {
      const target = byId(action[1]);
      if (target && !target.classList.contains("hidden")) target.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 80);
  };
  nav.forEach((button) => button.addEventListener("click", () => openPage(button.dataset.page)));

  const commandOverview = document.createElement("section");
  commandOverview.className = "command-overview";
  commandOverview.setAttribute("aria-label", "AI command center overview");
  commandOverview.innerHTML = '<div class="command-overview-top"><div><div class="eyebrow">INTELLIGENCE AT A GLANCE</div><h2>Welcome back to your command center</h2><p>One workspace for your AI models, specialist teams, projects and workflows.</p></div><button type="button" class="command-create-button" data-command-page="assistant">' + svg("assistant") + '<span>Start with AI</span></button></div>' +
    '<div class="command-metrics"><article class="command-metric"><span class="metric-icon metric-purple">' + svg("models") + '</span><span class="metric-label">Public AI models</span><strong>272</strong><small>Catalog records · informational</small></article>' +
    '<article class="command-metric"><span class="metric-icon metric-blue">' + svg("providers") + '</span><span class="metric-label">AI providers</span><strong>36</strong><small>Public catalog coverage</small></article>' +
    '<article class="command-metric"><span class="metric-icon metric-green">' + svg("security") + '</span><span class="metric-label">AI execution</span><strong>Paused</strong><small>Safety gate is active</small></article>' +
    '<article class="command-metric"><span class="metric-icon metric-amber">' + svg("settings") + '</span><span class="metric-label">Paid fallback</span><strong>Disabled</strong><small>Free-first policy</small></article></div>' +
    '<div class="command-section-heading"><div><h3>Workspace modules</h3><p>Open a workspace to continue your work.</p></div><span class="command-section-tag">OWNER CONTROL</span></div>' +
    '<div class="command-module-grid">' +
    '<button type="button" data-command-page="assistant"><span class="module-icon">' + svg("assistant") + '</span><span><strong>AI Workspace</strong><small>Plan and coordinate tasks</small></span><span class="module-arrow">↗</span></button>' +
    '<button type="button" data-command-page="models"><span class="module-icon">' + svg("models") + '</span><span><strong>Model Intelligence</strong><small>Explore the model registry</small></span><span class="module-arrow">↗</span></button>' +
    '<button type="button" data-command-page="agents"><span class="module-icon">' + svg("agents") + '</span><span><strong>AI Teams</strong><small>Manage specialist profiles</small></span><span class="module-arrow">↗</span></button>' +
    '<button type="button" data-command-page="projects"><span class="module-icon">' + svg("projects") + '</span><span><strong>Code Workspace</strong><small>Manage projects and repos</small></span><span class="module-arrow">↗</span></button>' +
    '<button type="button" data-command-page="workflows"><span class="module-icon">' + svg("workflows") + '</span><span><strong>Automation</strong><small>Design approval-first flows</small></span><span class="module-arrow">↗</span></button>' +
    '<button type="button" data-command-page="security"><span class="module-icon">' + svg("security") + '</span><span><strong>Security Center</strong><small>Roles, sessions and audit</small></span><span class="module-arrow">↗</span></button>' +
    '</div>';
  const home = byId("dashboard-home");
  if (home) home.insertBefore(commandOverview, byId("assistant-workspace"));
  commandOverview.querySelectorAll("[data-command-page]").forEach((button) => button.addEventListener("click", () => openPage(button.dataset.commandPage)));

  const legacyPageButtons = {
    "open-providers": "providers", "open-projects": "projects", "open-agents": "agents",
    "open-workflows": "workflows", "open-security": "security", "open-usage": "settings"
  };
  Object.entries(legacyPageButtons).forEach(([id, page]) => byId(id)?.addEventListener("click", () => setActive(page)));
  ["provider-back","projects-back","agents-back","workflows-back","security-back","usage-back"].forEach((id) => byId(id)?.addEventListener("click", () => { showHome(); setActive("overview"); }));

  const welcome = byId("welcome");
  const updateIdentity = () => {
    const name = welcome?.textContent?.replace(/^Welcome,\s*/i, "").trim() || "Workspace Owner";
    byId("workspace-user-name").textContent = name;
    byId("workspace-avatar").textContent = name.split(/\s+/).slice(0,2).map(part => part[0]).join("").toUpperCase();
  };
  updateIdentity();
  if (welcome) new MutationObserver(updateIdentity).observe(welcome, { childList: true, characterData: true, subtree: true });
  const securityNav = nav.find(button => button.dataset.page === "security");
  const syncSecurityAccess = () => {
    if (securityNav) securityNav.hidden = byId("open-security")?.hidden === true;
    commandOverview.querySelectorAll('[data-command-page="security"]').forEach((button) => { button.hidden = byId("open-security")?.hidden === true; });
  };
  syncSecurityAccess();
  if (byId("open-security")) new MutationObserver(syncSecurityAccess).observe(byId("open-security"), { attributes: true, attributeFilter: ["hidden"] });
  const topbar = document.querySelector(".topbar");
  if (topbar) topbar.setAttribute("aria-label", "Application header");
  document.documentElement.classList.add("ecosystem-redesign");
})();