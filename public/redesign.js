(() => {
  "use strict";
  const byId = (id) => document.getElementById(id);
  const dashboard = byId("dashboard");
  if (!dashboard || dashboard.dataset.newShell === "true") return;
  dashboard.dataset.newShell = "true";
  const sidebar = document.createElement("aside");
  sidebar.className = "workspace-sidebar";
  sidebar.setAttribute("aria-label", "Workspace navigation");
  sidebar.innerHTML = `
    <div class="sidebar-label">Workspace</div>
    <nav class="workspace-nav" aria-label="Main navigation">
      <button type="button" data-page="overview" aria-current="page"><span class="nav-icon">⌂</span><span>Overview</span></button>
      <button type="button" data-page="assistant"><span class="nav-icon">✧</span><span>AI Workspace</span></button>
      <button type="button" data-page="models"><span class="nav-icon">◈</span><span>AI Models</span></button>
      <button type="button" data-page="providers"><span class="nav-icon">⌘</span><span>Providers</span></button>
      <button type="button" data-page="projects"><span class="nav-icon">▣</span><span>Projects</span></button>
      <button type="button" data-page="agents"><span class="nav-icon">✳</span><span>AI Agents</span></button>
      <button type="button" data-page="workflows"><span class="nav-icon">⇄</span><span>Tasks & Flows</span></button>
      <button type="button" data-page="security"><span class="nav-icon">◇</span><span>Security</span></button>
      <button type="button" data-page="settings"><span class="nav-icon">⚙</span><span>Settings</span></button>
    </nav>
    <div class="sidebar-spacer"></div>
    <div class="sidebar-user">
      <div class="avatar" id="workspace-avatar">AI</div>
      <div class="sidebar-user-info"><strong id="workspace-user-name">Workspace Owner</strong></div>
    </div>`;
  const content = document.createElement("div");
  content.className = "workspace-content";
  const heading = document.createElement("header");
  heading.className = "workspace-page-heading";
  heading.innerHTML = '<div><div class="eyebrow">AI Development Ecosystem</div><h2 id="workspace-page-title">Overview</h2><p id="workspace-page-description">Your unified command center for projects, models and AI teams.</p></div>';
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

  const pages = {
    overview: ["Overview", "Your unified command center for projects, models and AI teams."],
    assistant: ["AI Workspace", "Describe an outcome and manage your conversations with the unified assistant."],
    models: ["AI Models", "Explore the unified public model catalog. Catalog entries are informational until separately approved."],
    providers: ["Provider Center", "Manage provider information and encrypted credentials in this workspace."],
    projects: ["Projects", "Organize your software projects and repository connections."],
    agents: ["AI Agents", "Manage specialist profiles and departments for your AI team."],
    workflows: ["Tasks & Workflows", "Design and monitor task plans with approval and execution safeguards."],
    security: ["Security Center", "Manage workspace members, sessions, permissions and audit history."],
    settings: ["Settings & Usage", "Control execution policy, approval requirements and budget limits."]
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
  const legacyPageButtons = {
    "open-providers": "providers", "open-projects": "projects", "open-agents": "agents",
    "open-workflows": "workflows", "open-security": "security", "open-usage": "settings"
  };
  Object.entries(legacyPageButtons).forEach(([id, page]) => byId(id)?.addEventListener("click", () => setActive(page)));
  ["provider-back","projects-back","agents-back","workflows-back","security-back","usage-back"].forEach((id) => byId(id)?.addEventListener("click", () => setActive("overview")));


  const welcome = byId("welcome");
  const updateIdentity = () => {
    const name = welcome?.textContent?.replace(/^Welcome,\s*/i, "").trim() || "Workspace Owner";
    byId("workspace-user-name").textContent = name;
    byId("workspace-avatar").textContent = name.split(/\s+/).slice(0,2).map(part => part[0]).join("").toUpperCase();
  };
  updateIdentity();
  if (welcome) new MutationObserver(updateIdentity).observe(welcome, { childList: true, characterData: true, subtree: true });
  const securityNav = nav.find(button => button.dataset.page === "security");
  const syncSecurityAccess = () => { if (securityNav) securityNav.hidden = byId("open-security")?.hidden === true; };
  syncSecurityAccess();
  if (byId("open-security")) new MutationObserver(syncSecurityAccess).observe(byId("open-security"), { attributes: true, attributeFilter: ["hidden"] });
  const topbar = document.querySelector(".topbar");
  if (topbar) topbar.setAttribute("aria-label", "Application header");
  document.documentElement.classList.add("ecosystem-redesign");
})();
