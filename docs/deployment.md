# Deployment

This page describes how **comeby.org** itself is deployed: one small VPS running **Coolify**, Cloudflare in front, Cloudflare R2 for images. Expected cost at launch is about $5–10/month plus the domain.

> **Self-hosting is not supported.** The code is open (AGPL-3.0) and nothing stops you from running it, but only the hosted service at comeby.org is supported. This page is written for that one setup and makes assumptions that only hold there, such as Cloudflare always being in front.

Day-to-day running (backups, monitoring, upgrades, troubleshooting) is in [operations.md](operations.md).

## 1. Services to set up

| Service | Why | Notes |
|---|---|---|
| VPS (e.g. Hetzner CX22) | Runs the app + Postgres | 2 vCPU / 4 GB RAM is plenty to start |
| Coolify | Deploys from GitHub, TLS, backups | Install on the VPS |
| Cloudflare | DNS, CDN, DDoS protection, Turnstile, R2 | Point `comeby.org` at the VPS (proxied) |
| Cloudflare R2 | Cover images | Create bucket `comeby-uploads`, connect a public custom domain such as `cdn.comeby.org` |
| Email (Resend or Amazon SES) | Sending emails | Verify `comeby.org` (SPF, DKIM, DMARC) |
| Error reporting | Server, job and browser errors | A free hosted Sentry project ([operations.md](operations.md#error-reporting)). Any Sentry-compatible server works |
| UptimeRobot | Tells you when the site or the workers are down | Free plan, email alerts ([operations.md](operations.md#uptime-uptimerobot)) |

## 2. Deploy with Coolify

1. In Coolify, create a **PostgreSQL 18** database and copy its **Internal Database URL** (e.g. `postgres://comeby:<password>@<container_or_uuid>:5432/comeby`). **Do not use localhost or 127.0.0.1**, as Docker containers cannot reach other containers or the host via localhost.
2. Create an **Application** from the GitHub repo using the **Dockerfile** build pack. Port: `3000`. Health check path: `/api/health`. Ensure both the application and the database are in the same Coolify project network.
3. Under **Build variables**, set everything that is baked in at build time:
   - `NEXT_PUBLIC_APP_URL=https://comeby.org`
   - `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`
   - `NEXT_PUBLIC_GOOGLE_AUTH_ENABLED` (if Google sign-in is used)
   - `NEXT_PUBLIC_UMAMI_SCRIPT_URL`, `NEXT_PUBLIC_UMAMI_WEBSITE_ID` (if analytics is used)
   - `S3_PUBLIC_URL` (it sets the image host the Content-Security-Policy allows)
4. Under **Environment variables**, set the rest (see [configuration.md](configuration.md)):
   - `DATABASE_URL` (the internal URL from step 1) and `BETTER_AUTH_SECRET`
   - `NEXT_PUBLIC_APP_URL` and `S3_PUBLIC_URL` again, with the same values as the build variables, so the build and the running server can never disagree (the storage adapter reads `S3_PUBLIC_URL` at run time)
   - `EMAIL_PROVIDER`, `EMAIL_FROM` and the provider's credentials
   - `RESEND_WEBHOOK_SECRET` or `EMAIL_WEBHOOK_SECRET`, so bounces and complaints reach the suppression list
   - `STORAGE_PROVIDER=s3` with the `S3_*` values
   - `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT`
   - `TURNSTILE_SECRET_KEY`
   - `ADMIN_EMAILS`, or nobody can open the moderation queue
   - `ERROR_REPORTING_DSN` (Coolify adds `SOURCE_COMMIT` by itself, so reports name the version)
5. Set the domain to `https://comeby.org` and deploy. Migrations run automatically on start.

### Run one instance

The background workers run inside the web process, Better Auth's rate limiter keeps its counters in memory, and the dashboard's live updates keep their subscribers in memory ([ADR 0020](adr/0020-realtime-dashboard-sse.md)). All assume a single app instance. Do not scale the application to several replicas without first reading [ADR 0003](adr/0003-postgres-for-everything.md).

### About `docker-compose.prod.yml`

The repository also contains `docker-compose.prod.yml`, which runs the app and Postgres together. It is a reference, not a supported path. If you use it, note that build arguments come from the shell or a `.env` file next to the compose file, **not** from `.env.production` (`env_file` only applies at runtime), and that it publishes port 3000 on `127.0.0.1` only, with no TLS: put a reverse proxy on the same server in front of it.

## 3. Cloudflare settings

- SSL/TLS mode **Full (strict)**.
- Cache rules: let Cloudflare cache `/_next/static/*` and the R2 domain; don't cache HTML.
- Keep the site **proxied** (orange cloud), and make sure the server only accepts web traffic that comes through Cloudflare (a firewall rule that allows only Cloudflare's IP ranges, or a Cloudflare Tunnel). The app reads the visitor's address from the `cf-connecting-ip` header and trusts it. If the server can be reached directly, anyone can send that header themselves and get around every per-network limit. See [security.md](security.md#client-ip-and-rate-limits).
- Turnstile: create a widget for `comeby.org` and set both keys.

### Locking the origin to Cloudflare

The VPS must answer web traffic only from Cloudflare. The simplest way on Hetzner is a **Cloud Firewall**: it sits outside the server, so neither Docker nor Coolify can open a port around it. (Docker writes its own iptables rules, which is why `ufw` on the server itself is not enough.)

1. In the Hetzner Cloud console, **Firewalls → Create firewall**, named `comeby-origin`.
2. Inbound rules:
   - **TCP 80 and TCP 443** from Cloudflare's ranges only. Paste every line of https://www.cloudflare.com/ips-v4 and https://www.cloudflare.com/ips-v6 as source addresses.
   - **TCP 22 (SSH)** from your own address only, or from anywhere if your address changes often and SSH is key-only.
   - **Coolify's dashboard (TCP 8000, and 6001 and 6002 for its live updates)**: from your own address only. Better still, give Coolify a domain behind Cloudflare and leave these ports closed.
   - Nothing else. Hetzner's firewall blocks every inbound port without a rule.
3. Apply the firewall to the comeby server.
4. Cloudflare's ranges change rarely. Check the two lists against the firewall every few months; they are also in the launch checklist below.

(A Cloudflare Tunnel is the other option: the server then has no open web ports at all. It is more moving parts with Coolify, so the firewall is the recommended path for the beta.)

**Verify from outside**, from a network that isn't the server and isn't Cloudflare, for example your laptop on mobile data. Replace `<VPS_IP>` with the server's address:

```bash
# Through Cloudflare: must answer {"status":"ok"}.
curl -s https://comeby.org/api/health

# Straight at the server with a forged header: must time out (connection refused or no answer).
curl -sk --max-time 10 --resolve comeby.org:443:<VPS_IP> -H "cf-connecting-ip: 203.0.113.9" https://comeby.org/api/health
curl -s --max-time 10 -H "Host: comeby.org" -H "cf-connecting-ip: 203.0.113.9" http://<VPS_IP>/api/health
```

| Check | Date | Result |
|---|---|---|
| Direct request with a forged `cf-connecting-ip` doesn't reach the app | Not done yet | |
- **Long-lived responses.** The event dashboard keeps a server-sent-event stream open (`/api/events/<id>/stream`, [ADR 0020](adr/0020-realtime-dashboard-sse.md)). It sends `Content-Type: text/event-stream`, `Cache-Control: private, no-store, no-transform` and `X-Accel-Buffering: no`, a heartbeat every 20 seconds, and ends each stream after 4 minutes. Cloudflare passes `text/event-stream` through without buffering and its idle timeout (100 seconds) is well above the heartbeat; don't add a cache rule or a Worker on `/api/*`. The proxy in front of the app (Coolify's) must not buffer responses and must allow a response to last at least 4 minutes. If either gets in the way, the page falls back to polling every 15 seconds and its status says so. **Not yet tested behind Cloudflare.**

## 4. Before launch checklist

- [ ] Real `BETTER_AUTH_SECRET` (never reuse the dev one)
- [ ] Email domain verified; send yourself a test sign-up
- [ ] Bounce webhook configured and its secret set
- [ ] VAPID keys set; test push from Settings on a phone
- [ ] Turnstile keys set
- [ ] R2 bucket public URL works for a cover image
- [ ] `ADMIN_EMAILS` set; `/admin` opens for that account
- [ ] The server is not reachable except through Cloudflare, checked with the forged request above
- [ ] Backups scheduled with retention of 30 days or less, and a restore tested ([operations.md](operations.md#backups))
- [ ] Uptime checks on `/api/health` and `/api/health/workers`, and a test alert received ([operations.md](operations.md#uptime-uptimerobot))
- [ ] `ERROR_REPORTING_DSN` set and a test error seen in Sentry ([operations.md](operations.md#error-reporting))
- [ ] `hello@comeby.org` receives mail: it is the feedback address in the dashboard and the contact on the privacy page
- [ ] Share an invite link in WhatsApp and check the preview card