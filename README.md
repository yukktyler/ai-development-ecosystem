# AI Development Ecosystem

A Cloudflare-first, free-tier-conscious autonomous multi-agent software engineering platform.

## Foundation release 0.2.0

- Cloudflare Workers + Static Assets
- Cloudflare D1 application database
- Responsive web/PWA shell
- Owner first-run bootstrap and username/password login
- PBKDF2-SHA256 password hashing
- Hashed, HttpOnly, Secure, SameSite session cookies
- Login throttling and authentication audit events
- Versioned database migrations
- GitHub Actions static-check workflow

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

Do not add AI provider keys to source control. Use encrypted Worker secrets for provider credentials. Paid APIs remain disabled unless explicitly enabled by the Owner.

## Security principles

- Deny by default.
- Never expose secrets to browser code or generated code.
- First Owner creation is one-time and protected by a Worker secret.
- Passwords are hashed with PBKDF2-SHA256; sessions store only token hashes.
- Authentication writes are audited and repeated login failures are throttled.
- Keep build execution isolated from the control plane.
- Require explicit policy approval for destructive and production actions.

## Verification status

The source and D1 schema have been updated, but production Worker deployment and end-to-end authentication tests are still pending. GitHub Actions currently reports failed jobs without runner step details; do not treat CI as passing until a successful run is recorded for the latest `main` commit.
