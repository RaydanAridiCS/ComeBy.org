# Stack and scope, 2026-12-18

## Stack detected

| Area | What |
|---|---|
| Framework | Next.js 16.4.6, App Router, Cache Components, Turbopack, standalone output; React 19.3.1 |
| Language and tools | TypeScript (strict), Biome, Vitest, Playwright; pnpm 11.5.0 (`packageManager`), Node 24 |
| Data | PostgreSQL 18 through Drizzle ORM 0.45 (repositories only), pg-boss for background jobs |
| Auth | Better Auth 1.7.30: email and password with verification, optional Google; sessions in the database, no cookie cache; operators by `ADMIN_EMAILS` allowlist |
| Guests | No accounts: a random edit credential per response, kept as a hash, in an httpOnly cookie and an emailed private link |
| Integrations | Resend or SMTP for email (inbound bounce webhook), Cloudflare Turnstile, Web Push (VAPID), Sentry-compatible error reporting, optional self-hosted Umami, S3-compatible storage or local disk |
| Infra | Dockerfile (multi-stage, non-root, health check), `docker-compose.yml` (development), `docker-compose.prod.yml` (reference), GitHub Actions CI; hosted with Coolify behind Cloudflare |
| Environment | `src/env.ts` validates every variable; only six `NEXT_PUBLIC_*` values reach the browser |
| Sensitive data | Guests' names, phone numbers and emails, and hosts' accounts. Users must be 13 or older (16 where the law says so). No payments |

## In scope

All application code, configuration, Docker and CI files, dependencies and lockfile, the built output, the git history, and a read-only check of the live domain (comeby.org and www.comeby.org, plus DNS for one subdomain the repository names).

## Not in scope, or not verified

- No active testing of the live site: no sign-in attempts, form posts, rate-limit tests, injection or scanners against it.
- Coolify, Hetzner firewall, Cloudflare and backup settings were not visible from the code; they are in the private checklist.
- Behaviour on a real phone and with each browser's push service.
- Whether Google ever reports `email_verified=false` for an address someone chooses (SEC-005 removes the dependency on it anyway).
