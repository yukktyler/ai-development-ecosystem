(() => {
  "use strict";
  const dictionaries = {
    en: {},
    km: {
      "Language":"ភាសា","Secure workspace":"កន្លែងធ្វើការដែលមានសុវត្ថិភាព",
      "Autonomous software engineering platform":"វេទិកាវិស្វកម្មកម្មវិធីស្វ័យប្រវត្តិ",
      "Build with an":"បង្កើតជាមួយ","AI team.":"ក្រុម AI។",
      "A secure workspace for planning, building, testing, and deploying software with coordinated AI agents. Your projects, credentials, and approvals stay under your control.":"កន្លែងធ្វើការដែលមានសុវត្ថិភាព សម្រាប់រៀបចំផែនការ បង្កើត សាកល្បង និងដាក់ឱ្យដំណើរការកម្មវិធីដោយប្រើ AI Agents ដែលសហការគ្នា។ គម្រោង ព័ត៌មានសម្ងាត់ និងការអនុម័តរបស់អ្នកស្ថិតក្រោមការគ្រប់គ្រងរបស់អ្នក។",
      "Owner access":"ការចូលប្រើរបស់ Owner","Sign in to your workspace":"ចូលទៅកាន់ Workspace របស់អ្នក",
      "Use your Owner username and password.":"ប្រើ Username និង Password របស់ Owner។",
      "Username":"ឈ្មោះអ្នកប្រើ","Password":"ពាក្យសម្ងាត់","Sign in":"ចូលប្រើ",
      "First-time setup":"ការកំណត់រចនាសម្ព័ន្ធដំបូង","Create the first Owner":"បង្កើត Owner ដំបូង",
      "Owner bootstrap can only be completed once, using the private Worker secret.":"ការបង្កើត Owner ដំបូងអាចធ្វើបានតែម្តងប៉ុណ្ណោះ ដោយប្រើ Worker Secret ឯកជន។",
      "Private bootstrap key":"សោ Bootstrap ឯកជន","Owner username":"Username របស់ Owner",
      "Display name":"ឈ្មោះបង្ហាញ","Strong password (12–128 characters)":"ពាក្យសម្ងាត់រឹងមាំ (12–128 តួអក្សរ)",
      "Workspace name":"ឈ្មោះ Workspace","Create Owner workspace":"បង្កើត Workspace របស់ Owner",
      "The bootstrap key is never stored in the browser after submission. This setup closes automatically after the first Owner is created.":"សោ Bootstrap មិនត្រូវបានរក្សាទុកក្នុង Browser ក្រោយពេលបញ្ជូនទេ។ ការកំណត់នេះនឹងបិទដោយស្វ័យប្រវត្តិបន្ទាប់ពីបង្កើត Owner ដំបូង។",
      "Owner control center":"មជ្ឈមណ្ឌលគ្រប់គ្រង Owner","Welcome":"សូមស្វាគមន៍",
      "Sign out":"ចាកចេញ","Workspace modules":"ម៉ូឌុល Workspace",
      "AI Provider Center":"មជ្ឈមណ្ឌល AI Provider","Manage supported AI providers and encrypted credentials. No provider calls run until you choose a model and approve usage.":"គ្រប់គ្រង AI Providers និងព័ត៌មានសម្ងាត់ដែលបានអ៊ិនគ្រីប។ មិនមានការហៅ Provider ទេ រហូតដល់អ្នកជ្រើសរើស Model និងអនុម័តការប្រើប្រាស់។",
      "Open Provider Center":"បើកមជ្ឈមណ្ឌល Provider","Projects & Code":"គម្រោង និងកូដ",
      "Create workspaces, link repositories, and track tasks, artifacts, and workflow runs.":"បង្កើត Workspace ភ្ជាប់ Repository និងតាមដាន Tasks, Artifacts និង Workflow Runs។",
      "Open Projects":"បើកគម្រោង","Agent Departments":"ផ្នែក AI Agents",
      "Manage organization-scoped agent profiles across research, architecture, coding, QA, security, and deployment. Profiles do not execute AI.":"គ្រប់គ្រងទម្រង់ Agent តាមផ្នែកស្រាវជ្រាវ ស្ថាបត្យកម្ម ការសរសេរកូដ QA សុវត្ថិភាព និង Deployment។ ទម្រង់ទាំងនេះមិនដំណើរការ AI ទេ។",
      "Open Agent Departments":"បើកផ្នែក AI Agents","Autonomous Workflows":"Workflows ស្វ័យប្រវត្តិ",
      "Design task plans, assign agents, and require Owner approval before any future execution.":"រៀបចំផែនការ Tasks ចាត់តាំង Agents និងទាមទារការអនុម័តពី Owner មុនពេលដំណើរការ។",
      "Open Workflows":"បើក Workflows","Security & Access":"សុវត្ថិភាព និងសិទ្ធិចូលប្រើ",
      "Manage organization members, account roles, active sessions, and audit history with server-side permission checks.":"គ្រប់គ្រងសមាជិក អត្តសញ្ញាណតួនាទី Sessions និងប្រវត្តិសវនកម្ម ដោយមានការត្រួតពិនិត្យសិទ្ធិនៅ Server។",
      "Open Security Center":"បើកមជ្ឈមណ្ឌលសុវត្ថិភាព","Usage & Budget":"ការប្រើប្រាស់ និងថវិកា",
      "Set default-deny AI execution, approvals, and monthly/daily spending limits.":"កំណត់ការបិទ AI Execution ជាលំនាំដើម ការអនុម័ត និងកម្រិតចំណាយប្រចាំថ្ងៃ/ខែ។",
      "Open Usage & Budget":"បើកការប្រើប្រាស់ និងថវិកា","Back":"ត្រឡប់ក្រោយ",
      "Loading providers…":"កំពុងផ្ទុក Providers…","Provider registry loaded. No AI calls have been made.":"បានផ្ទុកបញ្ជី Providers។ មិនមានការហៅ AI ទេ។",
      "No provider keys saved yet.":"មិនទាន់មាន Provider Keys ដែលបានរក្សាទុកទេ។",
      "Save a provider key":"រក្សាទុក Provider Key","Provider":"Provider","Credential label":"ស្លាកព័ត៌មានសម្ងាត់",
      "API key":"API Key","Encrypt and save key":"អ៊ិនគ្រីប និងរក្សាទុក Key",
      "Your projects":"គម្រោងរបស់អ្នក","Create a project":"បង្កើតគម្រោង","Project name":"ឈ្មោះគម្រោង",
      "Description":"ការពិពណ៌នា","Project type":"ប្រភេទគម្រោង","Default language":"ភាសាលំនាំដើម",
      "Create project":"បង្កើតគម្រោង","Your agent team":"ក្រុម Agent របស់អ្នក",
      "Create an agent profile":"បង្កើតទម្រង់ Agent","Agent name":"ឈ្មោះ Agent",
      "Department":"ផ្នែក","Role description":"ការពិពណ៌នាតួនាទី","Create agent profile":"បង្កើតទម្រង់ Agent",
      "Workflow plans":"ផែនការ Workflow","Create a workflow plan":"បង្កើតផែនការ Workflow",
      "Workflow name":"ឈ្មោះ Workflow","Add step":"បន្ថែមជំហាន","Submit for approval":"បញ្ជូនសម្រាប់ការអនុម័ត",
      "Security & Access Center":"មជ្ឈមណ្ឌលសុវត្ថិភាព និងសិទ្ធិចូលប្រើ",
      "Workspace members":"សមាជិក Workspace","Create workspace member":"បង្កើតសមាជិក Workspace",
      "Temporary password":"ពាក្យសម្ងាត់បណ្ដោះអាសន្ន","Workspace role":"តួនាទី Workspace",
      "Create member":"បង្កើតសមាជិក","Active sessions":"Sessions សកម្ម","Audit history":"ប្រវត្តិសវនកម្ម",
      "AI Execution Policy":"គោលការណ៍ AI Execution","Allow AI execution":"អនុញ្ញាត AI Execution",
      "Allow paid models":"អនុញ្ញាត Paid Models","Require Owner approval":"ទាមទារការអនុម័តពី Owner",
      "Save AI policy":"រក្សាទុកគោលការណ៍ AI","Monthly usage":"ការប្រើប្រាស់ប្រចាំខែ",
      "Daily usage":"ការប្រើប្រាស់ប្រចាំថ្ងៃ","Foundation + Provider Center · Production authentication and provider credential storage.":"មូលដ្ឋានប្រព័ន្ធ + មជ្ឈមណ្ឌល Provider · Authentication និងការរក្សាទុកព័ត៌មានសម្ងាត់ Provider ក្នុង Production។"
,
      "AI Development Ecosystem": "ប្រព័ន្ធអេកូឡូស៊ីអភិវឌ្ឍន៍ AI",
      "AI Control Center": "មជ្ឈមណ្ឌលគ្រប់គ្រង AI",
      "One place to manage providers, agents, projects, and execution policies.": "កន្លែងតែមួយសម្រាប់គ្រប់គ្រង Providers, Agents, គម្រោង និងគោលការណ៍ប្រតិបត្តិការ។",
      "Coordinated tasks with checkpoints, retries, and traceable results.": "ការងារសហការដែលមានចំណុចត្រួតពិនិត្យ ការសាកល្បងឡើងវិញ និងលទ្ធផលអាចតាមដានបាន។",
      "Secure by design": "រចនាឡើងដោយផ្តោតលើសុវត្ថិភាព",
      "Isolated execution, least-privilege permissions, and auditable actions.": "ការប្រតិបត្តិដាច់ដោយឡែក សិទ្ធិតិចបំផុត និងសកម្មភាពអាចធ្វើសវនកម្មបាន។",
      "Phase 2 · Provider Center": "ដំណាក់កាលទី 2 · មជ្ឈមណ្ឌល Provider",
      "Store provider credentials encrypted inside your workspace. Keys are never returned to the browser after saving and are not tested or used automatically.": "រក្សាទុកព័ត៌មានសម្ងាត់ Provider ដោយអ៊ិនគ្រីបក្នុង Workspace។ Key មិនត្រូវបានផ្ញើត្រឡប់ទៅ Browser ក្រោយរក្សាទុក ហើយមិនត្រូវបានសាកល្បង ឬប្រើដោយស្វ័យប្រវត្តិទេ។",
      "Supported providers": "Providers ដែលគាំទ្រ",
      "Saved credentials": "ព័ត៌មានសម្ងាត់ដែលបានរក្សាទុក",
      "Custom HTTPS endpoint": "HTTPS Endpoint ផ្ទាល់ខ្លួន",
      "Keys are encrypted with AES-256-GCM before being stored in D1. No model requests are made when saving.": "Key ត្រូវបានអ៊ិនគ្រីបដោយ AES-256-GCM មុនពេលរក្សាទុកក្នុង D1។ ការរក្សាទុកមិនបង្កើតសំណើ Model ទេ។",
      "Workspace · Projects & Code": "Workspace · គម្រោង និងកូដ",
      "Organize projects and repository links. Project records are private to your organization by default.": "រៀបចំគម្រោង និងតំណភ្ជាប់ Repository។ កំណត់ត្រាគម្រោងត្រូវបានកំណត់ជាឯកជនសម្រាប់អង្គភាពរបស់អ្នកតាមលំនាំដើម។",
      "0 projects": "គ្មានគម្រោង",
      "Website": "គេហទំព័រ",
      "API / Backend": "API / Backend",
      "Mobile app": "កម្មវិធីទូរស័ព្ទ",
      "Desktop app": "កម្មវិធី Desktop",
      "AI agent": "AI Agent",
      "Automation": "ស្វ័យប្រវត្តិកម្ម",
      "Other": "ផ្សេងៗ",
      "Khmer": "ខ្មែរ",
      "Chinese": "ភាសាចិន",
      "Repository URL (optional)": "URL Repository (ជាជម្រើស)",
      "Default branch": "Branch លំនាំដើម",
      "Visibility": "ភាពមើលឃើញ",
      "Private · organization only": "ឯកជន · សម្រាប់តែអង្គភាព",
      "No repository is cloned and no external GitHub API is called when creating a project.": "មិនមានការចម្លង Repository ឬហៅ GitHub API ខាងក្រៅនៅពេលបង្កើតគម្រោងទេ។",
      "Teams · Agent Departments": "ក្រុម · ផ្នែក AI Agents",
      "Create and organize agent profiles for your organization. These are configuration records only; no AI model is called and no task is executed.": "បង្កើត និងរៀបចំទម្រង់ Agent សម្រាប់អង្គភាព។ ទាំងនេះជាកំណត់ត្រាកំណត់រចនាសម្ព័ន្ធប៉ុណ្ណោះ មិនមានការហៅ AI Model ឬដំណើរការ Task ទេ។",
      "0 agents": "គ្មាន Agent",
      "Role description": "ការពិពណ៌នាតួនាទី",
      "New profiles start idle. Activation only changes profile status; it does not run an AI model.": "Profile ថ្មីចាប់ផ្តើមក្នុងស្ថានភាព Idle។ ការបើកដំណើរការផ្លាស់ប្តូរស្ថានភាព Profile ប៉ុណ្ណោះ មិនដំណើរការ AI Model ទេ។",
      "Create agent profile": "បង្កើតទម្រង់ Agent",
      "Automation · Approval-first": "ស្វ័យប្រវត្តិកម្ម · ត្រូវអនុម័តជាមុន",
      "Design task sequences, assign your agents, and submit the plan for Owner approval. Approval records the decision only; it never starts AI execution.": "រៀបចំលំដាប់ Task ចាត់តាំង Agents និងបញ្ជូនផែនការសម្រាប់ Owner អនុម័ត។ ការអនុម័តកត់ត្រាការសម្រេចចិត្តប៉ុណ្ណោះ មិនចាប់ផ្តើម AI Execution ទេ។",
      "0 workflows": "គ្មាន Workflow",
      "Each step creates a pending task. Optional agent assignment is restricted to your organization. Nothing is queued or executed.": "ជំហាននីមួយៗបង្កើត Task ដែលកំពុងរង់ចាំ។ ការចាត់តាំង Agent ជាជម្រើស ត្រូវបានកំណត់ត្រឹមអង្គភាពរបស់អ្នក។ មិនមានអ្វីត្រូវបានដាក់ជាជួរ ឬដំណើរការទេ។",
      "Governance · Security & Access": "អភិបាលកិច្ច · សុវត្ថិភាព និងសិទ្ធិចូលប្រើ",
      "Manage members and revoke sessions. Role changes are enforced by the API; at least one active Owner must remain.": "គ្រប់គ្រងសមាជិក និងដកសិទ្ធិ Session។ ការផ្លាស់ប្តូរតួនាទីត្រូវបានអនុវត្តដោយ API ហើយត្រូវមាន Owner សកម្មយ៉ាងតិចម្នាក់ជានិច្ច។",
      "0 members": "គ្មានសមាជិក",
      "At least 12 characters. Share it securely with the new member.": "យ៉ាងតិច 12 តួអក្សរ។ សូមចែករំលែកវាជាមួយសមាជិកថ្មីដោយសុវត្ថិភាព។",
      "Developer": "អ្នកអភិវឌ្ឍន៍",
      "Viewer": "អ្នកមើល",
      "Admin · Owner only": "Admin · សម្រាប់ Owner ប៉ុណ្ណោះ",
      "Owner · Owner only": "Owner · សម្រាប់ Owner ប៉ុណ្ណោះ",
      "Usernames are unique across the platform. Admins can create Developer and Viewer accounts only.": "Username ត្រូវតែមានតែមួយទូទាំង Platform។ Admin អាចបង្កើតតែគណនី Developer និង Viewer ប៉ុណ្ណោះ។",
      "Latest 100": "100 ចុងក្រោយ",
      "Safety · Usage & Budget": "សុវត្ថិភាព · ការប្រើប្រាស់ និងថវិកា",
      "AI execution and paid models are disabled by default. Saving a policy does not call any provider or spend credits.": "AI Execution និង Paid Models ត្រូវបានបិទតាមលំនាំដើម។ ការរក្សាទុកគោលការណ៍មិនហៅ Provider ឬចំណាយ Credit ទេ។",
      "Remaining: $0.00": "នៅសល់៖ $0.00",
      "Disabled by default. Required before any agent can call a model.": "បិទតាមលំនាំដើម។ ត្រូវបើកជាមុនសិន មុនពេល Agent អាចហៅ Model បាន។",
      "Requires AI execution and non-zero daily and monthly budgets.": "តម្រូវឱ្យបើក AI Execution និងកំណត់ថវិកាប្រចាំថ្ងៃ និងប្រចាំខែដែលធំជាងសូន្យ។",
      "Keep approval checkpoints before autonomous execution.": "រក្សាចំណុចអនុម័តមុនពេលប្រតិបត្តិការស្វ័យប្រវត្តិ។",
      "Monthly budget (USD)": "ថវិកាប្រចាំខែ (USD)",
      "Daily budget (USD)": "ថវិកាប្រចាំថ្ងៃ (USD)",
      "Max concurrent runs": "ចំនួន Runs អតិបរមាក្នុងពេលតែមួយ",
      "Max tokens per request": "ចំនួន Tokens អតិបរមាក្នុងមួយសំណើ",
      "Request failed": "សំណើមិនបានជោគជ័យ",
      "Signing in…": "កំពុងចូលប្រើ…",
      "Creating the first Owner account…": "កំពុងបង្កើតគណនី Owner ដំបូង…",
      "Cannot reach the authentication service.": "មិនអាចភ្ជាប់ទៅសេវាផ្ទៀងផ្ទាត់អត្តសញ្ញាណបានទេ។",
      "No active sessions.": "មិនមាន Session សកម្មទេ។",
      "No audit events recorded yet.": "មិនទាន់មានព្រឹត្តិការណ៍សវនកម្មទេ។",
      "Loading members, sessions, and audit history…": "កំពុងផ្ទុកសមាជិក Sessions និងប្រវត្តិសវនកម្ម…",
      "Security controls loaded. Changes are checked again by the server.": "បានផ្ទុកការគ្រប់គ្រងសុវត្ថិភាព។ Server នឹងត្រួតពិនិត្យការផ្លាស់ប្តូរឡើងវិញ។",
      "Creating workspace member…": "កំពុងបង្កើតសមាជិក Workspace…",
      "Member created. Share the temporary password securely.": "បានបង្កើតសមាជិក។ សូមចែករំលែកពាក្យសម្ងាត់បណ្ដោះអាសន្នដោយសុវត្ថិភាព។",
      "Free-first · binding required": "ផ្តោតលើ Free ជាមុន · ត្រូវការការភ្ជាប់",
      "Credential saved · not verified": "បានរក្សាទុកព័ត៌មានសម្ងាត់ · មិនទាន់ផ្ទៀងផ្ទាត់",
      "Not connected": "មិនទាន់ភ្ជាប់",
      "No API key required": "មិនត្រូវការ API Key",
      "Key saved": "បានរក្សាទុក Key",
      "Remove": "លុបចេញ",
      "Remove this saved provider credential?": "តើអ្នកចង់លុបព័ត៌មានសម្ងាត់ Provider ដែលបានរក្សាទុកនេះឬ?",
      "Credential removed.": "បានលុបព័ត៌មានសម្ងាត់។",
      "This provider requires its public HTTPS endpoint. Keys are encrypted with AES-256-GCM before storage; no model request is made.": "Provider នេះត្រូវការ HTTPS Endpoint សាធារណៈរបស់វា។ Key ត្រូវបានអ៊ិនគ្រីបដោយ AES-256-GCM មុនរក្សាទុក ហើយមិនមានសំណើ Model ទេ។",
      "Keys are encrypted with AES-256-GCM before storage. Saving a key does not call the provider or incur model usage.": "Key ត្រូវបានអ៊ិនគ្រីបដោយ AES-256-GCM មុនរក្សាទុក។ ការរក្សាទុក Key មិនហៅ Provider ឬប្រើប្រាស់ Model ទេ។",
      "Provider registry loaded. No AI calls have been made.": "បានផ្ទុកបញ្ជី Provider។ មិនមានការហៅ AI ទេ។",
      "Encrypting and saving credential…": "កំពុងអ៊ិនគ្រីប និងរក្សាទុកព័ត៌មានសម្ងាត់…",
      "Credential saved encrypted. Provider connection has not been tested.": "បានរក្សាទុកព័ត៌មានសម្ងាត់ដោយអ៊ិនគ្រីប។ មិនទាន់បានសាកល្បងការភ្ជាប់ Provider ទេ។",
      "No projects yet. Create your first workspace to start organizing code and tasks.": "មិនទាន់មានគម្រោងទេ។ បង្កើត Workspace ដំបូង ដើម្បីចាប់ផ្តើមរៀបចំកូដ និង Tasks។",
      "No description provided.": "មិនមានការពិពណ៌នាទេ។",
      "Project archived. Its data has been retained.": "បានដាក់គម្រោងក្នុងបណ្ណសារ។ ទិន្នន័យរបស់វានៅតែត្រូវបានរក្សាទុក។",
      "Read-only: your role cannot create or update projects.": "មើលបានតែប៉ុណ្ណោះ៖ តួនាទីរបស់អ្នកមិនអាចបង្កើត ឬកែប្រែគម្រោងបានទេ។",
      "Loading projects…": "កំពុងផ្ទុកគម្រោង…",
      "Projects are isolated to your organization.": "គម្រោងត្រូវបានបំបែកដាច់ដោយឡែកតាមអង្គភាពរបស់អ្នក។",
      "Creating project…": "កំពុងបង្កើតគម្រោង…",
      "Project created. No repository was cloned and no external API was called.": "បានបង្កើតគម្រោង។ មិនមាន Repository ត្រូវបាន Clone ឬ API ខាងក្រៅត្រូវបានហៅទេ។",
      "Read-only: only the Owner can change AI execution and budget policy.": "មើលបានតែប៉ុណ្ណោះ៖ មានតែ Owner ប៉ុណ្ណោះដែលអាចផ្លាស់ប្តូរ AI Execution និងគោលការណ៍ថវិកា។",
      "Loading usage policy…": "កំពុងផ្ទុកគោលការណ៍ប្រើប្រាស់…",
      "AI execution remains disabled until the Owner explicitly enables it.": "AI Execution នៅតែបិទ រហូតដល់ Owner បើកវាដោយច្បាស់លាស់។",
      "Saving policy…": "កំពុងរក្សាទុកគោលការណ៍…",
      "AI execution policy saved. No provider was called.": "បានរក្សាទុកគោលការណ៍ AI Execution។ មិនមាន Provider ត្រូវបានហៅទេ។",
      "No agent profiles yet. Create your first profile to define your AI team's departments.": "មិនទាន់មាន Agent Profile ទេ។ បង្កើត Profile ដំបូង ដើម្បីកំណត់ផ្នែកនៃក្រុម AI របស់អ្នក។",
      "No role description provided.": "មិនមានការពិពណ៌នាតួនាទីទេ។",
      "Agent profile updated. No AI execution was started.": "បានធ្វើបច្ចុប្បន្នភាព Agent Profile។ មិនមាន AI Execution ត្រូវបានចាប់ផ្តើមទេ។",
      "Read-only: only Owner or Admin can create or update agent profiles.": "មើលបានតែប៉ុណ្ណោះ៖ មានតែ Owner ឬ Admin ប៉ុណ្ណោះដែលអាចបង្កើត ឬកែប្រែ Agent Profile។",
      "Loading agent profiles…": "កំពុងផ្ទុក Agent Profiles…",
      "Organization-scoped agent registry loaded. Profiles are idle configuration; no model has been called.": "បានផ្ទុកបញ្ជី Agent តាមអង្គភាព។ Profiles គ្រាន់តែជាការកំណត់រចនាសម្ព័ន្ធ Idle ប៉ុណ្ណោះ មិនមាន Model ត្រូវបានហៅទេ។",
      "Creating agent profile…": "កំពុងបង្កើត Agent Profile…",
      "Agent profile created. No AI model was called and no task was run.": "បានបង្កើត Agent Profile។ មិនមាន AI Model ត្រូវបានហៅ ឬ Task ត្រូវបានដំណើរការទេ។",
      "Optional details and acceptance criteria": "ព័ត៌មានលម្អិត និងលក្ខខណ្ឌទទួលយក (ជាជម្រើស)",
      "No workflow plans yet. Create a plan and submit it for Owner approval.": "មិនទាន់មាន Workflow Plan ទេ។ បង្កើតផែនការ ហើយបញ្ជូនសម្រាប់ Owner អនុម័ត។",
      "No additional instructions.": "មិនមានការណែនាំបន្ថែមទេ។",
      "Read-only: your role cannot create workflow plans.": "មើលបានតែប៉ុណ្ណោះ៖ តួនាទីរបស់អ្នកមិនអាចបង្កើត Workflow Plan បានទេ។",
      "Loading workflow plans…": "កំពុងផ្ទុក Workflow Plans…",
      "Plans are approval-gated. Approval does not start AI or execute tasks.": "ផែនការត្រូវឆ្លងកាត់ការអនុម័ត។ ការអនុម័តមិនចាប់ផ្តើម AI ឬដំណើរការ Tasks ទេ។",
      "A workflow can contain at most 12 steps.": "Workflow មួយអាចមានបានច្រើនបំផុត 12 ជំហាន។",
      "Workflow submitted for Owner approval. Tasks are pending and no AI execution was started.": "បានបញ្ជូន Workflow សម្រាប់ Owner អនុម័ត។ Tasks កំពុងរង់ចាំ ហើយមិនមាន AI Execution ត្រូវបានចាប់ផ្តើមទេ។",
      "Role updated.": "បានធ្វើបច្ចុប្បន្នភាពតួនាទី។",
      "Member status updated. Non-active accounts have all sessions revoked.": "បានធ្វើបច្ចុប្បន្នភាពស្ថានភាពសមាជិក។ គណនីដែលមិនសកម្មត្រូវបានដក Session ទាំងអស់។",
      "Loading workspace security…": "កំពុងផ្ទុកសុវត្ថិភាព Workspace…",
      "Workspace access controls loaded.": "បានផ្ទុកការគ្រប់គ្រងសិទ្ធិចូលប្រើ Workspace។",
      "Share the temporary password securely; it is not shown again.": "សូមចែករំលែកពាក្យសម្ងាត់បណ្ដោះអាសន្នដោយសុវត្ថិភាព ព្រោះវានឹងមិនត្រូវបានបង្ហាញម្តងទៀតទេ។"
,
      "English": "អង់គ្លេស",
      "Research": "ស្រាវជ្រាវ",
      "Architecture": "ស្ថាបត្យកម្ម",
      "Coding": "ការសរសេរកូដ",
      "Quality Assurance": "ការធានាគុណភាព",
      "Security": "សុវត្ថិភាព",
      "Deployment": "ការដាក់ឱ្យដំណើរការ",
      "Product": "ផលិតផល",
      "Documentation": "ឯកសារបច្ចេកទេស",
      "Project": "គម្រោង",
      "Steps": "ជំហាន",
      "Owner setup is locked until the account owner configures the OWNER_BOOTSTRAP_KEY Worker secret. No default password or public setup key is provided.": "ការបង្កើត Owner ត្រូវបានចាក់សោ រហូតដល់ម្ចាស់គណនីកំណត់ Worker Secret OWNER_BOOTSTRAP_KEY។ មិនមានពាក្យសម្ងាត់លំនាំដើម ឬ Setup Key សាធារណៈទេ។",
      "Member permissions updated.": "បានធ្វើបច្ចុប្បន្នភាពសិទ្ធិសមាជិក។"
,
      "Safe defaults: AI execution OFF, paid models OFF, approval ON, and $0 budgets. Budget policy will be enforced by the future agent runtime before provider calls.": "លំនាំដើមសុវត្ថិភាព៖ AI Execution បិទ, Paid Models បិទ, ការអនុម័តបើក និងថវិកា $0។ គោលការណ៍ថវិកានឹងត្រូវបានអនុវត្តដោយ Agent Runtime នាពេលអនាគត មុនពេលហៅ Provider។"
    },
    zh: {
      "Language":"语言","Secure workspace":"安全工作区",
      "Autonomous software engineering platform":"自主软件工程平台","Build with an":"与","AI team.":"AI 团队一起构建。",
      "A secure workspace for planning, building, testing, and deploying software with coordinated AI agents. Your projects, credentials, and approvals stay under your control.":"使用协同 AI 代理规划、构建、测试和部署软件的安全工作区。项目、凭据和审批均由您掌控。",
      "Owner access":"所有者访问","Sign in to your workspace":"登录工作区","Use your Owner username and password.":"使用所有者用户名和密码。",
      "Username":"用户名","Password":"密码","Sign in":"登录","First-time setup":"首次设置",
      "Create the first Owner":"创建首位所有者","Owner bootstrap can only be completed once, using the private Worker secret.":"只能使用私有 Worker 密钥完成一次所有者初始化。",
      "Private bootstrap key":"私有初始化密钥","Owner username":"所有者用户名","Display name":"显示名称",
      "Strong password (12–128 characters)":"强密码（12–128 个字符）","Workspace name":"工作区名称",
      "Create Owner workspace":"创建所有者工作区","Owner control center":"所有者控制中心","Welcome":"欢迎",
      "Sign out":"退出登录","Workspace modules":"工作区模块","AI Provider Center":"AI 提供商中心",
      "Manage supported AI providers and encrypted credentials. No provider calls run until you choose a model and approve usage.":"管理受支持的 AI 提供商和加密凭据。选择模型并批准使用前，不会调用任何提供商。",
      "Open Provider Center":"打开提供商中心","Projects & Code":"项目与代码",
      "Create workspaces, link repositories, and track tasks, artifacts, and workflow runs.":"创建工作区、关联代码仓库并跟踪任务、产物和工作流运行。",
      "Open Projects":"打开项目","Agent Departments":"代理部门",
      "Manage organization-scoped agent profiles across research, architecture, coding, QA, security, and deployment. Profiles do not execute AI.":"管理组织范围内的研究、架构、编码、质量保证、安全和部署代理配置。配置本身不会执行 AI。",
      "Open Agent Departments":"打开代理部门","Autonomous Workflows":"自动化工作流",
      "Design task plans, assign agents, and require Owner approval before any future execution.":"设计任务计划、分配代理，并要求所有后续执行都经过所有者批准。",
      "Open Workflows":"打开工作流","Security & Access":"安全与访问",
      "Manage organization members, account roles, active sessions, and audit history with server-side permission checks.":"通过服务器端权限检查管理组织成员、账户角色、活动会话和审计记录。",
      "Open Security Center":"打开安全中心","Usage & Budget":"用量与预算",
      "Set default-deny AI execution, approvals, and monthly/daily spending limits.":"设置默认禁止 AI 执行、审批和每日/月度支出限额。",
      "Open Usage & Budget":"打开用量与预算","Back":"返回","Save a provider key":"保存提供商密钥",
      "Provider":"提供商","Credential label":"凭据标签","API key":"API 密钥","Encrypt and save key":"加密并保存密钥",
      "Your projects":"您的项目","Create a project":"创建项目","Project name":"项目名称","Description":"描述",
      "Project type":"项目类型","Default language":"默认语言","Create project":"创建项目",
      "Your agent team":"您的代理团队","Create an agent profile":"创建代理配置","Agent name":"代理名称",
      "Department":"部门","Role description":"角色描述","Create agent profile":"创建代理配置",
      "Workflow plans":"工作流计划","Create a workflow plan":"创建工作流计划","Workflow name":"工作流名称",
      "Add step":"添加步骤","Submit for approval":"提交审批","Security & Access Center":"安全与访问中心",
      "Workspace members":"工作区成员","Create workspace member":"创建工作区成员","Temporary password":"临时密码",
      "Workspace role":"工作区角色","Create member":"创建成员","Active sessions":"活动会话","Audit history":"审计历史",
      "AI Execution Policy":"AI 执行策略","Allow AI execution":"允许 AI 执行","Allow paid models":"允许付费模型",
      "Require Owner approval":"需要所有者批准","Save AI policy":"保存 AI 策略","Monthly usage":"月度用量",
      "Daily usage":"每日用量","Foundation + Provider Center · Production authentication and provider credential storage.":"基础功能 + 提供商中心 · 生产环境身份验证和提供商凭据存储。"
,
      "AI Development Ecosystem": "AI 开发生态系统",
      "AI Control Center": "AI 控制中心",
      "One place to manage providers, agents, projects, and execution policies.": "集中管理提供商、代理、项目和执行策略。",
      "Coordinated tasks with checkpoints, retries, and traceable results.": "通过检查点、重试和可追踪结果协调任务。",
      "Secure by design": "安全优先设计",
      "Isolated execution, least-privilege permissions, and auditable actions.": "隔离执行、最小权限和可审计操作。",
      "Phase 2 · Provider Center": "阶段 2 · 提供商中心",
      "Store provider credentials encrypted inside your workspace. Keys are never returned to the browser after saving and are not tested or used automatically.": "在工作区内加密保存提供商凭据。保存后密钥不会返回浏览器，也不会自动测试或使用。",
      "Supported providers": "支持的提供商",
      "Saved credentials": "已保存的凭据",
      "Custom HTTPS endpoint": "自定义 HTTPS 端点",
      "Keys are encrypted with AES-256-GCM before being stored in D1. No model requests are made when saving.": "密钥在存入 D1 前使用 AES-256-GCM 加密。保存时不会发送模型请求。",
      "Workspace · Projects & Code": "工作区 · 项目与代码",
      "Organize projects and repository links. Project records are private to your organization by default.": "整理项目和代码仓库链接。项目记录默认仅对您的组织可见。",
      "0 projects": "0 个项目",
      "Website": "网站",
      "API / Backend": "API / 后端",
      "Mobile app": "移动应用",
      "Desktop app": "桌面应用",
      "AI agent": "AI 代理",
      "Automation": "自动化",
      "Other": "其他",
      "Khmer": "高棉语",
      "Chinese": "中文",
      "Repository URL (optional)": "代码仓库 URL（可选）",
      "Default branch": "默认分支",
      "Visibility": "可见性",
      "Private · organization only": "私有 · 仅组织内可见",
      "No repository is cloned and no external GitHub API is called when creating a project.": "创建项目时不会克隆仓库，也不会调用外部 GitHub API。",
      "Teams · Agent Departments": "团队 · 代理部门",
      "Create and organize agent profiles for your organization. These are configuration records only; no AI model is called and no task is executed.": "为组织创建和管理代理配置。这些仅是配置记录，不会调用 AI 模型或执行任务。",
      "0 agents": "0 个代理",
      "Role description": "角色描述",
      "New profiles start idle. Activation only changes profile status; it does not run an AI model.": "新配置默认处于空闲状态。启用只会更改配置状态，不会运行 AI 模型。",
      "Create agent profile": "创建代理配置",
      "Automation · Approval-first": "自动化 · 审批优先",
      "Design task sequences, assign your agents, and submit the plan for Owner approval. Approval records the decision only; it never starts AI execution.": "设计任务序列、分配代理并提交计划供所有者审批。审批仅记录决定，不会启动 AI 执行。",
      "0 workflows": "0 个工作流",
      "Each step creates a pending task. Optional agent assignment is restricted to your organization. Nothing is queued or executed.": "每个步骤都会创建待处理任务。可选的代理分配仅限于您的组织。不会排队或执行任何操作。",
      "Governance · Security & Access": "治理 · 安全与访问",
      "Manage members and revoke sessions. Role changes are enforced by the API; at least one active Owner must remain.": "管理成员并撤销会话。角色变更由 API 强制执行；必须至少保留一名活跃所有者。",
      "0 members": "0 位成员",
      "At least 12 characters. Share it securely with the new member.": "至少 12 个字符。请安全地与新成员分享。",
      "Developer": "开发者",
      "Viewer": "查看者",
      "Admin · Owner only": "管理员 · 仅所有者可用",
      "Owner · Owner only": "所有者 · 仅所有者可用",
      "Usernames are unique across the platform. Admins can create Developer and Viewer accounts only.": "用户名在整个平台中必须唯一。管理员只能创建开发者和查看者账户。",
      "Latest 100": "最近 100 条",
      "Safety · Usage & Budget": "安全 · 用量与预算",
      "AI execution and paid models are disabled by default. Saving a policy does not call any provider or spend credits.": "AI 执行和付费模型默认禁用。保存策略不会调用提供商或消耗额度。",
      "Remaining: $0.00": "剩余：$0.00",
      "Disabled by default. Required before any agent can call a model.": "默认禁用。任何代理调用模型前都必须启用。",
      "Requires AI execution and non-zero daily and monthly budgets.": "需要启用 AI 执行，并设置非零的每日和每月预算。",
      "Keep approval checkpoints before autonomous execution.": "在自主执行前保留审批检查点。",
      "Monthly budget (USD)": "每月预算（USD）",
      "Daily budget (USD)": "每日预算（USD）",
      "Max concurrent runs": "最大并发运行数",
      "Max tokens per request": "每个请求的最大 Token 数",
      "Request failed": "请求失败",
      "Signing in…": "正在登录…",
      "Creating the first Owner account…": "正在创建首个所有者账户…",
      "Cannot reach the authentication service.": "无法连接身份验证服务。",
      "No active sessions.": "没有活动会话。",
      "No audit events recorded yet.": "尚无审计事件记录。",
      "Loading members, sessions, and audit history…": "正在加载成员、会话和审计记录…",
      "Security controls loaded. Changes are checked again by the server.": "安全控制已加载。服务器会再次验证所有更改。",
      "Creating workspace member…": "正在创建工作区成员…",
      "Member created. Share the temporary password securely.": "成员已创建。请安全地分享临时密码。",
      "Free-first · binding required": "优先免费 · 需要绑定",
      "Credential saved · not verified": "凭据已保存 · 尚未验证",
      "Not connected": "未连接",
      "No API key required": "无需 API 密钥",
      "Key saved": "密钥已保存",
      "Remove": "移除",
      "Remove this saved provider credential?": "确定移除此提供商凭据吗？",
      "Credential removed.": "凭据已移除。",
      "This provider requires its public HTTPS endpoint. Keys are encrypted with AES-256-GCM before storage; no model request is made.": "此提供商需要其公共 HTTPS 端点。密钥在存储前使用 AES-256-GCM 加密；不会发送模型请求。",
      "Keys are encrypted with AES-256-GCM before storage. Saving a key does not call the provider or incur model usage.": "密钥在存储前使用 AES-256-GCM 加密。保存密钥不会调用提供商或产生模型用量。",
      "Provider registry loaded. No AI calls have been made.": "提供商列表已加载。尚未进行任何 AI 调用。",
      "Encrypting and saving credential…": "正在加密并保存凭据…",
      "Credential saved encrypted. Provider connection has not been tested.": "凭据已加密保存。尚未测试提供商连接。",
      "No projects yet. Create your first workspace to start organizing code and tasks.": "尚无项目。创建您的第一个工作区以开始整理代码和任务。",
      "No description provided.": "未提供描述。",
      "Project archived. Its data has been retained.": "项目已归档。其数据已保留。",
      "Read-only: your role cannot create or update projects.": "只读：您的角色无权创建或更新项目。",
      "Loading projects…": "正在加载项目…",
      "Projects are isolated to your organization.": "项目按您的组织隔离。",
      "Creating project…": "正在创建项目…",
      "Project created. No repository was cloned and no external API was called.": "项目已创建。未克隆代码仓库，也未调用外部 API。",
      "Read-only: only the Owner can change AI execution and budget policy.": "只读：只有所有者可以更改 AI 执行和预算策略。",
      "Loading usage policy…": "正在加载用量策略…",
      "AI execution remains disabled until the Owner explicitly enables it.": "在所有者明确启用之前，AI 执行将保持禁用。",
      "Saving policy…": "正在保存策略…",
      "AI execution policy saved. No provider was called.": "AI 执行策略已保存。未调用任何提供商。",
      "No agent profiles yet. Create your first profile to define your AI team's departments.": "尚无代理配置。创建第一个配置以定义 AI 团队部门。",
      "No role description provided.": "未提供角色描述。",
      "Agent profile updated. No AI execution was started.": "代理配置已更新。未启动 AI 执行。",
      "Read-only: only Owner or Admin can create or update agent profiles.": "只读：只有所有者或管理员可以创建或更新代理配置。",
      "Loading agent profiles…": "正在加载代理配置…",
      "Organization-scoped agent registry loaded. Profiles are idle configuration; no model has been called.": "组织范围内的代理列表已加载。配置仅处于空闲状态，未调用任何模型。",
      "Creating agent profile…": "正在创建代理配置…",
      "Agent profile created. No AI model was called and no task was run.": "代理配置已创建。未调用 AI 模型，也未运行任务。",
      "Optional details and acceptance criteria": "可选详情和验收标准",
      "No workflow plans yet. Create a plan and submit it for Owner approval.": "尚无工作流计划。创建计划并提交给所有者审批。",
      "No additional instructions.": "没有其他说明。",
      "Read-only: your role cannot create workflow plans.": "只读：您的角色无权创建工作流计划。",
      "Loading workflow plans…": "正在加载工作流计划…",
      "Plans are approval-gated. Approval does not start AI or execute tasks.": "计划受审批控制。审批不会启动 AI 或执行任务。",
      "A workflow can contain at most 12 steps.": "一个工作流最多可包含 12 个步骤。",
      "Workflow submitted for Owner approval. Tasks are pending and no AI execution was started.": "工作流已提交给所有者审批。任务处于待处理状态，未启动 AI 执行。",
      "Role updated.": "角色已更新。",
      "Member status updated. Non-active accounts have all sessions revoked.": "成员状态已更新。非活动账户的所有会话均已撤销。",
      "Loading workspace security…": "正在加载工作区安全信息…",
      "Workspace access controls loaded.": "工作区访问控制已加载。",
      "Share the temporary password securely; it is not shown again.": "请安全地分享临时密码；该密码不会再次显示。"
,
      "English": "英语",
      "Research": "研究",
      "Architecture": "架构",
      "Coding": "编码",
      "Quality Assurance": "质量保证",
      "Security": "安全",
      "Deployment": "部署",
      "Product": "产品",
      "Documentation": "文档",
      "Project": "项目",
      "Steps": "步骤",
      "Owner setup is locked until the account owner configures the OWNER_BOOTSTRAP_KEY Worker secret. No default password or public setup key is provided.": "所有者初始化已锁定，直到账户所有者配置 OWNER_BOOTSTRAP_KEY Worker 密钥。系统不提供默认密码或公开初始化密钥。",
      "Member permissions updated.": "成员权限已更新。"
,
      "Safe defaults: AI execution OFF, paid models OFF, approval ON, and $0 budgets. Budget policy will be enforced by the future agent runtime before provider calls.": "安全默认设置：AI 执行关闭、付费模型关闭、审批开启、预算为 $0。未来的代理运行时将在调用提供商前强制执行预算策略。"
    }
  };
  const supported = new Set(["en","km","zh"]);
  const storageKey = "aide.interface-language.v1";
  const normalize = value => String(value || "").trim().replace(/\\s+/g," ");
  let current = "en";
  function translateText(text) {
    const key = normalize(text);
    const exact = dictionaries[current]?.[key];
    if (exact !== undefined) return exact;
    if (current === "en") return text;
    const patterns = [
      [/^Welcome, (.+)$/, name => current === "km" ? `សូមស្វាគមន៍, ${name}` : `欢迎，${name}`],
      [/^(\\d+) member(s?)$/, (count, plural) => current === "km" ? `${count} សមាជិក` : `${count} 位成员`],
      [/^(\\d+) project(s?)$/, (count, plural) => current === "km" ? `${count} គម្រោង` : `${count} 个项目`],
      [/^(\\d+) agent(s?)$/, (count, plural) => current === "km" ? `${count} Agent` : `${count} 个代理`],
      [/^(\\d+) workflow(s?)$/, (count, plural) => current === "km" ? `${count} Workflow` : `${count} 个工作流`],
      [/^@(.+) · (\\d+) active session\\(s\\)$/, (name, count) => current === "km" ? `@${name} · ${count} Session សកម្ម` : `@${name} · ${count} 个活动会话`],
      [/^Revoke all sessions for @(.+)\\?$/, name => current === "km" ? `ដក Session ទាំងអស់របស់ @${name} ឬ?` : `撤销 @${name} 的所有会话？`],
      [/^(\\d+) session\\(s\\) revoked\\.$/, count => current === "km" ? `បានដក Session ចំនួន ${count}។` : `已撤销 ${count} 个会话。`],
      [/^Remaining: (.+)$/, amount => current === "km" ? `នៅសល់៖ ${amount}` : `剩余：${amount}`],
      [/^Archive project “(.+)”? Its tasks and artifacts will be retained\\.$/, name => current === "km" ? `ដាក់គម្រោង “${name}” ក្នុងបណ្ណសារ? Tasks និង Artifacts របស់វានឹងត្រូវបានរក្សាទុក។` : `归档项目“${name}”？其任务和产物将保留。`],
      [/^Reject this workflow plan\\? Its pending tasks will be cancelled\\.$/, () => current === "km" ? `បដិសេធ Workflow Plan នេះ? Tasks ដែលកំពុងរង់ចាំនឹងត្រូវបានបោះបង់។` : `拒绝此工作流计划？其待处理任务将被取消。`],
      [/^Revoke every active session for @(.+)$/, name => current === "km" ? `ដក Session សកម្មទាំងអស់របស់ @${name}` : `撤销 @${name} 的所有活动会话`],
      [/^(\\d+) session\\(s\\)\\.$/, count => current === "km" ? `Session ចំនួន ${count}។` : `${count} 个会话。`],
      [/^Created (.+) · Expires (.+)$/, (name, expires) => current === "km" ? `បង្កើត ${name} · ផុតកំណត់ ${expires}` : `创建于 ${name} · 到期 ${expires}`],
      [/^Created (.+) · started (.+) · expires (.+)$/, (name, started, expires) => current === "km" ? `បង្កើត ${name} · ចាប់ផ្តើម ${started} · ផុតកំណត់ ${expires}` : `创建于 ${name} · 开始于 ${started} · 到期 ${expires}`],
      [/^(.+) · stored encrypted, not verified$/, name => current === "km" ? `${name} · បានអ៊ិនគ្រីបរក្សាទុក មិនទាន់ផ្ទៀងផ្ទាត់` : `${name} · 已加密保存，尚未验证`],
      [/^(.+)\\. No AI execution was started\\.$/, message => current === "km" ? `${message}។ មិនមាន AI Execution ត្រូវបានចាប់ផ្តើមទេ។` : `${message}。未启动 AI 执行。`],,
      [/^Created @(.+)\\. Share the temporary password securely; it is not shown again\\.$/, name => current === "km" ? `បានបង្កើត @${name}។ សូមចែករំលែកពាក្យសម្ងាត់បណ្ដោះអាសន្នដោយសុវត្ថិភាព ព្រោះវានឹងមិនបង្ហាញម្តងទៀតទេ។` : `已创建 @${name}。请安全地分享临时密码；该密码不会再次显示。`],
      [/^Revoked (\\d+) session\\(s\\)\\.$/, count => current === "km" ? `បានដក Session ចំនួន ${count}។` : `已撤销 ${count} 个会话。`],,
      [/^Created @(.+)$/, name => current === "km" ? `បានបង្កើត @${name}` : `已创建 @${name}`]
    ];
    for (const [pattern, render] of patterns) {
      const match = key.match(pattern);
      if (match) return render(...match.slice(1));
    }
    return text;
  }
  function translateTree(root) {
    if (!root) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const node of nodes) {
      const original = node.__aideOriginalText ?? node.nodeValue;
      if (node.__aideOriginalText === undefined) node.__aideOriginalText = original;
      const leading = original.match(/^\\s*/)?.[0] || "";
      const trailing = original.match(/\\s*$/)?.[0] || "";
      const core = original.trim();
      node.nodeValue = core ? leading + translateText(core) + trailing : original;
    }
    root.querySelectorAll?.("[placeholder]").forEach(el => {
      if (el.dataset.aideOriginalPlaceholder === undefined) el.dataset.aideOriginalPlaceholder = el.getAttribute("placeholder");
      const original = el.dataset.aideOriginalPlaceholder;
      el.setAttribute("placeholder", translateText(original));
    });
    root.querySelectorAll?.("[aria-label]").forEach(el => {
      if (el.dataset.aideOriginalAria === undefined) el.dataset.aideOriginalAria = el.getAttribute("aria-label");
      el.setAttribute("aria-label", translateText(el.dataset.aideOriginalAria));
    });
  }
  function setLanguage(language) {
    current = supported.has(language) ? language : "en";
    document.documentElement.lang = current;
    document.documentElement.dir = "ltr";
    try { localStorage.setItem(storageKey,current); } catch (_) {}
    const select = document.getElementById("language-select");
    if (select && select.value !== current) select.value = current;
    translateTree(document.body);
    document.dispatchEvent(new CustomEvent("aide:languagechange",{detail:{language:current}}));
  }
  function initialize() {
    let saved = "";
    try { saved = localStorage.getItem(storageKey) || ""; } catch (_) {}
    const browser = (navigator.languages?.[0] || navigator.language || "en").toLowerCase().split("-")[0];
    setLanguage(supported.has(saved) ? saved : supported.has(browser) ? browser : "en");
    const select = document.getElementById("language-select");
    select?.addEventListener("change",() => setLanguage(select.value));
    const observer = new MutationObserver(records => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (node.nodeType === Node.TEXT_NODE) {
            const original = node.nodeValue || "";
            const lead = original.match(/^\\s*/)?.[0] || "";
            const trail = original.match(/\\s*$/)?.[0] || "";
            node.__aideOriginalText = original;
            const core = original.trim();
            if (core) node.nodeValue = lead + translateText(core) + trail;
          } else if (node.nodeType === Node.ELEMENT_NODE) translateTree(node);
        }
      }
    });
    observer.observe(document.body,{childList:true,subtree:true});
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded",initialize,{once:true});
  else initialize();
})();