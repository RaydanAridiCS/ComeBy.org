# Scanner results, 2026-12-18

| Tool | Version | Command | Result |
|---|---|---|---|
| gitleaks (Docker) | 8.30.1 | `gitleaks git <repo> --redact` (full history, 57 commits) | 0 leaks |
| gitleaks (Docker) | 8.30.1 | `gitleaks dir` over `src`, `public`, `docs`, `tests`, `scripts`, `.github`, `drizzle`, `.next/static` | 0 leaks |
| gitleaks (Docker) | 8.30.1 | `gitleaks dir .next/server` | 3 hits, all keys Next.js generates per build for the server (preview mode, server-action encryption). Expected; never sent to the browser |
| pnpm audit | pnpm 11.5.0 | `pnpm audit --prod` and `pnpm audit` | 1 moderate (esbuild development server, development tooling only); 0 high, 0 critical |
| Trivy (Docker) | 0.76.1 | `trivy config` on the Dockerfile, compose files and workflows | Dockerfile: 0 misconfigurations. Trivy has no checks for compose files or workflows; those were reviewed by hand |
| Trivy (Docker) | 0.76.1 | `trivy fs --scanners vuln,secret` on the lockfile | 1 medium (the same esbuild advisory); 0 secrets |
| grep | | key prefixes, private keys, JWTs, `user:pass@` URLs, hard-coded passwords in source, tests, docs and the build | No real secrets. Test fixtures and documented local-only defaults only |

## Not run

| Tool | Why |
|---|---|
| Semgrep | Not installed, and its rule packs are fetched from an online registry; the skill allows offline rules only. The manual review covered the same rule classes |
| osv-scanner | Not installed; Trivy and pnpm audit both read the lockfile against the same advisory databases |
| trufflehog | gitleaks covered the history |
| ESLint security plugins | The project uses Biome, not ESLint |
