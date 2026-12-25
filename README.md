# AI Development Ecosystem

A Cloudflare-first, free-tier-conscious autonomous multi-agent software engineering platform.

## Phase 1 foundation

- Cloudflare Workers + Static Assets
- Cloudflare D1 database
- TypeScript API foundation
- PWA-ready responsive web shell
- Versioned database migrations
- GitHub Actions checks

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

```bash
npx wrangler login
npm run db:apply:remote
npm run deploy
```

Do not add API keys to source control. Use `wrangler secret put SECRET_NAME` for secrets.

## Current status

Phase 1 foundation is being established. Provider integrations, autonomous agents, authentication, code execution, and production deployment are not considered complete until implemented and tested.

## Security principles

- Deny by default.
- Never expose secrets to browser code or generated code.
- Keep build execution isolated from the control plane.
- Require explicit policy approval for destructive and production actions.
- Record security-relevant actions in audit logs.
