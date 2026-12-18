# Operations

How to keep comeby.org running once it is deployed. Setting it up is in [deployment.md](deployment.md).

## What is running

One container holds everything: the Next.js server, the database migrations that run at startup, and the background workers. One PostgreSQL database holds the application data, the job queue (schema `pgboss`) and the rate-limit counters. Cover images are in an R2 bucket.

So there are three things that can be lost: the database, the bucket, and the environment variables.

## Health checks

There are two, for two different questions.

**`GET /api/health`: is the app up?** It runs `select 1` against the database.

- `200 {"status":"ok"}` when the app and the database are reachable.
- `503 {"status":"error","database":"unreachable"}` otherwise.

The Docker image has a `HEALTHCHECK` on it, and Coolify uses the same path. A failing check gets the container restarted, so it stays this small on purpose.

**`GET /api/health/workers`: are emails and reminders going out?** It answers from the running process plus one lookup in pg-boss's job table:

- `200 {"status":"ok","workers":"running","lastSweepAt":"…"}` when the workers started and the reminder sweep (`guests.reminders-due`, every 15 minutes) finished in the last 45 minutes. A fresh start (a deploy, a restart) also counts as a run, so the check doesn't go red in the minutes before the new process's first sweep.
- `503` with `"problem":"workers_not_running"` when the workers never started, failed while starting, or `JOBS_ENABLED=false`. `workers` says which: `not_started`, `starting`, `failed` or `disabled`.
- `503` with `"problem":"sweep_stale"` when the workers say they run but the sweep hasn't finished for three runs in a row: the scheduler stalled, or the sweep keeps failing (look for `Job failed` in the logs).
- `503` with `"problem":"check_failed"` when pg-boss couldn't be asked at all.

Only the uptime monitor watches this one. Docker and Coolify must keep using `/api/health`: a late sweep is a reason to tell you, not a reason to restart the container in a loop.

To see it turn red without breaking production, run a copy with `JOBS_ENABLED=false` (it reports `disabled`), or with `SKIP_STARTUP_TASKS=1` (`not_started`). In both cases `/api/health` stays green.

## Logs

The app writes JSON lines to stdout (pino); read them in Coolify. Every line has `app: "comeby"`.

- `LOG_LEVEL` sets the detail (`info` by default).
- Fields named `email`, `phone`, `password` and `token` are replaced with `[redacted]`, at the top level and one level down. Do not log personal data under other names.
- Server errors are logged as `Request error` with the route pattern and method. Server actions that fail unexpectedly are logged as `Unexpected error in server action` with the action's name and the code the person saw. Browser errors are logged as `Browser error`. Failed jobs are logged as `Job failed` with the job name.

Lines worth knowing:

| Line | Meaning |
|---|---|
| `Database migrations are up to date` | Startup reached the database and applied any new migrations |
| `Background workers started` | Jobs will run |
| `Background jobs disabled (JOBS_ENABLED=false)` | Jobs run inline and scheduled jobs never run. Wrong for production |
| `Email skipped: address is suppressed` | Working as intended |
| `Event auto-hidden after reports; needs review` | Open `/admin/moderation` ([admin.md](admin.md)) |
| `Purged guest contact details` | The nightly 90-day purge found events to clean |

## Error reporting

Set `ERROR_REPORTING_DSN` to a Sentry-compatible project. These are then reported, with the error type, a scrubbed message, the route pattern and a few tags:

| Source | What |
|---|---|
| `server` | Errors while rendering a page or answering a request, unexpected errors in a server action (tagged with the action's name), failures inside the sign-in service, and a failed start |
| `job` | Failed background jobs and problems with the queue itself |
| `client` | Errors in the browser: broken pages, click handlers and promises. Lost connections and browser extensions are left out |
| `csp` | Something the Content-Security-Policy blocked, at warning level. If it names your own image host, `S3_PUBLIC_URL` was missing when the image was built |

 Request bodies, headers, cookies, query strings and user data are never sent ([ADR 0008](adr/0008-error-reporting-without-sdk.md)).

**Finding one error.** The error page and the "something went wrong" message show a code. Search the logs for it (`reference` or `digest`), or search Sentry for `reference:K7F4QX` or `digest:1116651294`.

Reports are grouped by what went wrong and where, so two bugs on one page are two issues and the same bug after a deploy stays one. Set `SOURCE_COMMIT` to see which version an error came from.

Reports are capped at 30 per minute per process, so a crash loop shows up as one busy issue rather than a flood. Without a DSN, errors are only in the logs.

**For the beta, comeby.org uses a free hosted Sentry project.** Setting it up:

1. Create an account at sentry.io on the free Developer plan, and pick the **EU** data region (the app's users are not only in the US, and it is the stricter choice).
2. Create a project. The platform doesn't matter, because the app sends plain events without an SDK; "Node.js" is fine. Name it `comeby`.
3. In the project, open **Settings → Client Keys (DSN)** and copy the DSN (`https://<key>@o<org>.ingest.de.sentry.io/<project>`).
4. In Coolify, set `ERROR_REPORTING_DSN` to it under **Environment variables** and restart. It is read at run time, so no rebuild is needed.
5. In Sentry, under **Alerts**, keep the default "new issue" alert, sent by email.
6. Do the live check in [security.md](security.md#known-limits): a forced server error and a forced job failure, and look at what arrived.

The app posts to `/api/<project>/envelope/`, the endpoint Sentry's own SDKs use. It has been tested against a local stand-in, not against Sentry itself yet. If a test report never arrives, look in the logs for `Error report was rejected` and its status.

## Backups

**Database.** Coolify makes a daily `pg_dump` and uploads it to a private R2 bucket.

- **Keep backups for 30 days at most.** The privacy policy tells users "Backups are overwritten within 30 days", and the 90-day purge of guest contact details only means something if old copies also disappear. Coolify deletes old backups itself, and a lifecycle rule on the bucket is a second guard in case Coolify stops doing it.
- The backup contains guests' phone numbers and emails. Keep the bucket private.

### Setting up the database backup

Done once. Field names are Coolify v4's; if a newer version words them differently, the values still apply.

**In Cloudflare (R2):**

1. Create a bucket named `comeby-backups`. Leave public access **off**, and don't connect a custom domain.
2. Open the bucket's **Settings → Object lifecycle rules** and add a rule for the whole bucket: **delete objects 28 days after upload**. This is the second guard. Coolify's own limit (below) is shorter, so the rule should never find anything to delete.
3. Under **R2 → Manage API tokens**, create a token with **Object Read & Write** on `comeby-backups` only. Copy the access key ID, the secret and the S3 endpoint (`https://<account-id>.r2.cloudflarestorage.com`).

**In Coolify:**

4. **Storages → + Add**: name it `R2 backups`. Endpoint: the S3 endpoint above. Bucket: `comeby-backups`. Region: `auto`. Paste the key and secret, then **Validate connection**.
5. Open the PostgreSQL database resource, then **Backups → + Add**:
   - Frequency: `0 2 * * *` (daily at 02:00 UTC, before the 03:30 purge job; quiet hours for the users).
   - Databases: `comeby`.
   - **Save to S3**: on, storage `R2 backups`.
   - Retention on S3: keep backups for **14 days**.
   - Local retention: keep **2** backups, or 3 days at most. Local copies are on the VPS disk, contain the same personal data, and use up the disk PostgreSQL needs.
6. Run the backup once by hand (**Backup now**) and check that a file appears in the bucket.

Then do the restore test below, and write the date into "Restore test log".

**Cover images.** These live in the uploads bucket, not in the database. R2 is durable, but a deleted bucket or a bad script is not something R2 protects against. Losing covers is not fatal (invites fall back to their theme art), so decide deliberately whether to copy the bucket.

**Environment variables.** Keep a copy of the production values in a password manager. `BETTER_AUTH_SECRET` matters most: losing it signs everyone out, breaks unsubscribe links in sent emails and resets per-network counters ([configuration.md](configuration.md#rotating-the-secret)).

### Testing a restore

A backup that has never been restored is a guess. Before launch, and after any change to how backups are made:

1. **Note what production holds.** In Coolify's terminal for the database (or `psql`), right after a backup ran:
   ```sql
   select (select count(*) from "user") as users, (select count(*) from events) as events,
          (select count(*) from rsvps) as rsvps, (select max(created_at) from rsvps) as last_rsvp;
   ```
2. **Download the newest backup** from the `comeby-backups` bucket (R2 dashboard → the object → Download). Coolify writes a `pg_dump` custom-format file (`.dmp`). If it is a plain `.sql` file, use `psql -f` instead of `pg_restore` below.
3. **Restore it into a throwaway Postgres**, on the VPS or your own machine, never into the production database:
   ```bash
   docker run -d --name comeby-restore -e POSTGRES_PASSWORD=restore postgres:18-alpine
   docker cp ./backup.dmp comeby-restore:/tmp/backup.dmp
   docker exec comeby-restore createdb -U postgres comeby
   docker exec comeby-restore pg_restore -U postgres --no-owner --no-acl -d comeby /tmp/backup.dmp
   ```
   A few warnings about roles are normal. An error that stops the restore is not.
4. **Compare.** Run the query from step 1 with `docker exec comeby-restore psql -U postgres -d comeby -c '…'`. The numbers should match (or be a little lower, if people responded after the backup).
5. **Open it in the app (worth doing at least once).** Run a local build against the restored database, with `EMAIL_PROVIDER=console` so nothing is emailed and `JOBS_ENABLED=false` so the restored job queue doesn't run. Sign in as yourself and open an event: its responses and activity should be there.
6. **Clean up:** `docker rm -f comeby-restore`, and delete the downloaded file. It holds real phone numbers.

Remember that a restored database also restores the job queue. Jobs that were waiting at backup time would run again, which is why step 5 turns jobs off and email to console.

### Restore test log

| Date | Backup restored | Result | By |
|---|---|---|---|
| Not done yet | | | |

## Monitoring

Nothing in the repository sets these up; they are done once by hand.

### Uptime (UptimeRobot)

comeby.org uses UptimeRobot's free plan, which checks every 5 minutes from outside, so it still alerts when the whole VPS is down. Alerts go by email.

1. Sign up at uptimerobot.com. Your sign-up address becomes the first alert contact. Check it receives mail.
2. **+ New monitor**, type **HTTP(s)**:
   - Name `comeby: site`, URL `https://comeby.org/api/health`, interval 5 minutes.
3. A second one:
   - Name `comeby: emails and reminders`, URL `https://comeby.org/api/health/workers`, interval 5 minutes.
4. Both alert on any status other than 2xx, which is what the two endpoints are built for.
5. **Test the alert.** Add a temporary monitor on `https://comeby.org/api/health/test-alert`, which doesn't exist and answers 404. Wait for the "down" email to arrive, then delete the monitor. Write the date in the table below.
6. If Cloudflare's **Bot Fight Mode** is on, it can challenge UptimeRobot and make the site look down. Add a WAF custom rule that skips bot protection for paths starting with `/api/health`.

| Check | Set up | Test alert received |
|---|---|---|
| `/api/health` | Not yet | Not yet |
| `/api/health/workers` | Not yet | Not yet |

### Other monitoring

- **Server metrics**: a Beszel agent on the VPS for CPU, memory and disk. Disk matters most, because PostgreSQL stops when it is full.
- **Cost**: the business plan sets $100 a month as the point to rethink funding. Check the VPS, R2 and email bills monthly.
- **Email reputation**: watch the provider's bounce and complaint rates. A working bounce webhook ([email.md](email.md#bounce-and-complaint-webhooks)) keeps them low.

## Deploying an update

Push to `main`; Coolify builds the Dockerfile and replaces the container.

- Migrations run when the new container starts, before it serves traffic. If the database isn't reachable yet, startup retries five times with growing pauses, then fails.
- Migrations only go forward. If a deploy has to be rolled back to the previous image, the database stays on the new schema. Write migrations so the previous version of the app still works against them (add columns before using them; remove them a release later).
- Changing any `NEXT_PUBLIC_*` value, `S3_PUBLIC_URL` or `CSP_REPORT_ONLY` needs a rebuild, not a restart.
- Changing `ADMIN_EMAILS` or any other runtime variable needs a restart.
- A job that was running when the container stopped is not lost: pg-boss marks it as expired once it times out and retries it.

## Routine tasks

| Task | How |
|---|---|
| Review reported events | `/admin/moderation`, see [admin.md](admin.md) |
| Stop emailing an address | It happens automatically on a bounce, complaint or unsubscribe. To add one by hand: `insert into email_suppressions (email, reason) values ('person@example.com', 'complained')` (lower-case address) |
| Let a suppressed address receive email again | `delete from email_suppressions where email = '...'`. Only do this when the person asked |
| Clear rate-limit counters | `delete from rate_limits` (they also expire on their own and are cleaned hourly) |
| Change who the operators are | Edit `ADMIN_EMAILS` and restart |
| Keep `security.txt` valid | Before the `Expires` date in `public/.well-known/security.txt` (December 2027), move it a year ahead. Make sure security@comeby.org still reaches someone |

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| Startup fails with a connection error and a hint about `localhost` | `DATABASE_URL` points at `localhost` inside a container. Use the database's internal hostname |
| App refuses to start, naming a variable | `src/env.ts` validation: a required value is missing or malformed |
| No emails at all | `EMAIL_PROVIDER` is `console` (the default), or workers did not start (`/api/health/workers` says which) |
| Emails to one person never arrive | The address is on the suppression list |
| Links in emails point at the wrong host | `NEXT_PUBLIC_APP_URL` had the wrong value when the image was built. It is baked in, so fix the build variable and rebuild |
| Cover images don't load | `S3_PUBLIC_URL` wasn't passed at build time, so the Content-Security-Policy blocks the bucket's host |
| Google button is missing | `NEXT_PUBLIC_GOOGLE_AUTH_ENABLED` wasn't `true` at build time |
| `/admin` shows "not found" | The account's email isn't in `ADMIN_EMAILS`, or isn't verified |
| Every visitor seems to share one rate limit | The app isn't seeing real client addresses. Check that Cloudflare is proxying and that the proxy passes `cf-connecting-ip` or `x-forwarded-for` |
| Reminders or the daily digest never go out | `JOBS_ENABLED=false`, or workers did not start. `/api/health/workers` is red in both cases |
| `/api/health/workers` says `sweep_stale` | The workers started but the 15-minute sweep stopped finishing. Look for `Job failed` with `job: "guests.reminders-due"` or `pg-boss error` in the logs; a restart usually clears a stalled scheduler |
