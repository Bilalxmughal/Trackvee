# Deployment

## Source and branch

- Git branch: `main`
- Hetzner repository: `/root/yotrack` (`~/yotrack` as root)
- Do not use `/var/www/yutrack` or `/home/ubuntu/YuTrack`.

## Frontends

Admin and portal are Vite applications deployed from `main` through their configured Vercel projects.

- Admin root: `apps/admin`
- Portal root: `apps/portal`

The Admin Vercel project uses the repository's `apps/admin/vercel.json` install command to run `pnpm@12.4.2` with the root frozen workspace lockfile. Keep this override: npm cannot install the `workspace:*` shared types dependency, and Vercel's automatic lockfile parser does not recognize this pnpm 12 workspace lockfile format.

Local verification:

```bash
pnpm --filter admin build
pnpm --filter portal build
```

Frontend-only changes do not require PM2 restart. There is no PM2 process named `portal`.

The native app at `apps/mobile` runs through Expo and is not deployed by Vercel or PM2. Local development: `pnpm --filter @yotrack/mobile start`. EAS profiles are in `apps/mobile/eas.json`: `preview` creates an internally distributed Android APK using EAS `preview` variables; `preview-production` creates the same APK/channel while using EAS `production` variables; `production` creates an Android App Bundle. Link the Expo-owned project with `npx eas-cli@latest init` from `apps/mobile`, then use `npx eas-cli@latest build --profile preview-production --platform android` for an internal APK when required Android configuration is stored in the production EAS environment. Set `GOOGLE_MAPS_ANDROID_API_KEY` in the selected EAS build environment and provide `GOOGLE_SERVICES_JSON` as a secret file variable when the Firebase config is not tracked in the repository. EAS-managed Android app-signing credentials can be generated at the first build; configure the Firebase FCM v1 service-account key in the linked Expo project's credentials for remote Android push delivery. iOS builds additionally require Apple Developer credentials and APNs push credentials. Never commit signing keys or service-account files. Bundled Android notification sound resources must use valid lowercase resource names such as `trackvee_alert.wav`.

Mobile push campaign/inbox API changes require migration `057_mobile_push_campaigns.sql` before the API starts using that schema. The automatic deployment runner applies pending migrations; production push still requires EAS FCM/APNs credentials. Reports distinguish Expo-accepted tickets from confirmed handset delivery.

Migration `061_device_ignition_off_timestamp.sql` adds the device ignition-off transition timestamp for the live map's 2-minute Parked-to-Offline rule. The API deployment runner applies it before restarting the API; do not apply it manually as well. Mobile page-transition and back-icon updates are JavaScript-only and do not require a native configuration migration.

## Automatic API deployment on Hetzner

API Swagger docs are disabled unless `API_DOCS_ENABLED=true` is explicitly set in the API environment. Keep it unset on production unless temporary API schema access is needed. The manual seed command requires `SEED_SUPER_ADMIN_EMAIL`, `SEED_SUPER_ADMIN_PASSWORD` (12+ characters), `SEED_SUPER_ADMIN_FIRST_NAME`, and `SEED_SUPER_ADMIN_LAST_NAME`; there is no default seed password.

Pushes to `main` that change the API, shared API packages, lockfiles, or deployment workflow run `.github/workflows/deploy.yml`. The workflow deploys to `/root/yotrack`, conditionally restores legacy tracked `apps/web/.next` artifacts before pulling, builds `@yotrack/types` and `@yotrack/api`, runs the API regression suite before applying pending database migrations, checks a compiled runtime import, restarts PM2 process `trackvee-api`, and checks the local API response. Admin and portal remain on Vercel's own auto-deploy pipeline; the gateway is not restarted for API-only changes.

The login failure limiter is in process memory and matches the current single-fork `trackvee-api` deployment. Use a shared store before scaling the API to multiple workers or instances.

The Admin Server page can manually dispatch the same `deploy.yml` workflow used by automatic pushes. Automatic `main` push deployments remain enabled. To enable the Admin button and deployment history, add `GITHUB_ACTIONS_DISPATCH_TOKEN` to `/root/yotrack/.env` using a fine-grained token restricted to this repository with **Actions: write** permission; do not grant Contents write and never put the token in Vite/Admin configuration. GitHub's workflow-dispatch endpoint requires Actions write. After saving the token on Hetzner, restart `trackvee-api` once so ConfigModule loads it. Admin dispatch targets only `main` and `deploy.yml`; the existing workflow still runs regression checks, migrations, build, restart, and health verification. Never accept arbitrary shell commands or workflow names from the Admin request.

Migration `064_server_monitoring.sql` adds one-minute host/API/gateway/PostgreSQL/tracker metric history, threshold settings, and alert records. The API samples in the background; 24-hour/7-day history becomes available as samples accumulate and is retained for 30 days. Optional backup freshness monitoring reads `SERVER_BACKUP_DIR` from `/root/yotrack/.env` and expects non-empty files named `yotrack-db-*.sql.gz`. It does not create backups or validate/restore them; keep backup creation, off-site retention, integrity checks, and restore drills in a separate managed job. No historical data is backfilled, so charts start after deployment.

Configure these repository Actions secrets once before enabling the workflow:

| Secret | Value |
|---|---|
| `DEPLOY_HOST` | Hetzner VM address, currently `2.31.172.140` |
| `DEPLOY_USER` | `root` for the current server setup |
| `DEPLOY_SSH_PRIVATE_KEY_B64` | Base64-encoded private half of a dedicated Ed25519 deploy key; never commit or paste it into chat |
| `DEPLOY_KNOWN_HOSTS` | Verified SSH host-key line for the server |

On Windows PowerShell, generate a dedicated key and install only the public half on the VM:

```powershell
ssh-keygen -t ed25519 -C "github-actions-trackvee-api" -f "$env:USERPROFILE\.ssh\trackvee-api-deploy"
Get-Content "$env:USERPROFILE\.ssh\trackvee-api-deploy.pub" | ssh root@2.31.172.140 "mkdir -p ~/.ssh && chmod 700 ~/.ssh && cat >> ~/.ssh/authorized_keys && chmod 600 ~/.ssh/authorized_keys"
ssh -i "$env:USERPROFILE\.ssh\trackvee-api-deploy" root@2.31.172.140 "echo Deploy key works"
```

When `ssh-keygen` asks for a passphrase, press Enter twice so the workflow can load the key non-interactively. Store it only in the repository secret and keep the file protected on the workstation.

Keep the private key on the workstation and add its Base64-encoded bytes to GitHub's `DEPLOY_SSH_PRIVATE_KEY_B64` secret. In PowerShell, copy the encoded value with `[Convert]::ToBase64String([IO.File]::ReadAllBytes("$env:USERPROFILE\.ssh\trackvee-api-deploy")) | Set-Clipboard`. Verify the VM host key before saving it: on the VM run `ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub`; in PowerShell run `ssh-keyscan -t ed25519 2.31.172.140 > "$env:TEMP\trackvee-known-hosts"` followed by `ssh-keygen -lf "$env:TEMP\trackvee-known-hosts"`. Compare the SHA256 fingerprints; only if they match, paste the full output of `Get-Content "$env:TEMP\trackvee-known-hosts"` into `DEPLOY_KNOWN_HOSTS`. Do not disable host-key checking.

Add secrets under GitHub repository **Settings → Secrets and variables → Actions**: `DEPLOY_HOST` is `2.31.172.140`, `DEPLOY_USER` is `root`, `DEPLOY_SSH_PRIVATE_KEY_B64` is the Base64-encoded private key, and `DEPLOY_KNOWN_HOSTS` is the verified host-key line. After they are set, push the workflow to `main`; `workflow_dispatch` is available for a deliberate manual retry. A missing secret or SSH/build/migration/health-check failure makes the workflow fail visibly without hiding the cause. Do not store `.env` or database credentials in GitHub; the runner reads the existing `/root/yotrack/.env` on the VM.

### Database migration runner

Use `pnpm --filter @yotrack/api db:migrate` to apply SQL files from `apps/api/migrations/`. The runner takes a PostgreSQL advisory lock, applies each migration in its own transaction, records its SHA-256 checksum, and refuses a changed already-applied migration. Keep numbered migration files immutable after deployment.

On the first run, migration `059_schema_migration_ledger.sql` creates the ledger. If the database already has the migration-058 signature (including `global_display_id_seq` and `push_notification_campaigns.display_id`), the runner records the historical baseline without rerunning non-idempotent migrations. It verifies both historical `055` schema markers before recording those entries; missing markers are replayed, and migration `060_reconcile_055_schema.sql` safely reconciles both tables even when an older ledger already recorded the baseline. A non-empty database without the migration-058 signature is left untouched and deployment stops for manual review. On an empty database, the ledger is bootstrapped first, then application migrations run in filename order. The two historical 055 filenames share a numeric prefix; do not rename deployed files or edit their checksums. New migrations use the next unique number. Future numbered migrations are applied automatically on deployment.

One-time setup is required to install the SSH deploy key and configure GitHub secrets. Once the workflow reports a successful deployment, subsequent API changes on `main` deploy without manually SSHing to the VM.

Deployment was verified on 2026-12-01 by Actions run `46715901627` for commit `7b8855c` (`Use base64 SSH key in API deployment`). The SSH configuration and Hetzner deploy steps both succeeded, including the migration runner, API build, PM2 restart, and local HTTP health check. If SSH reports `Load key ... error in libcrypto`, check that `DEPLOY_SSH_PRIVATE_KEY_B64` contains the Base64 output from the exact private-key file; do not paste the raw key into chat. The prior raw multiline secret format failed in Actions, while Base64 worked.

Manual API recovery, if GitHub Actions itself is unavailable:

```bash
cd /root/yotrack
git pull --ff-only origin main
pnpm install --frozen-lockfile
pnpm --filter @yotrack/types build
pnpm --filter @yotrack/api build
pnpm --filter @yotrack/api test:run
pnpm --filter @yotrack/api db:migrate
pm2 restart trackvee-api
```

Scheduled report delivery requires migration `030_scheduled_report_delivery.sql` and Resend email credentials. Set these in `/root/yotrack/.env` without committing them:

```dotenv
RESEND_API_KEY=<Resend API key>
REPORT_EMAIL_FROM=<verified sender address>
```

Apply the migration before deploying the API. Once the sender/domain is verified in Resend and both environment variables are present, build and restart the API. Schedules run daily at the selected Pakistan time; custom report windows must end before delivery, the schedule owner always receives a copy, and up to 10 additional recipient addresses may be configured.

```bash
cd ~/yotrack
set -a
. ./.env
set +a
: "${DATABASE_URL:?DATABASE_URL is not set in .env}"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f apps/api/migrations/030_scheduled_report_delivery.sql
pnpm --filter api build
pm2 restart trackvee-api --update-env
```

Use `--update-env` only when environment variables changed.

Vehicle-owned device assignment and device-removal expiry require migration `032_vehicle_device_lifecycle_reason.sql`. Apply it after 031 and before deploying the API; without it, API queries that load vehicle lifecycle details will fail:

```bash
cd ~/yotrack
set -a
. ./.env
set +a
: "${DATABASE_URL:?DATABASE_URL is not set in .env}"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f apps/api/migrations/032_vehicle_device_lifecycle_reason.sql
pnpm --filter api build
pm2 restart trackvee-api
```

## Gateway deployment on Hetzner

```bash
cd ~/yotrack
git pull origin main
pnpm --filter gateway build
pm2 restart trackvee-gateway
```

For a controlled synthetic live-tracking capacity check, follow [`LOAD_TESTING.md`](LOAD_TESTING.md). It seeds a separate `LOADTEST` organization, simulates up to 300 GT06 devices through localhost port 5023, and includes a bounded cleanup procedure. Do not run load against customer records or a public gateway address.

## Database migrations

Schema changes require a numbered SQL migration in `apps/api/migrations/`. Never enable TypeORM synchronization. Automatic API deployments apply pending migrations through `pnpm --filter @yotrack/api db:migrate`; the manual snippets below are for recovery or historical one-time operations.

The shared notification sound catalogue requires migration `026_notification_sound_library.sql`; migration 025 must already be applied because it adds the base push-sound capability fields. Apply 026 on Hetzner before deploying the API:

```bash
cd ~/yotrack
set -a
. ./.env
set +a
: "${DATABASE_URL:?DATABASE_URL is not set in .env}"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f apps/api/migrations/026_notification_sound_library.sql
pnpm --filter api build
pm2 restart trackvee-api
```

Maintenance service history and role grants require migration `029_maintenance_records.sql`. Apply it on Hetzner before deploying the maintenance API:

```bash
cd ~/yotrack
set -a
. ./.env
set +a
: "${DATABASE_URL:?DATABASE_URL is not set in .env}"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f apps/api/migrations/029_maintenance_records.sql
pnpm --filter api build
pm2 restart trackvee-api
```

Device assignment history and vehicle lifecycle require migration `031_device_assignment_and_vehicle_lifecycle.sql`. Apply it before building/restarting the API so TypeORM can read the new columns and report generation can resolve telemetry against assignment periods:

```bash
cd ~/yotrack
set -a
. ./.env
set +a
: "${DATABASE_URL:?DATABASE_URL is not set in .env}"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f apps/api/migrations/031_device_assignment_and_vehicle_lifecycle.sql
pnpm --filter api build
pm2 restart trackvee-api
```

The migration backfills each current device link from the earliest retained telemetry point (or device creation time when no telemetry exists); those legacy dates are estimates. New assignment/transfer/replacement records have operational timestamps and attribution metadata.

Per-user Dashboard and Live Map permission overrides require migration `033_core_user_permissions.sql`. Apply after migrations 031 and 032 and before deploying the API:

```bash
cd ~/yotrack
set -a
. ./.env
set +a
: "${DATABASE_URL:?DATABASE_URL is not set in .env}"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f apps/api/migrations/033_core_user_permissions.sql
pnpm --filter api build
pm2 restart trackvee-api
```

The mobile dynamic sound module needs one signed EAS build after it is first added. Once that version is installed, adding or deactivating uploaded catalogue sounds is server-side and does not require another app build. Use device QA for Android and iOS push playback.

## Nginx

Reload Nginx only when its configuration or static routing changed:

```bash
sudo nginx -t
sudo systemctl reload nginx
```

## Verification

After backend deploy, verify `pm2 list` shows `trackvee-api` and `trackvee-gateway` online. A successful frontend build verifies compilation but does not prove Vercel promoted that commit to production.

### Airline crew trip details

Apply `052_crew_trip_location_source.sql` and `053_crew_trip_destination_eta.sql` in order before restarting the API with these changes. Set `AIRLINE_ROUTING_BASE_URL` in the API environment to an approved OSRM-compatible base URL with driving coverage for the fleet. The API sends the recent vehicle tracker coordinates and the trip's saved destination coordinates to that endpoint. Reload the PM2 environment when adding or changing this setting. ETA is unavailable where the routing service or required trip data is unavailable. Deploy the updated Admin app and distribute the updated scanner app for capture of device GPS at check-in and checkout.

### Mobile login and driver sessions

Apply `054_airline_vehicle_active_session.sql` before starting the updated API. Existing vehicle tokens require a new driver login after rollout. Deploy the Admin build for accurate vehicle session status and distribute the new mobile build for direct API login and admin-only driver logout. The mobile default is `https://api.trackvee.com/api/v1`. If the build environment defines `EXPO_PUBLIC_API_URL`, verify that it points to the intended API before building.
