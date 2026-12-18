# Security baseline

The controls every release should meet, and where the site stands as of the 2026-12-18 audit. Update the status column after each audit.

| Control | Baseline | Status | Notes |
|---|---|---|---|
| Security headers | CSP, HSTS, nosniff, framing, Referrer-Policy, Permissions-Policy, COOP; no version banners | Partially | All set in `next.config.ts`; COOP and the www redirect reach production with the next deploy |
| Secrets | None in code, history or the browser bundle; server-only values never reach client code | Met | gitleaks clean; `src/env.ts` separates server and client values; example secret refused in production |
| Authentication | Hashed passwords, verified email, rate limits, no account enumeration, sessions revocable | Met | Better Auth; reset signs out every device; sessions looked up on every request |
| Authorization | Every action and route checks the caller and ownership on the server | Met | 33 actions and 19 handlers reviewed; ownership in services |
| Input validation | Schema validation at every boundary, with length limits | Met | Zod everywhere, server-side caps added in this audit |
| Rate limiting and abuse | Limits on sign-up, sign-in, reset, public forms and anything that sends email | Partially | In place; IPv6 grouping is an open decision |
| Webhooks | Signature or secret, constant-time, replay window, size cap | Met | Svix signature with 5-minute tolerance, bearer secret, body capped |
| Uploads | Type checked by content, size limit, random names, re-encoded | Met | Checked by content, 5 MB, random names, WebP output, rate-limited |
| Dependencies | No known high or critical advisories; lockfile committed; audits automated | Partially | No high or critical; audit on push only, no update bot |
| Docker and hosting | Pinned non-root image, minimal ports, no secrets in layers | Partially | Non-root, multi-stage, health check; images pinned by tag, not digest |
| CI/CD | Least-privilege token, pinned actions, no untrusted triggers | Partially | Read-only token, no stored credentials; actions pinned by tag |
| TLS | TLS 1.2+ only, valid certificate, HSTS | Partially | Certificate and HSTS fine; the edge still accepts TLS 1.0 and 1.1 |
| DNS and email | SPF, DKIM, DMARC enforcing, CAA, no dangling records | Partially | SPF, DKIM and CAA present; DMARC missing |
| Monitoring | Errors reported with personal data removed; security contact published | Met | Scrubbed error reports, CSP reports, security.txt |
| Backups | Automatic, tested restores | Not verified | Outside the code; see the operations guide and the private checklist |

Status: **Met**, **Partially**, **Not met**, **N/A**, or **Not verified** (cannot be seen from the code).
