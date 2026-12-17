# Architecture decision records

Short notes explaining *why* a big decision was made, so future contributors don't have to guess. Add a new numbered file when you make a decision that would be expensive to reverse.

| # | Decision |
|---|---|
| [0001](0001-nextjs-cache-components.md) | Next.js 16 with Cache Components |
| [0002](0002-repository-pattern.md) | Repository pattern with injected service dependencies |
| [0003](0003-postgres-for-everything.md) | PostgreSQL for data, jobs and rate limits (no Redis) |
| [0004](0004-guests-without-accounts.md) | Guests without accounts: per-event edit credentials |
| [0005](0005-i18n-single-locale.md) | next-intl with a fixed locale for now |
| [0006](0006-typescript-service-worker.md) | Service worker written in TypeScript |
| [0007](0007-agpl-license.md) | AGPL-3.0 license |
| [0008](0008-error-reporting-without-sdk.md) | Error reporting to a Sentry-compatible server, without an SDK |
| [0009](0009-csp-without-nonces.md) | Content-Security-Policy without nonces |
| [0010](0010-operators-by-email-allowlist.md) | Operators identified by an email allowlist |
| [0011](0011-reminders-by-sweep.md) | Guest reminders by periodic sweep, not per-event delayed jobs |
| [0012](0012-better-auth.md) | Better Auth with database sessions and no cookie cache |
| [0013](0013-email-adapter-and-suppression.md) | Email behind an adapter, with categories and a suppression list |
| [0014](0014-storage-adapter.md) | File storage behind an adapter; exports are generated live, never stored |
| [0015](0015-rate-limits-and-client-ip.md) | Fixed-window rate limits in PostgreSQL, keyed by hashed network |
| [0016](0016-migrations-on-boot.md) | Migrations run when the server starts |
| [0017](0017-pnpm-no-git-hooks.md) | pnpm, and no git hooks |
| [0018](0018-guest-data-retention.md) | Guest contact details are deleted 90 days after an event |
| [0019](0019-service-worker-network-only.md) | Service worker: network only, one offline page, hosts only |
| [0020](0020-realtime-dashboard-sse.md) | Realtime dashboard with server-sent events and Postgres LISTEN/NOTIFY |
| [0021](0021-waitlist-oldest-who-fits.md) | Guest limit and waitlist: the oldest guest who fits moves up, under the event's row lock |
| [0022](0022-comments-wall.md) | Comments wall: off by default, only with names shown, deleted with the guest data |
