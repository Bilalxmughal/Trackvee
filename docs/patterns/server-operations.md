# Admin Server Health & Operations

## Purpose

The internal Admin page displays a limited status snapshot for the Hetzner host and the `trackvee-api` / `trackvee-gateway` PM2 services. It also shows recent API deployment workflow runs and can dispatch the existing GitHub Actions workflow from `main`.

## Access and actions

- Use internal permission key `server-operations`: `view` protects overview and deployment history; `execute` protects manual API deployment.
- Keep Super Admin's locked full access and Admin's normal role grants. Other internal roles receive no access unless explicitly granted in Role Access.
- Manual deploy dispatches only `.github/workflows/deploy.yml` with ref `main`. The workflow continues running its regression checks, migrations, build, API restart, and health verification. Automatic pushes to `main` remain unchanged.
- Deployment history is fetched from GitHub Actions and links to GitHub for detailed logs. Audit every manual dispatch, including rejected attempts.
- `GITHUB_ACTIONS_DISPATCH_TOKEN` is optional for read-only host metrics and required for workflow history/manual dispatch. Store it only in the server environment, restrict it to this repository and Actions write, and never return it to clients.

## Security and reliability

- Never expose arbitrary shell execution, command strings, branch names, workflow names, PM2 process names, SSH credentials, or raw process environments to browser requests.
- PM2 inspection uses a fixed `pm2 jlist` invocation and returns only allowlisted service fields; never serialize the complete PM2 output.
- Manual workflow-dispatch calls use fixed repository/workflow/ref values, an API timeout, a short repeat guard, internal role permission checks, and audit logs. GitHub Actions deployment concurrency protects against overlap with push-triggered deployments.
- Host status is available only while the API can respond. Use an external health monitor for outage alerting; this page is not a replacement for independent uptime monitoring.
- No database migration is needed: permissions are catalog-backed and action audits reuse `audit_logs`.
