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
    }
  };
  const supported = new Set(["en","km","zh"]);
  const storageKey = "aide.interface-language.v1";
  const normalize = value => String(value || "").trim().replace(/\\s+/g," ");
  let current = "en";
  function translateText(text) {
    const key = normalize(text);
    return dictionaries[current]?.[key] ?? text;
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