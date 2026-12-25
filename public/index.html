<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <meta name="theme-color" content="#0b1020" />
    <meta name="description" content="AI Development Ecosystem — autonomous multi-agent software engineering." />
    <link rel="manifest" href="/manifest.webmanifest" />
    <link rel="stylesheet" href="/styles.css" />
    <title>AI Development Ecosystem</title>
    <script src="/i18n.js" defer></script>
    <script src="/app.js" defer></script>
  </head>
  <body>
    <main>
      <header class="topbar">
        <div class="brand"><div class="brand-mark">AI</div><span>Development Ecosystem</span></div>
        <div class="topbar-tools"><label class="language-control" for="language-select"><span data-i18n="Language">Language</span><select id="language-select" aria-label="Select interface language"><option value="en">English</option><option value="km">ខ្មែរ</option><option value="zh">简体中文</option></select></label><div class="status"><span class="dot"></span><span id="system-status" data-i18n="Secure workspace">Secure workspace</span></div></div>
      </header>

      <section id="hero">
        <div class="eyebrow">Autonomous software engineering platform</div>
        <h1>Build with an<br/>AI team.</h1>
        <p>A secure workspace for planning, building, testing, and deploying software with coordinated AI agents. Your projects, credentials, and approvals stay under your control.</p>
      </section>

      <section id="login-panel" class="panel hidden" aria-labelledby="login-title">
        <div class="eyebrow">Owner access</div>
        <h2 id="login-title">Sign in to your workspace</h2>
        <p>Use your Owner username and password.</p>
        <form id="login-form">
          <div class="field"><label for="login-username">Username</label><input id="login-username" name="username" autocomplete="username" minlength="3" maxlength="32" required /></div>
          <div class="field"><label for="login-password">Password</label><input id="login-password" name="password" type="password" autocomplete="current-password" required /></div>
          <div class="actions"><button type="submit">Sign in</button></div>
          <div id="auth-message" class="message" role="status" aria-live="polite"></div>
        </form>
      </section>

      <section id="setup-panel" class="panel hidden" aria-labelledby="setup-title">
        <div class="eyebrow">First-time setup</div>
        <h2 id="setup-title">Create the first Owner</h2>
        <p id="setup-note">Owner bootstrap can only be completed once, using the private Worker secret.</p>
        <form id="setup-form">
          <div class="field"><label for="bootstrap-key">Private bootstrap key</label><input id="bootstrap-key" type="password" autocomplete="off" required /></div>
          <div class="auth-grid">
            <div class="field"><label for="setup-username">Owner username</label><input id="setup-username" autocomplete="username" minlength="3" maxlength="32" pattern="[A-Za-z0-9_]{3,32}" required /></div>
            <div class="field"><label for="setup-display">Display name</label><input id="setup-display" maxlength="80" autocomplete="name" /></div>
          </div>
          <div class="field"><label for="setup-password">Strong password (12–128 characters)</label><input id="setup-password" type="password" minlength="12" maxlength="128" autocomplete="new-password" required /></div>
          <div class="field"><label for="setup-organization">Workspace name</label><input id="setup-organization" maxlength="100" value="My Workspace" required /></div>
          <div class="actions"><button type="submit">Create Owner workspace</button></div>
          <div id="setup-message" class="message" role="status" aria-live="polite"></div>
          <p class="hint">The bootstrap key is never stored in the browser after submission. This setup closes automatically after the first Owner is created.</p>
        </form>
      </section>

      <section id="dashboard" class="hidden">
        <div id="dashboard-home">
        <div class="panel">
          <div class="eyebrow">Owner control center</div>
          <h2 id="welcome">Welcome</h2>
          <p id="user-handle"></p>
          <div class="actions"><button id="logout" class="secondary" type="button">Sign out</button></div>
        </div>
        <div class="grid" aria-label="Workspace modules">
          <article><h3>AI Provider Center</h3><p>Manage supported AI providers and encrypted credentials. No provider calls run until you choose a model and approve usage.</p><div class="actions"><button id="open-providers" type="button">Open Provider Center</button></div></article>
          <article><h3>Projects & Code</h3><p>Create workspaces, link repositories, and track tasks, artifacts, and workflow runs.</p><div class="actions"><button id="open-projects" type="button">Open Projects</button></div></article>
          <article><h3>Agent Departments</h3><p>Manage organization-scoped agent profiles across research, architecture, coding, QA, security, and deployment. Profiles do not execute AI.</p><div class="actions"><button id="open-agents" type="button">Open Agent Departments</button></div></article>
          <article><h3>Autonomous Workflows</h3><p>Design task plans, assign agents, and require Owner approval before any future execution.</p><div class="actions"><button id="open-workflows" type="button">Open Workflows</button></div></article>
          <article><h3>Security & Access</h3><p>Manage organization members, account roles, active sessions, and audit history with server-side permission checks.</p><div class="actions"><button id="open-security" type="button">Open Security Center</button></div></article>
          <article><h3>Usage & Budget</h3><p>Set default-deny AI execution, approvals, and monthly/daily spending limits.</p><div class="actions"><button id="open-usage" type="button">Open Usage & Budget</button></div></article>
        </div>
        <section id="provider-center" class="panel hidden" aria-labelledby="provider-center-title">
          <div class="provider-heading">
            <div>
              <div class="eyebrow">Phase 2 · Provider Center</div>
              <h2 id="provider-center-title">AI Provider Center</h2>
              <p>Store provider credentials encrypted inside your workspace. Keys are never returned to the browser after saving and are not tested or used automatically.</p>
            </div>
            <button id="provider-back" class="secondary" type="button">Back</button>
          </div>
          <div id="provider-message" class="message" role="status" aria-live="polite"></div>
          <div class="provider-layout">
            <div>
              <h3>Supported providers</h3>
              <div id="provider-list" class="provider-list"></div>
              <h3 class="subheading">Saved credentials</h3>
              <div id="credential-list" class="credential-list"></div>
            </div>
            <div class="provider-form-panel">
              <h3>Save a provider key</h3>
              <form id="provider-form">
                <div class="field">
                  <label for="provider-select">Provider</label>
                  <select id="provider-select" required></select>
                </div>
                <div class="field">
                  <label for="provider-label">Credential label</label>
                  <input id="provider-label" maxlength="80" value="Primary" required />
                </div>
                <div class="field">
                  <label for="provider-api-key">API key</label>
                  <input id="provider-api-key" type="password" autocomplete="off" minlength="8" maxlength="4096" required />
                </div>
                <div id="provider-endpoint-field" class="field hidden">
                  <label for="provider-api-base">Custom HTTPS endpoint</label>
                  <input id="provider-api-base" type="url" inputmode="url" placeholder="https://your-resource.example.com" />
                </div>
                <p id="provider-form-note" class="hint">Keys are encrypted with AES-256-GCM before being stored in D1. No model requests are made when saving.</p>
                <div class="actions"><button id="save-provider-key" type="submit">Encrypt and save key</button></div>
              </form>
            </div>
          </div>
        </section>
        </div>
        <section id="projects-center" class="panel hidden" aria-labelledby="projects-center-title">
          <div class="provider-heading">
            <div>
              <div class="eyebrow">Workspace · Projects & Code</div>
              <h2 id="projects-center-title">Projects & Code</h2>
              <p>Organize projects and repository links. Project records are private to your organization by default.</p>
            </div>
            <button id="projects-back" class="secondary" type="button">Back</button>
          </div>
          <div id="projects-message" class="message" role="status" aria-live="polite"></div>
          <div class="project-layout">
            <div class="project-list-panel">
              <div class="section-heading"><h3>Your projects</h3><span id="project-count" class="hint">0 projects</span></div>
              <div id="project-list" class="project-list"></div>
            </div>
            <div class="provider-form-panel">
              <h3>Create a project</h3>
              <form id="project-form">
                <div class="field"><label for="project-name">Project name</label><input id="project-name" maxlength="100" required /></div>
                <div class="field"><label for="project-description">Description</label><textarea id="project-description" rows="3" maxlength="2000"></textarea></div>
                <div class="policy-grid">
                  <div class="field"><label for="project-type">Project type</label><select id="project-type"><option value="website">Website</option><option value="api">API / Backend</option><option value="mobile_app">Mobile app</option><option value="desktop_app">Desktop app</option><option value="ai_agent">AI agent</option><option value="automation">Automation</option><option value="other">Other</option></select></div>
                  <div class="field"><label for="project-language">Default language</label><select id="project-language"><option value="en">English</option><option value="km">Khmer</option><option value="zh">Chinese</option></select></div>
                </div>
                <div class="field"><label for="project-repository">Repository URL (optional)</label><input id="project-repository" type="url" inputmode="url" placeholder="https://github.com/owner/repository" /></div>
                <div class="policy-grid">
                  <div class="field"><label for="project-branch">Default branch</label><input id="project-branch" value="main" maxlength="120" required /></div>
                  <div class="field"><label>Visibility</label><p class="hint">Private · organization only</p></div>
                </div>
                <p class="hint">No repository is cloned and no external GitHub API is called when creating a project.</p>
                <div class="actions"><button id="create-project" type="submit">Create project</button></div>
              </form>
            </div>
          </div>
        </section>
        <section id="agents-center" class="panel hidden" aria-labelledby="agents-center-title">
          <div class="provider-heading">
            <div>
              <div class="eyebrow">Teams · Agent Departments</div>
              <h2 id="agents-center-title">Agent Departments</h2>
              <p>Create and organize agent profiles for your organization. These are configuration records only; no AI model is called and no task is executed.</p>
            </div>
            <button id="agents-back" class="secondary" type="button">Back</button>
          </div>
          <div id="agents-message" class="message" role="status" aria-live="polite"></div>
          <div class="agent-layout">
            <div>
              <div class="section-heading"><h3>Your agent team</h3><span id="agent-count" class="hint">0 agents</span></div>
              <div id="agent-list" class="agent-list"></div>
            </div>
            <div class="provider-form-panel">
              <h3>Create an agent profile</h3>
              <form id="agent-form">
                <div class="field"><label for="agent-name">Agent name</label><input id="agent-name" maxlength="80" required /></div>
                <div class="field"><label for="agent-department">Department</label><select id="agent-department"><option value="research">Research</option><option value="architecture">Architecture</option><option value="coding">Coding</option><option value="qa">Quality Assurance</option><option value="security">Security</option><option value="deployment">Deployment</option><option value="product">Product</option><option value="documentation">Documentation</option></select></div>
                <div class="field"><label for="agent-description">Role description</label><textarea id="agent-description" rows="4" maxlength="1000" placeholder="Describe this agent's responsibilities and boundaries."></textarea></div>
                <p class="hint">New profiles start idle. Activation only changes profile status; it does not run an AI model.</p>
                <div class="actions"><button id="create-agent" type="submit">Create agent profile</button></div>
              </form>
            </div>
          </div>
        </section>

        <section id="workflows-center" class="panel hidden" aria-labelledby="workflows-center-title">
          <div class="provider-heading">
            <div>
              <div class="eyebrow">Automation · Approval-first</div>
              <h2 id="workflows-center-title">Autonomous Workflows</h2>
              <p>Design task sequences, assign your agents, and submit the plan for Owner approval. Approval records the decision only; it never starts AI execution.</p>
            </div>
            <button id="workflows-back" class="secondary" type="button">Back</button>
          </div>
          <div id="workflows-message" class="message" role="status" aria-live="polite"></div>
          <section aria-labelledby="execution-queue-title">
            <div class="section-heading"><h3 id="execution-queue-title">Execution queue</h3><span id="execution-count" class="hint">0 jobs</span></div>
            <p class="hint">Dry-run preview only: tasks are not actually executed and no provider is called.</p>
            <p class="hint">Owner-only preflight checks approval, provider connection, model catalog, budget and concurrency. Live execution remains disabled.</p>
            <form id="execution-filters" class="execution-filters" role="search">
              <div class="field"><label for="execution-days">History period</label><select id="execution-days"><option value="7">Last 7 days</option><option value="30" selected>Last 30 days</option><option value="90">Last 90 days</option></select></div>
              <div class="field"><label for="execution-status">Status</label><select id="execution-status"><option value="all">All statuses</option><option value="queued">Queued</option><option value="running">Running</option><option value="completed">Completed</option><option value="failed">Failed</option><option value="cancelled">Cancelled</option></select></div>
              <div class="field"><label for="execution-project">Project</label><select id="execution-project"><option value="">All projects</option></select></div>
              <div class="field execution-search-field"><label for="execution-search">Search project or workflow</label><input id="execution-search" type="search" maxlength="80" placeholder="Search history" autocomplete="off"></div>
              <div class="execution-filter-actions"><button id="execution-filter-apply" type="submit" class="primary">Apply filters</button><button id="execution-filter-clear" type="button" class="secondary">Clear</button></div>
            </form>
            <div class="execution-export-actions"><button id="execution-export" class="secondary" type="button">Export CSV</button><span class="hint">Owner only · up to 1,000 rows</span></div>
            <div id="execution-monitoring" aria-live="polite"></div>
            <section id="execution-analytics" class="execution-analytics hidden" aria-label="Execution analytics"></section>
            <div id="execution-list" class="workflow-list"></div>
          </section>
          <div class="workflow-layout">
            <div>
              <div class="section-heading"><h3>Workflow plans</h3><span id="workflow-count" class="hint">0 workflows</span></div>
              <div id="workflow-list" class="workflow-list"></div>
            </div>
            <div class="provider-form-panel">
              <h3>Create a workflow plan</h3>
              <form id="workflow-form">
                <div class="field"><label for="workflow-project">Project</label><select id="workflow-project" required></select></div>
                <div class="field"><label for="workflow-name">Workflow name</label><input id="workflow-name" maxlength="100" placeholder="e.g. Website release checklist" required /></div>
                <div class="section-heading"><h3>Steps</h3><button id="add-workflow-step" class="secondary small-button" type="button">Add step</button></div>
                <div id="workflow-step-editor" class="workflow-step-editor"></div>
                <p class="hint">Each step creates a pending task. Optional agent assignment is restricted to your organization. Nothing is queued or executed.</p>
                <div class="actions"><button id="create-workflow" type="submit">Submit for approval</button></div>
              </form>
            </div>
          </div>
        </section>

        <section id="security-center" class="panel hidden" aria-labelledby="security-center-title">
          <div class="provider-heading">
            <div>
              <div class="eyebrow">Governance · Security & Access</div>
              <h2 id="security-center-title">Security & Access Center</h2>
              <p>Manage members and revoke sessions. Role changes are enforced by the API; at least one active Owner must remain.</p>
            </div>
            <button id="security-back" class="secondary" type="button">Back</button>
          </div>
          <div id="security-message" class="message" role="status" aria-live="polite"></div>
          <div class="security-grid">
            <div>
              <div class="section-heading"><h3>Workspace members</h3><span id="security-member-count" class="hint">0 members</span></div>
              <div id="security-members" class="security-list"></div>
            </div>
            <form id="security-member-form" class="provider-form-panel">
              <h3>Create workspace member</h3>
              <div class="field"><label for="security-username">Username</label><input id="security-username" minlength="3" maxlength="32" pattern="[a-zA-Z0-9_]{3,32}" autocomplete="off" required /></div>
              <div class="field"><label for="security-display">Display name</label><input id="security-display" maxlength="80" /></div>
              <div class="field"><label for="security-password">Temporary password</label><input id="security-password" type="password" minlength="12" maxlength="128" autocomplete="new-password" required /><small class="hint">At least 12 characters. Share it securely with the new member.</small></div>
              <div class="field"><label for="security-role">Workspace role</label><select id="security-role"><option value="developer">Developer</option><option value="viewer">Viewer</option><option value="admin">Admin · Owner only</option><option value="owner">Owner · Owner only</option></select></div>
              <p class="hint">Usernames are unique across the platform. Admins can create Developer and Viewer accounts only.</p>
              <div class="actions"><button id="security-create-member" type="submit">Create member</button></div>
            </form>
          </div>
          <div class="security-grid security-lower">
            <section>
              <div class="section-heading"><h3>Active sessions</h3><span class="hint">Latest 100</span></div>
              <div id="security-sessions" class="security-list"></div>
            </section>
            <section>
              <div class="section-heading"><h3>Audit history</h3><span class="hint">Filtered · latest 200</span></div>
              <form id="audit-filters" class="audit-filters" role="search">
                <div class="field"><label for="audit-days">Period</label><select id="audit-days"><option value="7">Last 7 days</option><option value="30" selected>Last 30 days</option><option value="90">Last 90 days</option></select></div>
                <div class="field"><label for="audit-action">Event type</label><input id="audit-action" maxlength="80" placeholder="e.g. member.create" autocomplete="off" /></div>
                <div class="field"><label for="audit-outcome">Outcome</label><select id="audit-outcome"><option value="all">All outcomes</option><option value="success">Success</option><option value="failure">Failure</option><option value="denied">Denied</option></select></div>
                <div class="field"><label for="audit-search">Search</label><input id="audit-search" type="search" maxlength="80" placeholder="Search audit history" autocomplete="off" /></div>
                <div class="execution-filter-actions"><button type="submit" class="primary">Search</button><button id="audit-filter-clear" type="button" class="secondary">Clear</button></div>
              </form>
              <div id="security-audit" class="security-list" aria-live="polite"></div>
            </section>
          </div>
        </section>
        <section id="usage-center" class="panel hidden" aria-labelledby="usage-center-title">
          <div class="provider-heading">
            <div>
              <div class="eyebrow">Safety · Usage & Budget</div>
              <h2 id="usage-center-title">AI Execution Policy</h2>
              <p>AI execution and paid models are disabled by default. Saving a policy does not call any provider or spend credits.</p>
            </div>
            <button id="usage-back" class="secondary" type="button">Back</button>
          </div>
          <div id="usage-message" class="message" role="status" aria-live="polite"></div>
          <div class="usage-summary">
            <div><span>Monthly usage</span><strong id="monthly-used">$0.00</strong><small id="monthly-remaining">Remaining: $0.00</small></div>
            <div><span>Daily usage</span><strong id="daily-used">$0.00</strong><small id="daily-remaining">Remaining: $0.00</small></div>
          </div>
          <form id="usage-policy-form" class="provider-form-panel">
            <div class="policy-switches">
              <label class="policy-toggle"><input id="allow-ai-execution" type="checkbox" /> <span><strong>Allow AI execution</strong><small>Disabled by default. Required before any agent can call a model.</small></span></label>
              <label class="policy-toggle"><input id="allow-paid-models" type="checkbox" /> <span><strong>Allow paid models</strong><small>Requires AI execution and non-zero daily and monthly budgets.</small></span></label>
              <label class="policy-toggle"><input id="require-approval" type="checkbox" /> <span><strong>Require Owner approval</strong><small>Keep approval checkpoints before autonomous execution.</small></span></label>
            </div>
            <div class="policy-grid">
              <div class="field"><label for="monthly-budget">Monthly budget (USD)</label><input id="monthly-budget" type="number" min="0" max="10000" step="0.01" required /></div>
              <div class="field"><label for="daily-budget">Daily budget (USD)</label><input id="daily-budget" type="number" min="0" max="1000" step="0.01" required /></div>
              <div class="field"><label for="max-concurrent-runs">Max concurrent runs</label><input id="max-concurrent-runs" type="number" min="1" max="10" step="1" required /></div>
              <div class="field"><label for="max-tokens-per-request">Max tokens per request</label><input id="max-tokens-per-request" type="number" min="256" max="32768" step="1" required /></div>
            </div>
            <p class="hint">Safe defaults: AI execution OFF, paid models OFF, approval ON, and $0 budgets. Budget policy will be enforced by the future agent runtime before provider calls.</p>
            <div class="actions"><button id="save-usage-policy" type="submit">Save AI policy</button></div>
          </form>
        </section>
      </section>

      <section id="foundation" class="grid" aria-label="Platform foundation">
        <article><h3>AI Control Center</h3><p>One place to manage providers, agents, projects, and execution policies.</p></article>
        <article><h3>Autonomous Workflows</h3><p>Coordinated tasks with checkpoints, retries, and traceable results.</p></article>
        <article><h3>Secure by design</h3><p>Isolated execution, least-privilege permissions, and auditable actions.</p></article>
      </section>
      <div class="foot">Foundation + Provider Center · Production authentication and provider credential storage.</div>
    </main>
  </body>
</html>
