# AI Development Ecosystem

A Cloudflare-first, free-tier-conscious autonomous multi-agent software engineering platform. This repository currently contains a production-deployed control-plane foundation and a safety-locked AI task-planning/orchestration foundation. It is **not yet a fully autonomous AI development service**.

## Production architecture

- Cloudflare Worker with Static Assets and Cloudflare D1.
- Responsive web application and installable PWA shell.
- Username/password authentication, one-time Owner bootstrap, PBKDF2-SHA256 password hashing, hashed session tokens, secure HttpOnly cookies, login throttling, and authentication audit events.
- Organization-scoped memberships, roles, sessions, projects, agents, workflows, approvals, provider configuration, usage policies, execution records, and audit history.
- Encrypted provider credential storage; credentials are not returned to browser clients.
- Organization isolation and database integrity migrations, including last-active-Owner protection.
- GitHub Actions static checks, regression tests, localization checks, Worker bundle validation, and protected-endpoint smoke tests.

## AI task lifecycle: current limits

The platform includes deterministic task planning, model routing, durable task-plan persistence, dependency/context handoff, a sequential specialist coordinator, a Workers AI adapter, and a free-tier quota-reservation guard.

These components do **not** mean production AI execution is enabled:

- Production AI execution remains globally locked.
- No model inference is called by the production assistant route.
- The specialist coordinator is not wired to a production execution route.
- The isolated runtime executor is not yet production-enabled.
- No paid fallback is permitted.
- Workflow approval records authorization to proceed through the workflow; it does not itself execute tasks.
- Free-tier execution must remain blocked until an authoritative, sufficiently fresh quota signal and fail-closed enforcement are available, and the Owner has explicitly approved free-only inference.

Do not enable live inference, add paid provider calls, or weaken execution gates merely to make a readiness check pass.

## First-time Owner setup

The production D1 database currently has an initialized Owner, organization, active membership, and session. The setup flow is one-time and should not be repeated against an initialized production database.

For a new environment:

1. Configure a unique high-entropy `OWNER_BOOTSTRAP_KEY` as an encrypted Worker secret.
2. Configure the credential-encryption secret required by the Worker.
3. Open the application and complete the one-time Owner setup form.
4. Store the Owner credentials securely. Never put bootstrap keys or provider secrets in source control or browser code.

## Local development

Requirements: Node.js 22+, npm 10+, Wrangler authentication.

```bash
npm install
npm run db:apply:local
npm run dev
```

## Verification and release policy

A release is verified only when all of the following refer to the exact same latest `main` commit:

1. GitHub Actions static checks and regression tests pass.
2. The Cloudflare Workers Build succeeds for that exact commit.
3. The deployed Worker version is confirmed and receives 100% production traffic.
4. Health, release identity, and protected endpoint checks pass.
5. Required D1 migrations are applied and verified.

Automated endpoint tests are not a substitute for authenticated end-to-end browser testing or physical-device testing. Do not claim either unless it was actually performed.

## Current completion status

The production control-plane and security-tested workflow foundation are deployed. The latest repository baseline checked on 2026-12-26 is:

- Main commit: `9d68caa76fa7d88487bad501d1d90c9670f71bc2`.
- GitHub Actions CI run: `#365` — completed successfully for that exact commit. Its `static-checks` job includes TypeScript, Worker bundle validation, localization and Thai-script policy, AI execution safety, database integrity, authenticated local Worker E2E, and production protected-endpoint smoke checks.
- Cloudflare Worker version: `150` — the latest deployment currently serves 100% of production traffic.
- Worker Version ID: `b14e2846-4102-43b1-801a-12b7d2e63d61`.
- Worker Deployment ID: `9ee8d76b-1850-4633-ae60-9ce6a72dfdfa` (source: Wrangler; 100% assigned to version 150).
- D1 migration ledger: through `0019_database_last_active_owner_invariant.sql`.
- Production identity state: initialized Owner, organization, active membership, and active session.
- PR `#50` changed the Worker execution-graph validation and regression tests. Worker version 150 was uploaded and deployed after that merge. However, the deployed version metadata currently has no `workers/commit_sha` annotation, and CI's health check compares a static release label. Therefore the successful CI run proves the repository commit passed its checks, and Cloudflare confirms version 150 is serving 100% traffic, but the exact source-commit-to-deployed-bundle provenance is **not yet proven**. Keep that as an open release-gate item.

### Verified automated coverage

The isolated local Worker + D1 end-to-end suite now covers:

- One-time Owner bootstrap, secure session cookies, login/password verification, logout, expiry, and session revocation.
- Login throttling, same-origin mutation protection, and Owner/Admin/Developer/Viewer permission boundaries, including Admin project/agent management and explicit protection of Owner accounts and AI policy.
- Multi-organization login selection and organization-bound project isolation.
- Workflow approval, duplicate/stale decision rejection, rejection cleanup, concurrent approve/reject races, and Owner-only dry-run enqueue.
- No live AI provider calls or paid fallback during these tests.

The supported UI locales are currently English (`en`), Khmer (`km`), and Simplified Chinese (`zh`). Their current dictionary and static UI-string parity checks pass. This is not a claim that every world language is supported. Thai language and Thai script remain prohibited everywhere.

### Remaining release blockers

1. Complete browser-based authenticated end-to-end review of the full UI and user journeys. Automated Worker tests do not substitute for browser/device testing; no physical iPhone test is claimed.
2. Finish the broader security review of all mutation, credential, scheduled execution, and concurrency paths, including independent review of the production execution boundary. Credential E2E now includes cross-organization visibility/deletion checks and rejects common unsafe custom endpoint forms; DNS resolution/rebinding checks are still required before any outbound custom-endpoint request is implemented.
3. Build and security-review a production-isolated task executor with resource bounds, network/secret isolation, cancellation, retries, artifacts, and auditability. Keep it disabled until the design and cost are explicitly approved. Cloudflare's current [Containers pricing](https://developers.cloudflare.com/containers/platform/pricing/) lists no Containers usage on Workers Free; usage is included with the $5/month Workers Paid plan and can incur additional usage charges. No paid container service has been enabled.
4. Keep production AI inference locked until a sufficiently fresh, authoritative free-tier quota signal and fail-closed enforcement are available, and the Owner explicitly approves free-only inference. No paid fallback is permitted.
5. Define any additional target locales before expanding beyond `en`, `km`, and `zh`; translations must be complete and pass dictionary/UI parity. Thai remains prohibited.
6. Run the final release gate against the exact latest `main` SHA, verify its Worker version and 100% traffic, and verify required D1 migration state.

Do not describe the entire ecosystem as complete until these blockers are closed. Free-first operation, tenant isolation, no secret exposure, no paid fallback, explicit AI approval, and the Thai-script prohibition are release invariants.
