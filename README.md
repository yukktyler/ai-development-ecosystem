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

The production control-plane, model registry, task-planning, collaboration, and safety foundations are deployed. The latest verified release baseline on 2026-12-26 is:

- Main commit: `a78c65a15a9c93aeb7226352b00610c33667b8d5`.
- GitHub Actions CI run: [#409](https://github.com/yukktyler/ai-development-ecosystem/actions/runs/51894676528) — completed successfully for this exact SHA. All 38 steps passed, including TypeScript, Worker bundle validation, localization and Thai-script policy, registry/router/collaboration checks, fail-closed execution-gate checks, authenticated local Worker security E2E, production endpoint smoke tests, and deployed release/protected-endpoint verification.
- Cloudflare Worker version: `164` — receives 100% of production traffic.
- Worker Version ID: `9b333b20-b834-4792-837d-b2983d2b45d1`.
- Worker Deployment ID: `e9dbc198-ac98-4708-af7a-c6a7174bc634`.
- Worker version tag and deployment source commit: `a78c65a15a9c93aeb7226352b00610c33667b8d5`, matching the exact Main commit.
- Production D1 migration ledger: `0001_initial.sql` through `0020_public_ai_model_catalog.sql`, verified directly against production.
- Open pull requests: none at the time of this verification.

### What is implemented

- Production Cloudflare Worker + Static Assets + D1 control plane and responsive PWA shell.
- Authentication, organization/tenant isolation, role-based authorization, encrypted credential storage, audit events, and database integrity safeguards.
- Public model catalog and unified registry/explorer foundations. Catalog entries remain catalog-only unless separately and safely enabled.
- Deterministic task planning, routing previews, durable task state, dependency/context handoff, sequential specialist coordination, mechanical quality checks, and workspace manifest foundations.
- Workers AI adapter and quota-reservation/preflight foundations, tested without production inference.
- CI checks for Thai-script prohibition, localization dictionary integrity, execution safety, tenant boundaries, and protected production endpoints.

### Remaining work and hard blockers

1. **Authenticated browser E2E and UX review:** complete real browser-based journeys across the full application, including responsive/mobile browser behavior. Current CI validates the Worker/API and protected endpoints; it does not constitute a complete browser UI review. No physical iPhone test is claimed.
2. **Independent security review:** obtain a separate review of credential handling, mutation boundaries, scheduled execution, concurrency, tenant isolation, and any future execution runtime. Before introducing outbound custom endpoints, implement and review DNS resolution/rebinding defenses.
3. **Production-isolated project executor:** design and build a sandbox with resource limits, network and secret isolation, cancellation, timeouts/retries, artifact handling, and auditability. Keep it disabled until security-reviewed and any cost is explicitly approved. Cloudflare Containers are not a free Workers feature; no paid container service is enabled.
4. **Real AI inference:** remains globally locked. The production assistant route does not call a model, and the specialist coordinator is not wired to a production execution route. Do not enable inference until an authoritative, sufficiently fresh quota signal and fail-closed enforcement are available **and** the Owner explicitly approves free-only inference. No paid fallback is allowed.
5. **Quota assurance:** current reservation/preflight logic is not proof of real-time billable quota. Delayed or sampled usage data cannot safely guarantee a no-overage ceiling; keep the gate closed rather than infer available quota.
6. **Localization expansion:** currently supported locales are English (`en`), Khmer (`km`), and Simplified Chinese (`zh`). Add further languages only when target locales are defined and full dictionary/UI parity is tested. Thai language and Thai script are prohibited everywhere.
7. **Release discipline:** every future release must again pass CI, match the deployed Worker version tag/source SHA, receive 100% traffic, pass production endpoint/protected-route checks, and have required D1 migrations verified on the same latest Main SHA.

### Safety and release invariants

- Free-first operation; no paid services, APIs, models, or overages without explicit approval.
- No live provider execution or autonomous project execution while the execution gate is locked.
- No paid fallback, secret exposure, cross-tenant access, or Thai language/script.
- Automated tests are not represented as full browser or physical-device testing.
- Do not describe the ecosystem as a fully autonomous AI development service until all remaining work and blockers above are closed.
