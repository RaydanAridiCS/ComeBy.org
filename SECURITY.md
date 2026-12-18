# Security policy

Comeby holds guests' names, phone numbers and emails, so we take security seriously. How the app protects them is described in [docs/security.md](docs/security.md).

## Latest audit

**18 December 2026.** Every route, server action and query, the sign-in setup, Docker and CI, the browser bundle and the full git history were reviewed, with gitleaks, Trivy and pnpm audit alongside.

| Severity | Found | Fixed |
|---|---|---|
| Critical | 0 | 0 |
| High | 0 | 0 |
| Medium | 3 | 3 |
| Low | 21 | 15 |
| Info | 17 | 11 |

Fixed: SEC-001, SEC-002, SEC-003, SEC-004, SEC-005, SEC-006, SEC-007, SEC-008, SEC-009, SEC-010, SEC-011, SEC-012, SEC-013, SEC-014, SEC-015, SEC-016, SEC-017, SEC-018, SEC-019, SEC-020, SEC-021, SEC-022, SEC-023, SEC-024, SEC-025, SEC-026, SEC-027, SEC-028, SEC-029. Each has its own page in [docs/security/audits/2026-12-18/](docs/security/audits/2026-12-18/03-fixes-index.md).

12 items need manual action or a decision; they are tracked in the private report. The standing baseline is in [docs/security/baseline.md](docs/security/baseline.md).

## Reporting a vulnerability

**Please don't open a public issue.** Email **security@comeby.org** with:

- what you found and where,
- steps to reproduce,
- the impact you think it has.

We'll acknowledge within 72 hours and keep you updated until it's fixed. We're happy to credit you once the fix ships.

## Scope

The hosted service at comeby.org and the code in this repository. Please don't run automated scanners against comeby.org, access other people's data, or disrupt the service.

Only the hosted service is supported. Copies that other people run are outside this policy, but if you find a flaw in the code itself, we want to hear about it. Fixes land on `main`; there are no maintained release branches.
