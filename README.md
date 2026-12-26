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

The production control-plane foundation is deployed. The latest verified baseline recorded for this status update is:

- Main commit: `8408f73459b573d81d8a2bf64489fd0f7ebfa3c6`
- GitHub CI run: `#321` — successful.
- Cloudflare Workers Build: successful for the same commit.
- Worker version: `140` — 100% traffic.
- D1 migration ledger: through `0019_database_last_active_owner_invariant.sql`.
- Production identity state: one initialized Owner, one organization, one active membership, and an active session.

The remaining release blockers are:

1. Complete authenticated end-to-end tests for Owner bootstrap (new isolated test database), login/logout/session expiry, organization switching/isolation, role permissions, workflow approval, and execution controls.
2. Finish the security review of every mutation path, including execution events/attempts and concurrency boundaries.
3. Implement and verify a production-isolated executor with explicit approval, bounded resources, cancellation, retries, artifact handling, and auditability. Keep it disabled until its security gates pass.
4. Establish a trustworthy quota-enforcement signal for Workers AI. Aggregated or sampled analytics and delayed billing reports must not be treated as real-time hard limits.
5. Complete language parity checks for every advertised locale. Thai language and Thai script are prohibited throughout the repository and product.
6. Run the full release gate against the final commit and verify the matching Cloudflare deployment.

Do not describe the entire ecosystem as complete until these blockers are closed. Free-first operation, tenant isolation, no secret exposure, no paid fallback, and the Thai-script prohibition are release invariants.
