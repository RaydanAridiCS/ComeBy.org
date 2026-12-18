# Fixed findings, 2026-12-18

29 findings were fixed in code. Each has its own page with what was wrong, the change and how to check it.

| ID | Severity | Category | Finding | Files |
|---|---|---|---|---|
| [SEC-001](fixes/SEC-001.md) | Medium | A04 Insecure Design / availability | Public endpoints read a body of any size before checking it | 5 |
| [SEC-002](fixes/SEC-002.md) | Medium | A04 Insecure Design | The RSVP limit could be reset by dropping a cookie, and confirmations could be sent to any address | 7 |
| [SEC-003](fixes/SEC-003.md) | Medium | A07 Identification and Authentication Failures | A password reset left other devices signed in | 2 |
| [SEC-004](fixes/SEC-004.md) | Low | A01 Broken Access Control: open redirect | The after-sign-in address accepted tricks that lead to another site | 2 |
| [SEC-005](fixes/SEC-005.md) | Low | A07 Identification and Authentication Failures | Google sign-in could attach to an account without a verified address | 2 |
| [SEC-006](fixes/SEC-006.md) | Low | A01 Broken Access Control | Turning off push could delete another host's subscription | 5 |
| [SEC-007](fixes/SEC-007.md) | Low | A10 Server-Side Request Forgery | A host could make the server send requests to any address | 5 |
| [SEC-008](fixes/SEC-008.md) | Low | A04 Insecure Design: unrestricted upload | Cover uploads trusted the type the browser declared, with no upload limit | 9 |
| [SEC-009](fixes/SEC-009.md) | Low | A04 Insecure Design / availability | Every request for an invite's preview image drew it again, even for made-up addresses | 2 |
| [SEC-010](fixes/SEC-010.md) | Low | A04 Insecure Design: missing limits | Some fields had no length limit on the server | 5 |
| [SEC-011](fixes/SEC-011.md) | Low | A04 Insecure Design: ReDoS | Pasting one very long word into the nudge box blocked the server for a moment | 2 |
| [SEC-012](fixes/SEC-012.md) | Low | A02 Cryptographic Failures: sensitive data exposure | Analytics could record secrets carried in query strings | 2 |
| [SEC-013](fixes/SEC-013.md) | Low | A08 Software and Data Integrity Failures | CI jobs ran with the default token stored on disk | 1 |
| [SEC-014](fixes/SEC-014.md) | Low | A08 Software and Data Integrity Failures | CI downloaded an unpinned tool at run time | 1 |
| [SEC-015](fixes/SEC-015.md) | Low | A05 Security Misconfiguration | The reference production compose file published the app on every address | 2 |
| [SEC-016](fixes/SEC-016.md) | Low | A05 Security Misconfiguration | The development database and mail inbox listened on every address | 1 |
| [SEC-017](fixes/SEC-017.md) | Low | A05 Security Misconfiguration | The image optimizer was on for any file, though nothing used it | 3 |
| [SEC-018](fixes/SEC-018.md) | Low | A05 Security Misconfiguration | A production server would start with the public example secret | 2 |
| [SEC-019](fixes/SEC-019.md) | Info | A03 Injection: input validation | One action passed an unchecked value to the database | 1 |
| [SEC-020](fixes/SEC-020.md) | Info | A01 Broken Access Control | Five route handlers did not refuse a suspended host | 5 |
| [SEC-021](fixes/SEC-021.md) | Info | A05 Security Misconfiguration | Local-only folders and key files were sent to the Docker build | 1 |
| [SEC-022](fixes/SEC-022.md) | Info | A05 Security Misconfiguration | The operator list module could in theory be imported by browser code | 1 |
| [SEC-023](fixes/SEC-023.md) | Info | A09 Security Logging and Monitoring Failures | Browser error reports could put any text into log fields | 1 |
| [SEC-024](fixes/SEC-024.md) | Info | Disclosure process | No security.txt | 2 |
| [SEC-025](fixes/SEC-025.md) | Info | A01 Broken Access Control: open redirect | A notification click could open another site | 1 |
| [SEC-026](fixes/SEC-026.md) | Info | A09 Security Logging and Monitoring Failures | A misconfigured production server would log private links | 2 |
| [SEC-027](fixes/SEC-027.md) | Info | A03 Injection | A lone carriage return could add lines to a calendar file | 2 |
| [SEC-028](fixes/SEC-028.md) | Info | A04 Insecure Design: prototype lookup | A question named like a built-in property broke every response | 2 |
| [SEC-029](fixes/SEC-029.md) | Info | A05 Security Misconfiguration | The unsubscribe redirect trusted the request's Host header | 1 |

Fixes that change behaviour someone could notice (a limit, a refused value, a sign-out) are listed with test steps in the private report, `needs-manual-verification.md`.
