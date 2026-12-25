# AI Development Ecosystem

A Cloudflare-first, free-tier-conscious autonomous multi-agent software engineering platform. The current release is an operational foundation: identity and access control, provider configuration, usage policy, projects, approval-based workflows, and security visibility. Autonomous task execution is not enabled merely by approving a workflow.

## Current capabilities

- Cloudflare Workers with Static Assets and a Cloudflare D1 application database
- Responsive web application and installable PWA shell
- One-time Owner bootstrap and username/password authentication
- PBKDF2-SHA256 password hashing, hashed session tokens, secure HttpOnly cookies, login throttling, and authentication audit events
- Provider catalog and encrypted provider-credential support
- Organization-scoped AI usage policy, budgets, and usage ledger
- Project management with private-by-default repository metadata
- Multi-step workflow creation and explicit approve/reject decisions
- Security & Access Center for organization members, sessions, role/status administration, and audit history
- GitHub Actions static checks and production Worker smoke tests

**Workflow safety:** approving a workflow records the approval; it does not start execution. Execution infrastructure and its policy gates must be implemented and verified separately.

## Requirements

- Node.js 22+
- npm 10+
- Cloudflare account with Workers and D1 access
- Wrangler authentication for deployment

## Local development

```bash
npm install
npm run db:apply:local
npm run dev
```

## Cloudflare setup

The production D1 database is named `ai-development-ecosystem`. Its binding is configured in `wrangler.jsonc`.

Before deploying, set a unique high-entropy bootstrap secret in the Worker environment. Never commit it to GitHub or place it in frontend code.

```bash
npx wrangler secret put OWNER_BOOTSTRAP_KEY
npm run deploy
```

Alternatively, add `OWNER_BOOTSTRAP_KEY` as an encrypted Worker secret in the Cloudflare dashboard. Open the site and use the one-time Owner setup screen. Create a unique username and a password of at least 12 characters. Bootstrap automatically closes after the first account is created.

Do not add AI provider keys to source control. Store provider credentials using the encrypted credential flow. Paid APIs and paid models must remain disabled unless explicitly enabled by the Owner and allowed by the organization's policy.

## Security principles

- Deny by default and enforce organization scoping on protected operations.
- Never expose secrets to browser code, logs, or generated code.
- First Owner creation is one-time and protected by a Worker secret.
- Passwords are hashed with PBKDF2-SHA256; sessions store only token hashes.
- Authentication writes are audited and repeated login failures are throttled.
- Keep build execution isolated from the control plane.
- Require explicit policy approval for destructive and production actions.
- Workflow approval is distinct from permission to execute tasks.

## Production verification snapshot

Last checked on 2026-12-25:

- GitHub Actions static checks, Worker bundle dry run, browser JavaScript syntax validation, and production endpoint smoke tests passed for the then-current `main` revision.
- Cloudflare Workers Builds successfully deployed that revision, with 100% traffic on the verified Worker version.
- The production D1 migration ledger confirms migrations `0001_initial.sql` through `0006_projects_code.sql` are applied.
- A read-only D1 integrity check reported no foreign-key violations.
- The production Worker has its D1 and static-assets bindings. The encrypted `OWNER_BOOTSTRAP_KEY` and credential-encryption configuration are checked by the production smoke tests.
- The last account-count check found no Owner, user, organization, or membership records. Complete the one-time Owner setup from the website before using authenticated workspace features.
- Public Worker Preview URLs are disabled. Automatic builds use the dedicated `ai-development-ecosystem-deploy` credential.
- Authenticated browser-based workflows and full end-to-end execution tests remain unverified. Do not treat the platform as complete until those tests pass.

Re-run the repository CI workflow and confirm the Cloudflare deployment corresponds to the exact latest `main` commit after every change. Do not infer physical-device or visual browser testing from automated checks.
