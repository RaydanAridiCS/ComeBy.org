# Post drafts

**REVIEW BEFORE POSTING. Publish only after deploying the fixes.**

## X / Twitter

Before launch I audited Comeby end to end: every route, action and query, the full git history and the live site. No critical or high issues. 29 smaller ones fixed, each with a test: capped request bodies, tighter RSVP limits, sign-out on password reset, and more.

## LinkedIn

Before launching Comeby, a free and open-source invite app, I ran a full security audit of the code.

What was covered: every page, route and server action, sign-in and session handling, every database query, file uploads, the Docker and CI setup, the browser bundle, and the whole git history for leaked secrets. Scanners (gitleaks, Trivy, pnpm audit) ran alongside a line-by-line review.

The result: no critical or high-severity issues and no leaked secrets, and nobody could reach another host's events or guests. I found and fixed 29 smaller issues. Public endpoints now refuse oversized requests before reading them. RSVP limits can't be reset by clearing a cookie, and confirmation emails are capped. A password reset signs out every device. Uploaded images are checked by their content, and CI runs with a read-only token.

Each fix has a test and a written note on what changed and how to check it. Security is never finished, but it is now written down and repeatable.

## What I hardened

- Public endpoints refuse oversized bodies before reading them
- RSVP limits survive cookie clearing; confirmation emails are capped per response and event
- Password reset signs out every device
- Sign-in redirects stay on the site
- Google sign-in links only verified addresses
- Push messages go only to real browser push services, with a timeout
- Cover images checked by content and rate-limited
- Server-side length limits on every text field
- Analytics never records query strings
- CI runs with a read-only token and no unpinned downloads
- Local and reference containers listen on the machine only
- The server refuses to start in production with the example secret
- security.txt published
