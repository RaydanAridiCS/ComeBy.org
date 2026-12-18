# Live site check, 2026-12-18

Read-only, with `docs/security/live-check.sh` (GET and HEAD only, one request a second, about 30 requests). **This is the state before the fixes in this audit are deployed**: the live site runs older code.

| Check | Result |
|---|---|
| Certificate valid and chain verifies | Pass |
| TLS 1.2 and 1.3 accepted | Pass |
| TLS 1.0 and 1.1 refused | Needs action: see the private report |
| HTTP redirects to HTTPS | Pass |
| www redirects to the main address | Needs action: fixed in code, waiting for a deploy |
| HSTS (two years, includeSubDomains, preload) | Pass |
| Content-Security-Policy, nosniff, framing, Referrer-Policy, Permissions-Policy | Pass (home page, 404 page, static file) |
| Cross-Origin-Opener-Policy | Needs action: fixed in code, waiting for a deploy |
| No X-Powered-By or version banner | Pass |
| CORS does not trust other origins | Pass |
| `/dashboard` and `/admin` need sign-in | Pass |
| No cookies on public pages | Pass |
| No exposed `.env`, `.git`, `package.json`, build files, API explorers or source maps | Pass |
| `robots.txt` names no private paths | Pass |
| `security.txt` | Needs action: added in this audit, waiting for a deploy |
| Error pages show no stack trace | Pass |
| SPF, DKIM, CAA | Pass |
| DMARC | Needs action: see the private report |
| No dangling DNS for subdomains in the repository | Pass |

**Total:** 44 passed, 7 need action (3 of them are fixed in code and only need a deploy).
