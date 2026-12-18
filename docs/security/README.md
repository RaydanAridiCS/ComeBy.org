# Security audits

How the app protects data is described in [../security.md](../security.md). This folder holds the audits: what was checked, what was found and fixed, and a script to check the live site.

**Latest audit:** 2026-12-18. Risk before: moderate. Risk after the fixes are deployed: low. No critical or high findings.

| | |
|---|---|
| [baseline.md](baseline.md) | The standing baseline and where the site stands on each control |
| [live-check.sh](live-check.sh) | Read-only check of the live site |
| [audits/2026-12-18/00-summary.md](audits/2026-12-18/00-summary.md) | Plain-language summary |
| [audits/2026-12-18/01-stack-and-scope.md](audits/2026-12-18/01-stack-and-scope.md) | Stack and scope |
| [audits/2026-12-18/02-coverage.md](audits/2026-12-18/02-coverage.md) | Everything that was reviewed, with its result |
| [audits/2026-12-18/03-fixes-index.md](audits/2026-12-18/03-fixes-index.md) | The 29 fixes, one page each |
| [audits/2026-12-18/04-live-site-check.md](audits/2026-12-18/04-live-site-check.md) | Live check results |
| [audits/2026-12-18/05-scanner-results.md](audits/2026-12-18/05-scanner-results.md) | Scanners and their results |
| [audits/2026-12-18/06-post-drafts.md](audits/2026-12-18/06-post-drafts.md) | Drafts for posts, to review first |

Open findings, the manual checklist and raw output are in `private/`, which is git-ignored.

## Re-running the live check

After every deploy:

```sh
bash docs/security/live-check.sh          # pass/fail table
bash docs/security/live-check.sh --save   # also saves the raw output to private/
```

It only reads (GET and HEAD, one request a second) and must only be pointed at domains you own.
