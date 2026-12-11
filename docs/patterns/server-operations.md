# Admin Server Health & Operations

## Purpose

The internal Admin page displays Hetzner host/PM2 status, full-width persisted 24-hour or 7-day performance history, API latency/error rate, gateway ingest/packet lag, PostgreSQL connection pressure/long-running queries, recently active tracker count, configurable threshold alerts, backup-file freshness, recent API workflow runs, and a fixed dispatch to the existing GitHub Actions workflow on `main`.

## Access and actions

- Use internal permission key `server-operations`: `view` protects overview and deployment history; `execute` protects manual API deployment.
- Keep Super Admin's locked full access and Admin's normal role grants. Other internal roles receive no access unless explicitly granted in Role Access.
- Manual deploy dispatches only `.github/workflows/deploy.yml` with ref `main`. The workflow continues running its regression checks, migrations, build, API restart, and health verification. Automatic pushes to `main` remain unchanged.
- Deployment history is fetched from GitHub Actions and links to GitHub for detailed logs. Audit every manual dispatch, including rejected attempts.
- `GITHUB_ACTIONS_DISPATCH_TOKEN` is optional for read-only host metrics and required for workflow history/manual dispatch. Store it only in the server environment, restrict it to this repository and Actions write, and never return it to clients.
- Migration `064_server_monitoring.sql` creates global internal metric/settings/alert tables; it contains no customer or tenant payloads. The API samples every minute in the background, retains 30 days, and downsamples 7-day chart queries. API request counters are process-local, drained into a sample, restored if the database transaction fails, and are not distributed across API workers.
- API p95/5xx counters observe all API requests without storing routes, users, IPs, or request bodies. Gateway counts include successful `POST /telemetry/ingest` requests, and packet lag compares the tracker timestamp with server receipt time.
- DB connection pressure compares current client backends to PostgreSQL `max_connections`; slow-query duration observes active query age without exposing query text. Active trackers count assigned devices reporting within five minutes. These are global operational aggregates, not tenant-level reports. Gateway ingestion is synchronous; there is no queue depth/lag metric to report.
- Thresholds are edited by staff with `server-operations.execute` and every change is written to the existing audit log. Active alerts are persisted and visible on the page; they do not send email or mobile push. The page cannot report outages while the API/VM is unreachable, so use an independent external uptime monitor for outage alerting.
- The backup check requires `SERVER_BACKUP_DIR` and looks for the newest non-empty file named `yotrack-db-*.sql.gz`. It reports only presence and age, not gzip/database integrity or restoreability. Do not describe it as verified backup protection; configure and test a separate backup/restore job.

## Security and reliability

- Never expose arbitrary shell execution, command strings, branch names, workflow names, PM2 process names, SSH credentials, or raw process environments to browser requests.
- PM2 inspection uses a fixed `pm2 jlist` invocation and returns only allowlisted service fields; never serialize the complete PM2 output.
- Manual workflow-dispatch calls use fixed repository/workflow/ref values, an API timeout, a short repeat guard, internal role permission checks, and audit logs. GitHub Actions deployment concurrency protects against overlap with push-triggered deployments.
- Host status is available only while the API can respond. Use an external health monitor for outage alerting; this page is not a replacement for independent uptime monitoring.
- Migration 064 is applied by the existing deploy workflow; permissions remain catalog-backed and action audits reuse `audit_logs`.
