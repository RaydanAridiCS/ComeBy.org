# Security audit summary, 2026-12-18

## What was checked

All of the code on `main`: 22 pages, 4 layouts, 19 route handlers, 33 server actions, the sign-in setup, every database query, the Docker and CI files, the browser bundle, and the full git history for leaked secrets. Three reviewers read one area each (sign-in and access, input and data, infrastructure); every finding was then checked again in the code before anything was changed. Scanners: gitleaks, pnpm audit, Trivy. The live site was checked read-only (TLS, headers, exposed files, DNS and email records).

## What was found

| Severity | Found | Fixed | Open or manual |
|---|---|---|---|
| Critical | 0 | 0 | 0 |
| High | 0 | 0 | 0 |
| Medium | 3 | 3 | 0 |
| Low | 21 | 15 | 6 |
| Info | 17 | 11 | 6 |
| **Total** | **41** | **29** | **12** |

Nothing critical or high. No leaked secret in the code, the build output or the history. No way was found to read or change another host's events, guests or comments.

The three medium findings were about abuse rather than data access: public endpoints that read a body of any size, an RSVP limit that a script could reset (which also let the form send confirmation emails to any address), and a password reset that left other devices signed in.

## What was fixed

29 findings, including all three medium ones: see [03-fixes-index.md](03-fixes-index.md). Each fix has a test where the project has a test setup for it.

## What is left

12 items need a decision, a dashboard setting or more work. They are listed in the private report (git-ignored), with steps.

## Risk

- **Before:** moderate. Access control was sound, but a single anonymous client could exhaust memory or the email quota, and a lost device stayed signed in after a reset.
- **After the fixes are deployed:** low. What remains is hardening (image and action pinning, an IPv6 grouping decision, two account-safety improvements) and two settings outside the code (minimum TLS version, a DMARC record).

The live site still runs the code from before this audit: nothing has been pushed. Re-run `docs/security/live-check.sh` after deploying.

## How it was verified

- `pnpm run check` (lint, types, 355 unit tests, contrast): passed.
- `pnpm run test:integration` against a throwaway Postgres: 59 passed.
- `pnpm run build`: passed.
- `pnpm run test:e2e` (desktop and mobile) on the fixed build: 207 passed, 3 skipped, 0 failed (desktop 104, phone 103; the phone half was rerun on its own after the machine ran low on memory).
- Scanners after the fixes: gitleaks clean, dependency audit unchanged (one moderate, development only).
