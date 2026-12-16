# Known Issues

> Keep only active issues and important resolved issues whose cause/rule matters for future development.

---

## KI-001 — API deployment uses guarded GitHub Actions workflow

**Status:** Automated workflow active; verified successful on 2026-12-01

**Area:** API / Deployment

**Problem:**
PM2 runs compiled JS from `dist`; pulling source alone does not update the running API. The previous deployment workflow targeted a retired server path, user, and PM2 process name. The first automated run also showed `Load key ... error in libcrypto` because GitHub Actions could not parse the raw multiline private-key secret.

**Rule:**
Use `.github/workflows/deploy.yml` for API changes on `main`. Store the dedicated private key as Base64 in `DEPLOY_SSH_PRIVATE_KEY_B64`; the workflow decodes it before running `ssh-keygen` and SSH. Keep `DEPLOY_HOST`, `DEPLOY_USER`, and independently verified `DEPLOY_KNOWN_HOSTS` secrets configured. The workflow applies pending migrations, builds, verifies the compiled module and local HTTP response, and restarts only `trackvee-api`. The first successful deployment was commit `7b8855c` (Actions run `46715901627`); check the Actions run before reporting future deployments complete. Keep the documented manual recovery procedure for CI outages. Never put secret values in the repository or chat.

---

## KI-002 — TypeORM query builder does not support DISTINCT ON

**Status:** Active (permanent limitation)

**Area:** API / Database queries

**Problem:**
PostgreSQL `DISTINCT ON` syntax causes a 500 error when attempted through TypeORM's query builder. Observed in driver-behavior leaderboard query (`9240a88`).

**Rule:**
Any query requiring `DISTINCT ON` must be written using `repo.query()` raw SQL. Do not attempt `DISTINCT ON` via query builder.

---

## KI-003 — pg deprecation warning: "Calling client.query() when already executing"

**Status:** Monitoring (not breaking)

**Area:** API / Database / Driver Behavior

**Problem:**
Under concurrent telemetry ingestion, the `pg` driver logs a deprecation warning about calling `client.query()` when already executing. This originates from driver behavior processing running DB queries during high-frequency telemetry bursts.

**Rule:**
Not breaking, but indicates connection pool pressure. Monitor if query errors start appearing. Will need a connection pool tuning pass if volume increases.

---

## KI-004 — Shared types must support API runtime loading

**Status:** Active (build configuration)

**Area:** Monorepo / TypeScript

**Problem:**
TypeScript reads declarations from `./src/index.ts`, while runtime imports use the gitignored compiled `dist/` files. The CommonJS API requires an explicit `require` export; an import-only export map causes `ERR_PACKAGE_PATH_NOT_EXPORTED` at startup even when the API build succeeds.

**Rule:**
Keep both `import` and `require` exports for `@yotrack/types`. Build the shared types before building/restarting the API. Verify the compiled permission module can be required from `apps/api`; a successful TypeScript build alone does not verify runtime package resolution.

---

## KI-005 — react-leaflet must stay at v4

**Status:** Active (dependency constraint)

**Area:** Frontend / Map

**Problem:**
The admin portal map uses react-leaflet v4 API. v3 and v5 have breaking API differences. Custom `DivIcon` markers require the `leaflet-interactive` CSS class to receive pointer events.

**Rule:**
Do not upgrade react-leaflet. Do not remove `className="leaflet-interactive"` from custom DivIcon markers.

---

## KI-006 — Client portal permissions must be wired for every new feature

**Status:** Active (process rule)

**Area:** Client Portal / Permissions

**Problem:**
The client portal uses a DB-backed permission system (`role_portal_permissions` table). New features not added to `ORG_PORTAL_PAGES` + DB defaults will be inaccessible to org users.

**Rule:**
Every new client-facing page/feature must be configured for both B2B and B2C role profiles. Update `ORG_PORTAL_PAGES`/role defaults, the B2B and B2C role-management choices, any required DB migration defaults, and UI/API guards before closing the task. Do not assume B2B grants cover B2C; only omit a profile when the user explicitly requests it or the feature cannot apply to that organization type.

---

## KI-007 — Live status flickered on isolated low-speed GPS fixes

**Status:** Resolved; regression rule retained

**Area:** API / Admin Map / Client Portal / Mobile

**Cause:** Each client classified the latest raw speed independently, so a single noisy/deceleration fix could change Moving to Idle/Parked. Stop duration was also vulnerable to stale or unconfirmed samples.

**Rule:** Use the API's shared `vehicleStatus` from recent valid GPS fixes. Keep the 5 km/h movement entry threshold, confirm stopped state with consecutive low-speed fixes, and only calculate stop duration from a fresh confirmed stationary run. Keep status and stop-duration regression checks aligned across API, admin, portal, and mobile.

Ignition-off map status uses the first off-heartbeat timestamp: keep the vehicle Parked for two minutes, then Offline. Do not reset the timestamp for repeated off heartbeats; clear it on ignition on. This map status must not alter Device Health packet-connectivity status.

---

## KI-008 — Mobile marker tap returned to Map

**Status:** Resolved; regression rule retained

**Area:** Mobile navigation / map markers

**Cause:** Native marker `title`/`description` opened a transient callout, while vehicle detail checked `vehicles` permission before the asynchronous role-permission request finished and redirected to Map.

**Rule:** Navigating markers must use their press/select handler without a native callout. A live-map vehicle detail uses `map.view`; the Vehicles tab uses `vehicles.view`. Wait for permission loading before redirecting. Merge missing role-permission keys from defaults without overriding explicit denials.

---

## KI-009 — Vehicle-scoped alert actions and device commands

**Status:** Resolved; API regression tests passed and migration 022 was applied in production

**Area:** API / Mobile vehicle detail

**Cause:** Shared/global alert rules could affect other vehicles when edited or deleted for one IMEI. Device commands previously accepted an IMEI without checking the caller's vehicle access and engine-cut permission; an empty vehicle access list could be treated as all vehicles. The org-permissions route also accepted an arbitrary target user and organization.

**Rule:** Apply migration 022 before the new API starts. Vehicle alert mutation must lock and split/exclude only the selected IMEI; tests must cover shared/global rules and cross-tenant access. Device commands and telemetry must derive permitted devices from the authenticated user; `vehicleIds: []` means no vehicles, while `null` means all organization vehicles. Permission reads/writes must validate the target user and tenant; never accept a client-supplied organization or record-owner field.

Alert-rule list responses must also be organization- and vehicle-scoped: remove inaccessible IMEIs, and advertise edit/delete only when the caller can manage the rule's full target scope. A restricted vehicle user must never receive a fleet-wide write capability.

---

## KI-010 — Stop duration needs the first stationary sample

**Status:** Resolved; regression rule retained

**Area:** API / Vehicle detail / Mobile

**Cause:** When a vehicle had no prior moving sample, the stationary query used the first valid GPS timestamp as an exclusive lower bound. That dropped the first stationary fix and could leave a genuine stop with too few samples to calculate a duration.

**Rule:** When no moving fix exists, make the lower bound precede the first valid sample. Continue requiring at least two fresh stationary samples and break stationary runs across gaps greater than ten minutes; never infer a stop duration from stale or unconfirmed data.

---

## KI-011 — Live map zoom used a stale region during fleet fit

**Status:** Resolved; regression rule retained

**Area:** Mobile live map

**Cause:** Zooming from `camera.zoom` did not work with the iOS native map provider, while cached region values could be stale during fleet fitting.

**Rule:** Read the visible native map boundaries and zoom with `animateToRegion`; keep region refs synchronized from native callbacks and use the cached region only as an error fallback. Never depend on Google-only camera zoom for iOS.

---

## KI-012 — Gateway acknowledged GPS before persistence

**Status:** Resolved in source; production verification pending

**Area:** Gateway / API / Live tracking

**Cause:** The GT06 gateway sent a GPS ACK immediately and persisted asynchronously. A transient API/database failure after the ACK could silently discard that fix. Admin polling could also overlap and let an older response replace a newer point.

**Rule:** Await bounded API persistence before ACKing valid GPS frames; serialize socket parsing and close without ACK after persistence retries fail. Keep client poll requests serial or discard stale responses. Confirm Oracle gateway deployment and inspect live telemetry timestamps after release; UI polling cannot compensate for a tracker configured to report infrequently.

**Production verification:** A 2026-09-29 Oracle log sample shows the ATS-GO IMEI producing valid GPS frames that the active GT06 gateway parses and persists, so the protocol-name mismatch in product docs/source is not evidence that this device's frames are being rejected. In that sample, tracker timestamps lag gateway receipt by about 80–111 seconds for one batch and 10–14 seconds later; API persistence follows gateway receipt in about 6–11 ms. Socket read timeouts also recur. Continue checking DB packet intervals and device/cellular send behavior; reconcile the documented AT06 label with the protocol that actually works before changing protocol code.

---

## KI-013 — Geofence and POI CRUD must enforce tenant and module access

**Status:** Resolved; API regression tests added

**Area:** API / Mobile / Admin / Client Portal

**Cause:** Client Geofence and POI list/mutation handlers did not consistently enforce organization scope and per-user View/Add/Edit/Delete permissions. Create/update bodies could also include record ownership fields.

**Rule:** Derive a client user's organization only from the authenticated user, scope every client lookup and mutation by that organization, and enforce role defaults plus explicit OrgPerm overrides for each action. Whitelist editable fields and never accept client-supplied `id` or `orgId` as ownership. Keep regression tests for denial, cross-tenant access and ownership spoofing.

---

## KI-014 — Driver Behavior APIs must honor tenant and vehicle access

**Status:** Resolved; API regression tests added

**Area:** API / Mobile / Driver Behavior

**Cause:** Role-gating a mobile screen alone does not prevent direct API access to another tenant's vehicle data or scores outside a user's custom vehicle grant.

**Rule:** Enforce `driver-behavior` role access in the API, scope every client vehicle/group/settings lookup to the authenticated organization, apply custom `vehicleIds` to leaderboard and detail routes, whitelist editable settings, and keep score deletion internal-admin-only.

---

## KI-015 — Mobile push tokens and event links must stay scoped

**Status:** Active deployment prerequisite; source implemented

**Area:** API / Mobile notifications

**Problem:** Push-token ownership, alert delivery, or a notification event lookup could expose another user's or tenant's vehicle activity if recipient and deep-link access are not revalidated. Android delivery also cannot reach handsets until EAS Android Credentials include an FCM V1 service-account key; `google-services.json` is a separate client credential. The `preview-production` profile was checked on 2026-12-11 and has no FCM V1 key assigned.

**Rule:** Apply migrations `024_mobile_push_tokens.sql` and `057_mobile_push_campaigns.sql` before deploying the API. Bind token registration/removal and inbox reads to the authenticated user and organization. Token registration is available to signed-in client users for service announcements; tracker-alert pushes still require effective `alerts.view` and access to the triggering vehicle, and event details must recheck both. Register a permitted device after sign-in and only report it enabled after the API accepts the token. Treat an accepted Expo push ticket as accepted for sending, not proof it reached a device. Count an inbox open as a click only after the authenticated user opens their own notification. Never rely on push payload data as authorization. Native delivery also requires the configured EAS project and APNs/FCM credentials.

**Regression rule:** Do not call `getExpoPushTokenAsync()` from an `addPushTokenListener` callback. Expo token retrieval can emit the same device-token event and recurse. Register the app's Expo push token from the foreground startup/settings flow; do not attach a listener that re-fetches it.

## KI-058 — Mobile startup must not show the Expo placeholder icon

**Area:** Mobile startup / branding

**Cause:** The authenticated-session loading view used `assets/favicon.png`, which is Expo's blue placeholder icon; the native splash also referenced Expo's placeholder splash asset.

**Rule:** Use the Trackvee logo for both the JavaScript startup loading view and the native splash configuration. Do not use the generic favicon as a startup/app identity asset.

## KI-059 — Launch-image uploads must use API-hosted paths and internal authorization

**Area:** Admin App Settings / API uploads / Mobile launch screen

**Cause:** The launch-image form persisted the Admin page origin with the API's `/uploads/...` path. A local Admin origin such as `localhost` is unreachable from mobile devices. The generic image-upload route also relied only on JWT authentication, which allowed signed-in client users to consume upload storage.

**Rule:** Persist the API-returned root-relative `/uploads/...` path, proxy that path in local Admin development, and resolve it against the API origin in Mobile. Restrict upload mutations to internal staff and keep the `uploads.upload` permission check active.

---

## KI-016 — Android notification sound resources cannot contain hyphens

**Status:** Resolved; regression rule retained

**Area:** Mobile / Android EAS prebuild

**Cause:** Expo's Android notification config plugin turns bundled sound filenames into Android resource names, which reject hyphens.

**Rule:** Name custom Android notification sound files with lowercase letters, digits, and underscores only (for example, `trackvee_alert.wav`). Keep the filename identical in the Expo plugin config, Android notification channel, and push payload; verify with `expo prebuild --platform android` before starting an EAS build.

---

## KI-017 — Authenticated back navigation must not reveal onboarding

**Status:** Resolved; regression rule retained

**Area:** Mobile authentication / navigation

**Cause:** The public Get Started route remained in the root stack after login, so native back navigation could reveal onboarding while the user was authenticated.

**Rule:** On successful sign-in or authenticated startup from a public route, dismiss the public stack history before replacing the route with `/map`. Test Android hardware back and iOS swipe-back from the authenticated root.

## KI-044 — Get Started must open sign-in on the first tap

**Area:** Mobile authentication / navigation

**Rule:** Make the Get Started action idempotent and replace the public intro route with `/login`, so rapid taps cannot stack duplicate login pages. The login back arrow returns to `/` with the same unframed arrow treatment used across mobile navigation.

---

## KI-018 — Per-alert mobile sounds require provisioned native channels

**Status:** Shared sound catalogue implemented; migrations, one EAS release and device QA required

**Area:** API / Mobile push notifications

**Cause:** Android notification channel sound is immutable, and older app builds only register the original Trackvee channel. Sending a newly selected sound to an old channel silently plays the old sound or no sound.

**Rule:** Apply migrations 025 and 026 before deploying the API. The mobile app must create built-in channels and install active uploaded tones before registering sound capability and installed IDs. Keep legacy fallback for tokens without that capability or an uploaded sound. Uploaded tones are global catalogue records managed only by internal sound managers; client reads require effective `alerts.view`. One EAS build is needed to install the native runtime module; subsequent tone uploads do not require a rebuild. Validate Android and iOS custom-tone delivery on physical devices.

---

## KI-019 — Mobile organization user grants require migration 027

**Status:** Active deployment prerequisite

**Area:** API / Mobile Users / Client permissions

**Problem:** Mobile Users adds nullable per-user grants for Driver Behavior, Reports, and Users. The API entity expects these columns, so deploying the API before the production database migration can fail permission queries.

**Rule:** Apply `apps/api/migrations/027_extended_user_permissions.sql` to production before rebuilding/restarting `trackvee-api`. Keep `NULL` as role-default inheritance; `false` is an explicit denial. User CRUD and permission writes must continue enforcing organization, role hierarchy, action grant bounds, and vehicle scope in the API.

---

## KI-020 — Mobile push preferences must remain device- and tenant-scoped

**Area:** API / Mobile notifications

**Problem:** A client may change sound behavior only for its own registered push token. A caller-supplied token must never allow changing another account's notification preferences.

**Rule:** Require effective `alerts.view`, validate the Expo token, and update only the row matching authenticated user ID, organization ID, and token. Combine the per-device sound preference with the alert rule's sound setting. Default existing registrations to sound enabled through migration `028_mobile_push_preferences.sql`.

---

## KI-021 — Maintenance distance reminders are approximate

**Status:** Active product constraint

**Area:** Maintenance / Odometer reminders

**Problem:** The current tracker telemetry does not expose a verified cumulative odometer field. Distance since service is calculated from the user-entered service odometer and GPS displacement, which can be incomplete or noisy.

**Rule:** Keep GPS-derived mileage labeled Estimated, require the entered service odometer baseline before evaluating distance thresholds, and never represent the estimate as an authoritative odometer. Date reminders work independently. Apply migration `029_maintenance_records.sql` before deploying the API.

**Alert timing:** Service-type alert rules evaluate on the vehicle's next valid telemetry packet. They do not currently run from a wall-clock scheduler, so a vehicle that stops reporting will not receive an alert exactly at its due time until reporting resumes.

---

## KI-022 — Cross-module Nest providers must be exported

**Status:** Regression rule

**Area:** API / NestJS module wiring

**Problem:** The API failed to bootstrap when `TelemetryService` injected `MaintenanceService` from `MaintenanceModule`; importing the module alone does not expose its provider.

**Rule:** Any provider injected by a different Nest module must be listed in the owning module's `exports`. Verify module dependency injection at application startup, not only with TypeScript compilation.

---

## KI-023 — Mobile maintenance distance selection is an interval

**Status:** Regression rule

**Area:** Mobile / Maintenance reminders

**Problem:** The mobile service form offers 500–10,000 km steps. Persisting the selected step as an absolute due odometer makes a vehicle whose current estimated odometer is already higher appear overdue even when its due date is in the future.

**Rule:** Treat the selected value as distance after service. Require the entered service odometer and persist `serviceOdometerKm + selectedIntervalKm` as `nextDueOdometerKm`. The API correctly marks a record overdue when either its due date has passed or its estimated current odometer has reached the absolute due odometer.

---

## KI-024 — GT06 CRC warnings from the wrong checksum variant

**Status:** Fixed in source; Oracle deployment verification pending

**Area:** Gateway / GT06 protocol

**Cause:** The parser calculated CRC-16/IBM (`0xA001`), but captured GT06 login, heartbeat, and GPS frames use CRC-ITU/X-25 (`0x8408`, init/final XOR `0xFFFF`). It logged false non-fatal mismatch warnings while still processing packets.

**Rule:** Keep checksum coverage from the length byte through the serial number and keep the captured frames' big-endian checksum byte order. Do not reject frames or alter GPS ACK behavior for this fix. After deployment, verify CRC warnings stop while GPS persistence and tracker ACKs continue.

---

## KI-025 — Raw device identifiers must not appear in client UI

**Status:** Regression rule

**Area:** Client portal and mobile privacy

**Problem:** Raw tracker IMEIs can leak through device lists, health panels, fallback vehicle labels, search, reports, notification details, or command prompts.

**Rule:** Treat IMEI as an internal API/route key only. Never render, search, export, or use it as a client-facing fallback; use a vehicle plate/name, display ID, or generic vehicle label. Review portal and mobile UI whenever a device response is added to a screen.

---

## KI-026 — Legacy device installation dates are estimated

**Status:** Active until migration 031 is applied

**Area:** Device inventory / vehicle history / reports

**Problem:** Before assignment history existed, the database stored only the current `devices.vehicle_id`. Migration 031 backfills the current link starting at the earliest retained telemetry point (or device creation time when no points exist); that cannot recover the actual historical installation or replacement date.

**Rule:** Apply `031_device_assignment_and_vehicle_lifecycle.sql` before deploying the API. Treat rows with action `legacy` as approximate installation history. For all new assignment, transfer, and replacement actions, write a time-bounded assignment record transactionally. Reports must attribute packets by tracker timestamp within the assignment interval and must not infer past ownership from the current device link.

---

## KI-027 — Device inventory SQL must account for legacy owner ID types

**Status:** Resolved; regression rule retained

**Area:** Admin / Device inventory

**Cause:** The inventory query joined UUID `users.id` directly to text `vehicles.owner_id`, causing PostgreSQL to reject the query and return HTTP 500 for every inventory request. The owner field also represents the vehicle's record owner, not necessarily the current operational owner.

**Rule:** Do not join/display `vehicles.owner_id` for the device inventory list. Cast incoming city, organization, and user filter IDs to UUID in raw SQL predicates; preserve the client-user permission filter independently of display columns.

---

## KI-028 — Device-removal expiry must remain distinguishable from manual expiry

**Status:** Active deployment prerequisite

**Area:** Device assignment / vehicle lifecycle

**Problem:** Removing a tracker expires its vehicle, while manual expiry and archive have different reactivation rules. Treating all expired states alike could accidentally reactivate a manually expired vehicle when a tracker is assigned.

**Rule:** Apply `032_vehicle_device_lifecycle_reason.sql`. Set `lifecycle_reason = 'device_removed'` only when removal causes expiry; only that state may be automatically reactivated by assigning an in-stock device. Keep the operation transactional and keep expired vehicles out of live telemetry, map markers, and live status counts while retaining client vehicle-list visibility (including an `Expired` map-panel row), history, and reports.


## KI-029 — Device unassignment must not trigger cross-vehicle conflict

**Area:** Admin vehicle device assignment

**Problem:** The device conflict guard treated `vehicleId: null` (remove/unassign) as a transfer to a different vehicle, blocking device removal with “Device Already Assigned”.

**Rule:** Only reject a direct assignment when both the old and requested vehicle IDs are non-null and different. Preserve transactional assignment closure and the vehicle-expiry transition on intentional removal.

---

## KI-030 — Synthetic live load tests must use isolated tracker identities

**Status:** Active operational safeguard

**Area:** Oracle / GT06 gateway / telemetry database

**Problem:** A GT06 load test writes persistent telemetry, updates device heartbeat state, and opens real TCP sessions on the production gateway. Unscoped dummy records can pollute customer maps/reports or create avoidable production pressure.

**Rule:** Use only the bounded `apps/gateway/scripts/gt06-load-test.mjs` simulator with a uniquely seeded `LOADTEST` organization and an unused reserved IMEI prefix. Run from Oracle to localhost, ramp 10 → 50 → 100 → 300 devices, monitor API/gateway/database health at every stage, stop on errors or rising lag, and clean up the exact run before declaring completion. Never simulate a customer's real IMEI or direct traffic at a public endpoint.

---

## KI-031 — Admin map must avoid fleet-wide work on idle renders

**Status:** Fixed in source; production browser verification pending

**Area:** Admin / Live map / large fleets

**Cause:** Unchanged five-second telemetry responses replaced map state and repeated trail/marker work. Marker animation visited every vehicle continuously, and the stale-status timer reran the full marker update including road snapping. Follow windows also rerendered their Leaflet maps during every drag event and could open over occupied windows.

**Rule:** Keep unchanged telemetry state stable; memoize derived visible points/IDs; animate only moving or transitioning markers at a bounded frame rate; refresh stale status separately from position/snap work. Follow windows must choose free viewport positions, snap to free grid slots after dragging, and avoid React/Leaflet renders for each pointer move. Verify pan, sidebar resizing, and several simultaneous follow windows with a large fleet after deployment.

---

## KI-032 — History requests must not silently truncate dense date ranges

**Status:** Fixed in source; production verification requires vehicle/date-specific check

**Area:** API / Admin / Client portal / Mobile / History and Replay

**Cause:** History consumers requested one capped result page from an ascending date range. Dense ranges could omit later points, including long parked periods. Portal also used GPS-invalid fixes for endpoints, and stop segments could count a long location jump as parked time.

**Rule:** Keep deterministic `(timestamp, id)` ordering, bounded API pages, and fetch until a short page is returned. Filter invalid GPS fixes consistently across clients. Any >10-minute telemetry gap ends the GPS route segment, remains visible as a `GPS data gap`, and is drawn only as a dashed connector. If the last fix is stationary (<=2 km/h), the next fix is moving (>=5 km/h), and the gap is 10–15 minutes, extend the stop event through the first moving fix but mark its duration as estimated and state that the gap is included. Never present this as recovered/confirmed GPS data. Gaps over 15 minutes remain unconfirmed and excluded from stop duration. Keep this behavior aligned across admin, portal, and mobile. START is a green circle, END a red circle, and parked `P` markers are black.

## Mobile native startup checks

Android MapView requires a configured Maps SDK key. A physical-device crash was confirmed with `API key not found`; rebuild and reinstall after configuring `GOOGLE_MAPS_ANDROID_API_KEY` for the EAS profile. Use the native Standard map basemap for online street views. Do not stream the public `tile.openstreetmap.org` raster endpoint through react-native-maps `UrlTile`: its Android tile provider cannot set the app-identifying User-Agent required by the OSM tile policy and produces an `Access blocked` tile. Offline downloads still require a licensed tile source and must not depend on public OSM tiles. Check every mobile map screen when changing tile configuration. See apps/mobile/BUILD_CHECKLIST.md.

For SDK 57, offline tile-cache calls using cacheDirectory and legacy filesystem functions must import expo-file-system/legacy. Typecheck before building to prevent undefined filesystem constants and deprecated API calls.

---

## KI-033 — Alert web push settings must not imply delivery

**Status:** Active feature gap

**Area:** API / Admin / Client portal / Web notifications

**Problem:** Browser alert notifications are polled while the authenticated client portal is open. Admin browser alerts are off by default and are individually opt-in from Settings; the preference is stored per admin user in that browser. Closed-browser/background Web Push subscriptions, service-worker delivery, and custom browser sound are not implemented.

**Rule:** Keep client portal notifications permission-gated and tenant/vehicle-scoped. Keep admin notifications disabled unless that admin explicitly enables them, and preserve that preference through refresh and logout/login on the same browser. Derive events only from authenticated alert logs and honor each rule's browser-notification setting. Describe foreground polling as available only while the web app is open. Do not claim closed-browser Web Push or custom browser sound until subscription registration, service-worker delivery, and provider configuration are implemented and verified. Do not treat mobile Expo credentials as web-push configuration.

## KI-050 — Alert triggers must honor their configured conditions

**Problem:** Alert types can silently stop working or trigger too early if evaluator branches, duration thresholds, zone lookups, or schedules drift from the rule form.

**Rule:** Evaluate Offline on a bounded timer using the assigned device's organization and last-seen time; log once per outage. Apply configured durations to Idle, No GPS, and Over Parking, resetting after a condition break or long telemetry gap. Load geofences, POIs, and speed zones through organization-scoped internal lookup methods. Require exact rule/device organization matches, check schedules for both packet-driven and background alerts, and keep browser notification polling behind the authenticated scoped alert-log API. Cover these cases with focused regression tests before changing the alert engine.

Alert weekdays, date ranges, and time windows are defined in Pakistan local time (`Asia/Karachi`); evaluate them in that timezone rather than the server's local timezone. For Android app push, Expo also requires an FCM V1 service-account credential configured for the EAS project/build profile; an Expo push token alone does not mean Android delivery is configured.

## KI-034 — Airline scanner sessions must stay scoped

Vehicle JWTs are accepted only on explicitly marked scanner endpoints and require a current airline–vehicle assignment. Card lookups must use the session airline, and trip reads and writes must use both the session airline and vehicle. Manual card lookup requires the same authenticated vehicle session as NFC scanning.

## KI-035 — Airline stops must use fresh locations

Prefer a fresh scanner GPS fix, fall back to a valid tracker fix from the past two minutes, and save an unavailable source when neither exists. Replay must use telemetry during the trip and the historical tracker assignment at each point. Exclude invalid GPS fixes and show gaps over 10 minutes.

## KI-036 — Airline trip review must follow the selected crew record

Keep group membership aligned between the Trips list and Detail. Use the selected crew trip for scan pins, the vehicle GPS window, distance, and ETA. Preserve distinct planned and actual stop coordinates. A missing destination, fresh fix, routing configuration, or route response makes ETA unavailable.

## KI-037 — Mobile login and driver sessions must use the current API

Both mobile login flows default to the canonical HTTPS API origin. Restore driver details only after validating the vehicle token with the API. Bind each assigned vehicle to one active session ID. Driver sessions restore on the same device and cannot be ended or replaced by another driver login before expiry. Authorized Admin staff can revoke the session from the vehicle table or by changing its PIN.

## KI-038 — Keep internal permissions persistent and enforced

**Status:** Verified in production on 2026-12-03; migration 060 applied and API deploy run `47073430169` passed

**Area:** Admin / internal roles

**Problem:** The old Trackvee Roles matrix was static and session-only. The replacement uses a separate internal-role permission table, a shared page/action catalog, Admin UI route/action checks, and API enforcement. Migration 060 now reconciles both historical permission tables in production.

**Rule:** Keep the navigation/catalog, UI action checks, and API route mapping in sync. Every new Admin page, nested page, CRUD action, or global feature must have an explicit catalog key and API mapping. Super Admin always has full access and remains locked. Only Super Admin can change Admin grants; Admin cannot change its own grants and must follow saved permissions in both UI and API. Never allow edits to a Super Admin account. Preserve tenant checks for client roles.

Internal user CRUD and force sign-out follow the saved `users` grants; the API still protects Super Admin accounts and disallows creating or assigning the Super Admin role through the Users API.

## KI-039 — Push campaign scheduler must claim valid IDs

**Status:** Fixed in source; production redeploy required

**Area:** API / mobile push campaigns

**Problem:** Production logs showed the due-campaign worker passing an undefined campaign ID to TypeORM. The API restarted and served requests, but scheduler processing logged an error.

**Rule:** Claim due campaigns inside a transaction with `FOR UPDATE SKIP LOCKED`, update only selected IDs, validate every ID before dispatch, and isolate a failed campaign so it does not stop the remaining due batch.

## KI-040 — Composed notification audience filters must validate and query safely

**Status:** Fixed in source; production redeploy required

**Area:** API / Admin mobile push campaigns

**Problem:** The audience UI sent `mode: filters`, but preview validation rejected it; the city options query also passed an optional null search parameter through TypeORM.

**Rule:** Keep the accepted audience modes aligned with target normalization and resolution. Add optional search predicates only when a search value exists instead of binding null to `ILIKE`.

**UI regression rule:** Keep searchable audience dropdowns under one controlled open-state owner, close on outside pointer and Escape, provide a select/deselect-all toggle for visible options, and portal the menu outside scroll/overflow containers while anchoring it to its trigger. Keep the campaign-history card overflow visible so the shared date-range picker can extend outside the card. Campaign history detail must open on its own route rather than inline below the list.

## KI-041 — Push campaign links and labels use the global display ID

**Area:** API / Admin mobile push campaigns

**Rule:** Allocate campaign `display_id` values from `global_display_id_seq` with a database unique constraint. Show the plain numeric ID (without a `#` prefix) as the first campaign-history column and use it in detail URLs. Resolve report routes by display ID, while keeping internal UUIDs for recipient relations and cancellation actions. Treat `partial` as at least one Expo push accepted and at least one target device failed or had no registration; it is not proof of handset delivery. Keep separate user, email, client, and city columns in the report, and make its CSV include the campaign summary, audience breakdown, and recipient-level outcomes. Apply migration `058_push_campaign_global_display_id.sql` before deploying the API.

## KI-042 — Expo native modules must exist in the installed app binary

**Area:** Mobile / Expo runtime

**Problem:** A JavaScript bundle may fail at startup with `Cannot find native module 'ExpoAsset'`, followed by `main has not been registered`, when the installed Expo Go/development/production binary does not include the native module expected by the bundle.

**Rule:** Keep Expo packages on the versions recommended for the installed SDK, verify native module autolinking for Android/iOS, and rebuild/reinstall the app binary after adding or upgrading native modules. Restarting Metro or exporting JavaScript cannot add a missing native module to an already installed binary.

## KI-043 — Keep onboarding vehicle rotation a native transform string

**Area:** Mobile / Get Started animation

**Problem:** Interpolating string headings into the car image's `rotate` transform can produce a nested transform object at runtime on the installed React Native/Expo combination, triggering `Transform with key of "rotate" must be a string` and preventing app startup.

**Rule:** Keep the onboarding route position animated, but pass a plain degree string to the image rotation transform. Do not feed a string interpolation object into this transform unless verified on the target native runtime.

## KI-044 — Keep client-user access permissions aligned across surfaces

**Area:** Admin / client portal / mobile / API

**Problem:** Admin UI permission keys can differ from the global API route mapping, portal profile and permission saves can partially succeed when split across requests, and mobile must select B2C defaults from the authenticated organization type.

**Rule:** Route internal-staff `/users` actions by the target user's role (`client-users` for client accounts, `users` for staff); map org-permissions GET to `client-users.permissions.view` and writes to `.edit`. Hide permission editors unless the caller has the corresponding grant. For client-managed user create/update, include permission changes in the same user payload so the API validates the grant against `add`/`edit`. Keep mobile `client_user_b2c` role-map selection and fallback tied to `organizationType`, and include `organizationType` in portal permission-resolution effect dependencies. When hydrating the Admin role matrix, retain every action supported by the feature catalog; do not hard-code a reduced action list that drops B2C grants such as Reports:export. Preserve API tenant, role-hierarchy, action-grant, and vehicle-scope checks.

## KI-045 — Rate-limit public credential entry points

**Status:** Deployed to Oracle on 2026-12-03; API deploy run `47073430169` passed

**Area:** API authentication / airline driver login

**Rule:** Apply a bounded, normalized-identifier failure window to password and vehicle-PIN login routes; reset the bucket after successful authentication and return a generic retry response after the limit. Do not store raw credentials in limiter keys or logs. Revisit the store if the API is scaled beyond one PM2 process.

The current limiter is process-local and suitable for the existing single-fork API. Use a shared store before scaling the API to multiple workers/instances.

## KI-046 — Keep migration baseline probes aligned with required schema

**Status:** Verified in production on 2026-12-03; migration 060 applied by deploy run `47073430169`

**Area:** API migration runner

**Rule:** When a pre-ledger database is recognized from a production baseline, record a historical migration as applied only when its required schema marker exists. Preserve already deployed migration filenames/checksums; repair historical gaps with a new idempotent forward migration. Run API regression tests before applying migrations in automated deployment.

## KI-047 — Do not track generated Next.js output

**Status:** Removed from Git and deployed on 2026-12-03

**Area:** Public website / Git

**Rule:** Ignore `apps/web/.next` and commit source/configuration only. Keep the monorepo pnpm lockfile authoritative; do not retain an app-local npm lockfile that Next mutates to add platform SWC packages.

Before fast-forwarding, the Oracle deployment workflow checks whether the legacy `.next` output is still tracked and restores it only when present. Keep this check conditional because current repository revisions no longer track that path.

## KI-048 — Configure reproducible workspace linting

**Status:** Open; typechecks and builds pass, lint is not currently runnable consistently

**Area:** Admin / portal / web / mobile tooling

**Problem:** Admin and portal lint scripts invoke ESLint without the executable or a repository lint config. Web `next lint` opens an interactive setup prompt, while the mobile `expo lint` command does not complete non-interactively. `pnpm -r lint` therefore cannot act as a CI quality gate.

**Rule:** Add and pin a deliberate shared ESLint configuration and non-interactive scripts for all workspaces before requiring lint in CI. Do not treat a passing TypeScript build as a successful lint run.

## KI-051 — Keep mobile back icons visually consistent

**Status:** Resolved; regression rule retained

**Area:** Mobile navigation

**Cause:** Back controls used separate `back` and `arrow-left` definitions and different rendered sizes, so the same navigation action looked inconsistent between screens.

**Rule:** Keep both names aliased to the shared left-facing arrow path and render them at 20px across the mobile app. Keep calendar chevrons and media transport controls separate.

## KI-052 — Keep mobile page transitions consistent

**Status:** Resolved; regression rule retained

**Area:** Mobile navigation

**Cause:** The root stack used a fade transition while several routes overrode it with the platform default, producing different page-open and back motion.

**Rule:** Use the shared native-stack `slide_from_right` animation for pushed pages, with the matching reverse pop and interactive back gestures. Do not apply page-stack motion to tab switching or modal transitions.

## KI-053 — A private SSH key was committed to repository history

**Status:** Tracked copy removed locally; exposed key must be revoked and replaced

**Area:** Security / Repository credentials

**Problem:** `ssh-key-2026-09-17.key` is a valid 2048-bit private key and appears in commit `47aa937`. Removing the current tracked copy cannot remove it from Git history or remote clones.

**Rule:** Treat the key as compromised. Remove its matching public key from every server/account where it is authorized, issue a replacement, and keep private keys outside the repository. Ignore `*.key`; never commit private keys, even in a private repository.

## KI-054 — API DTO validation requires runtime DTO classes

**Status:** Active hardening follow-up

**Area:** API / Input validation

**Problem:** Nest's global `ValidationPipe` only validates class DTOs carrying class-validator metadata. Runtime DTOs are now used for auth refresh, telemetry, tracker check-in/import/commands, vehicle CRUD/import/lifecycle, airline and crew operations, push campaigns, organizations, cities, alerts, geofences, POIs, speed zones, share links, and vehicle groups. Remaining routes include user, report, role-permission, billing, site-settings, driver-behavior, and notification-token bodies; inline types there still need explicit review, and generic nested objects need domain-level shape checks.

**Rule:** Use DTO classes with validators for request bodies, especially authentication, device commands, tenant/role changes, and bulk operations. Preserve service-level authorization and tenant scoping; DTO validation does not replace either.

## KI-055 — Production dependency graph has outstanding advisories

**Status:** Partially remediated; full audit scan still required

**Area:** Security / Dependencies

**Problem:** A prior `pnpm audit --prod` reported 145 findings across the workspace. Compatible fixes now remove the `bcrypt@5` → `node-pre-gyp` → `tar` chain, and pin Expo's `shell-quote` and `node-forge` to patched versions. A fresh full audit did not return during this run, so remaining advisories and reachability are not verified.

**Rule:** Review advisories by affected workspace, dependency path, runtime reachability, and patched version. Upgrade in small compatible batches and rebuild the affected apps; do not run broad forced upgrades without checking Expo/React Native compatibility.

## KI-057 — Scope speed-zone reads and mutations to the caller

**Status:** Resolved locally; regression tests added

**Area:** API / Tenant isolation

**Cause:** Speed-zone update/delete loaded records by ID only, and a client without an organization could receive the unfiltered zone list.

**Rule:** Client speed-zone list/update/delete operations must derive organization scope from the authenticated user. Never accept a tenant ID from the request body to transfer ownership; keep a regression test for missing-organization and cross-tenant access.

## KI-056 — GT06 device identity is not cryptographically authenticated

**Status:** Active high-risk protocol limitation; unknown IMEIs are now rejected

**Area:** Gateway / Device protocol

**Problem:** The public GT06 login parser extracts only an IMEI; it does not verify a per-device secret or cryptographic identity. A remote party able to reach the TCP gateway may spoof a registered IMEI and submit false telemetry. Rejecting unregistered IMEIs prevents arbitrary IDs from being persisted but does not authenticate a real tracker.

**Rule:** Do not treat IMEI as a credential. Before claiming spoofing is prevented, add a tracker-supported per-device authentication mechanism or a compatible authenticated protocol and validate it before registering sockets or accepting GPS. Coordinate protocol changes with the installed tracker models.

## KI-060 — Keep Client Portal support sessions isolated from Admin authentication

**Status:** Resolved locally; cross-origin production verification remains

**Area:** Admin / Portal authentication

**Cause:** The Admin “Login as this user” action replaced the Admin browser token and did not hand off authentication to the Client Portal, so the flow could lose the Admin session or fail on the client-only portal.

**Rule:** Open the Portal in a separate popup, transfer its short-lived target-user token through exact-origin and expected-window-checked `postMessage`, and keep it only in that tab's `sessionStorage`. Portal API requests must prefer that token without refresh fallback. Exit view clears only the support token and closes the popup. Never present support impersonation as screen/video remote control.

## KI-061 — Keep mobile privacy disclosures and deletion access accurate

**Status:** Resolved locally; verify published pages and confirm the customer retention schedule before Play submission

**Area:** Marketing website / Mobile privacy

**Cause:** The public policy named an old hosting provider, claimed a fixed vehicle-history retention period without a matching purge job, omitted phone-location-at-scan and push-token handling, and the mobile app had no links to privacy or deletion pages. The website consent controls also left analytics enabled after decline.

**Rule:** Keep the public privacy policy aligned with deployed providers and actual app data. Do not promise a fixed telemetry retention period unless the customer agreement and deletion process enforce it. Request phone location only for foreground crew scan/check-in/out, keep background location absent, gate optional site analytics on the saved consent choice, and keep the public deletion-request URL reachable from the app's More menu. Removing one user's login must not erase organization-owned fleet records. Keep Play service-account JSON ignored by Git.

## KI-062 — Mobile app analytics must remain disclosed and screen-only

**Status:** Existing API and migration deployed on 2026-12-11. Source now enables always-on foreground analytics for signed-in client users and hides all tracking controls/labels in the app; these changes are local and require API/Admin/mobile releases and device verification.

**Area:** Mobile / Admin app tracking / Privacy

**Problem:** Support needs a current app-install inventory and page usage detail. Android Play Store apps cannot read IMEI on ordinary consumer installs, and app tracking must not turn into background location or content recording.

**Rule:** Always collect only while a signed-in client user uses the app, and disclose this in the public privacy policy. Do not show a tracking label, prompt, or user-facing control in the app. Capture only a resettable account-scoped install ID, manufacturer/model, OS/app versions, safe screen categories, and foreground duration. Do not collect IMEI, SIM phone number, phone GPS, raw route parameters, screenshots, or keystrokes. Derive user/organization from JWT and reject events for installs outside that account/tenant. Sponsor placement event types are a future extension point only; do not render or target ads until the separate sponsor campaign, disclosure, and reporting flows exist.

## KI-063 — Mobile Device Health must use its own role grant

**Status:** Fixed locally; not pushed

**Area:** Mobile / Client Portal permissions

**Cause:** The Mobile More menu and Device Health screen checked `vehicles.view`, while the API and Client Portal Roles use the separate `device-health.view` grant. The client dashboard also rendered health summaries when the grant was disabled.

**Rule:** Gate the Mobile menu entry, Mobile Device Health data loading, and client Portal health summaries/data requests with `device-health.view`. Keep the API authorization and organization/per-user vehicle scoping in place; never use `vehicles.view` as a substitute for this feature grant.

## KI-064 — B2C Individual primary login must use the B2C profile

**Status:** Primary-login flow fixed in source; migrations 063 and 065 plus frontend/API deployment must be applied for the full B2C override flow

**Area:** Organizations / Client roles / Authentication

**Cause:** Organization creation assigned `client_owner` to every primary login, but only `client_user` in a B2C organization resolves `client_user_b2c`. The B2C role profile was therefore saved but unused for the individual account.

**Rule:** Create B2B primary accounts as fixed `client_owner` and B2C Individual primary accounts as `client_user`. Keep one login user row with the organization's email; B2C has no extra client-managed users. Apply migration `063_b2c_individual_single_login.sql` to existing B2C owner accounts and increment `token_version` so sessions reload under the restricted B2C profile. Apply `065_b2c_user_feature_overrides.sql` to preserve and enable the full per-user action override catalog. Organization password changes must target the primary role selected by organization type. Never let a user-level override mutate the shared `client_user_b2c` role profile.

## KI-065 — Keep Admin server operations allowlisted

**Status:** Implemented locally; manual dispatch token and Admin/API rollout pending

**Area:** Admin / Infrastructure operations

**Cause:** Server status and deployment controls need to remain available to authorized staff without exposing an SSH key or shell executor in the Admin browser.

**Rule:** Read only host metrics and allowlisted `trackvee-api`/`trackvee-gateway` PM2 fields. The only mutating action dispatches `deploy.yml` on `main`, which runs existing regression checks, migrations, build, restart, and health checks. Preserve automatic push deployments. Require `server-operations.view` or `.execute` as appropriate, audit dispatches, keep the Actions token only in server `.env`, and never accept arbitrary command/workflow/ref values from requests.

## KI-066 — Gate Mobile Share Links with its own permission

**Status:** Fixed locally; not pushed

**Area:** Mobile / Client Portal permissions

**Cause:** More displayed Share Links based on unrelated Fleet Tools visibility, so users without `share-links.view` could enter the screen and receive a generic API failure.

**Rule:** Gate the More row and direct screen data loading with effective `share-links.view`, wait until permissions resolve before requesting data, and preserve API tenant/vehicle checks. Show the API's safe error message when loading fails.

## KI-067 — Resolve Share Link tenant from the selected vehicle for Admin

**Status:** Fixed locally; not pushed

**Area:** Admin / Portal / Mobile / Share Links

**Cause:** Share Link creation always used the authenticated user's `organizationId`. Internal Admin accounts have no client organization, so the API threw a generic error on create.

**Rule:** For internal staff, derive the link organization from the selected IMEI's assigned vehicle and reject unassigned or tenantless vehicles. For client roles, continue requiring the selected device to be in the authenticated organization and within the caller's vehicle scope. Never accept a client-supplied organization ID.

## KI-068 — Keep missing mobile OS permissions recoverable from Map

**Status:** Fixed locally; not pushed

**Area:** Mobile / Map / OS permissions

**Cause:** First-run permission prompts happen once, so a user who denies or skips Location or Notifications had no persistent reminder on the app's home map.

**Rule:** Show an independent Map notice for each missing OS permission, let the user retry while `canAskAgain` is true and open system Settings otherwise. Recheck when the app returns to foreground and hide each notice only after that OS permission is granted. Do not equate notification permission with a registered Expo token or enabled push delivery.

## KI-069 — Validate shared public social profile links

**Status:** Fixed locally; not pushed

**Area:** Admin Website Settings / marketing website / Mobile

**Cause:** Social profile links are externally opened from public pages and must not accept script or unrelated-site URLs from settings.

**Rule:** Store LinkedIn, Facebook, Instagram, and TikTok links with the existing contact settings. Require HTTPS and the matching platform hostname on writes and validate again before rendering/opening. Render an icon only when `enabled === true` on both the marketing footer and Mobile More; treat string values such as `"false"` as disabled. Mobile taps use `Linking.openURL` for OS app handoff, not Expo's in-app browser.

## KI-070 — Keep one marketing homepage footer

**Status:** Fixed locally; not pushed

**Area:** Marketing website / homepage

**Cause:** The homepage already renders its footer inside `CtaBanner`; adding a second footer component after `<main>` duplicated the whole footer.

**Rule:** Keep the existing `CtaBanner` footer as the only homepage footer. Pass its social-link settings into that footer; do not add another footer at the page level.

## KI-071 — Keep local website assets isolated from production builds

**Status:** Fixed locally; not pushed

**Area:** Marketing website / Next.js development

**Cause:** Next development and production builds shared `.next`, allowing a build to replace the active dev server's manifests and chunks. Default partner logos also depended on Clearbit hosts that were not resolving.

**Rule:** Keep Next development output in `.next-dev` and production output in `.next`; ignore both generated directories. Do not use Clearbit URLs as default partner assets. When changing the development output directory, restart the local Next dev server so it reloads the configuration.

## KI-072 — Use approved providers for mobile map data

**Status:** Public OSM bulk downloads removed locally; road snapping disabled unless an approved endpoint is configured

**Area:** Mobile / maps / vehicle location privacy

**Cause:** Mobile offered city-wide prefetches from the public OSM tile server and sent fresh vehicle coordinates to the public OSRM demo endpoint.

**Rule:** Do not bulk-download public OSM tiles. Keep attribution visible for any cached OSM tiles. Configure `EXPO_PUBLIC_ROAD_SNAP_BASE_URL` only with an approved HTTPS endpoint; otherwise use the original tracker coordinate. A licensed offline tile provider has not been selected yet.

## KI-073 — Confirm push-token removal before mobile sign-out

**Status:** Fixed locally; not pushed

**Area:** Mobile authentication / push notifications

**Cause:** The app discarded its local Expo token after a best-effort server delete, even when that request failed, leaving the prior account registered on the server.

**Rule:** Clear push-token and auth state only after the authenticated API confirms push-token removal. On failure, keep the session active and show a retryable sign-out error.

## KI-074 — Fail closed when mobile permissions cannot load

**Status:** Fixed locally; not pushed

**Area:** Mobile / Client Portal permissions

**Cause:** Failed permission requests were replaced with fallback role grants, so the UI could show features inconsistent with the saved organization override.

**Rule:** If role-permission or organization-override loading fails, expose no feature grants until a successful response. Keep API permission guards authoritative.

## KI-075 — Keep airline management APIs behind internal permissions

**Status:** Fixed locally; not pushed

**Area:** API / Airline crew data / tenant permissions

**Cause:** `/airlines` management and trip-read endpoints were available to any authenticated client role. Tenant scoping alone still exposed crew records, including residential coordinates, without an explicit B2B/B2C feature grant.

**Rule:** Keep current airline management and trip-read APIs internal-only until client airline/dispatch pages have explicit B2B and B2C role grants and API permission checks. Preserve public vehicle PIN login and allow vehicle-session JWTs only on handlers marked with `AllowVehicleSession`. Internal staff actions must still pass through the internal role-permission interceptor.

## KI-076 — Match airline crew only by authoritative Crew ID

**Status:** Phase 1 committed on main; Phase 2 exact-ID import review is implemented locally. Production migration status is unverified.

**Area:** Airline Crew / duty sheet import / crew location privacy

**Cause:** Trackvee's generated crew display number and internal UUID are not the airline's source Crew ID. Matching by crew name can silently attach duty-sheet assignments or residential coordinates to the wrong person.

**Rule:** Store the airline-supplied Crew ID as text, trim surrounding whitespace but preserve leading zeroes, and enforce uniqueness within the airline. Never infer or backfill it from a name or Trackvee-generated ID. Reject or hold rows with missing/unmatched Crew IDs; do not import home coordinates until the airline roster has been reconciled by exact Crew ID.

## KI-077 — Keep airline duty sheets private and review extracted rows

**Status:** Migration 067 was applied by successful API deployment 089e0fb; live airline workflow verification remains pending

**Area:** Airline duty sheet PDF import / crew data privacy

**Cause:** Duty sheets contain operational data and may also contain phone numbers and other personal details. A generic public upload or storing full extracted PDF text would expose data beyond the dispatch review requirement.

**Rule:** Accept only bounded, signature-checked PDFs; store the original outside the public web root with restrictive directory/file modes; persist only explicitly parsed operational columns and exact Crew IDs; never persist phone, gender, full page text or residential coordinates in solver-facing drafts. Scope every read/write by organization and airline, make retries idempotent by file hash, keep ambiguous rows visible, and require review approval before any later planning step.

## KI-078 — Keep pnpm workspace lockfile updates complete

**Status:** Corrected in commit 089e0fb; frozen install, API build/tests, migration runner, restart and health check passed in GitHub Actions

**Area:** GitHub Actions API deployment / pnpm frozen install

**Cause:** A partial staged patch omitted lockfile YAML context/dependency entries. GitHub Actions stopped at `pnpm install --frozen-lockfile` with `ERR_PNPM_BROKEN_LOCKFILE` before build, migration, or restart.

**Rule:** Stage the complete `pnpm-lock.yaml` generated for the current workspace manifests; do not stage selected lockfile hunks. Run `pnpm install --lockfile-only --offline --frozen-lockfile` before pushing and keep every changed workspace package manifest in sync with its importer entry.

## KI-079 — Map nested airline settings routes to settings permissions

**Status:** Fixed locally in the Phase 3 dispatch-readiness APIs

**Area:** Airline Settings API authorization

**Cause:** The internal permission mapper recognized `/airlines/settings/...` but could treat `/airlines/:airlineId/settings/...` as an airline-client action because the airline ID preceded the settings segment.

**Rule:** When routing airline permission checks, inspect the settings segment both before and after an airline ID. Keep the resolved action (`view`, `add`, `edit`, or `delete`) mapped to `airlines.settings`; never rely on UI-only hiding.

## KI-080 — Keep Vercel installs on the pnpm workspace and web React types aligned

**Status:** Fixed locally; Admin and Portal builds pass. Deployment verification pending.

**Area:** Admin/Portal Vercel builds and shared pnpm workspace

**Cause:** Vercel's package-manager detection rejected the pnpm 12 lockfile and fell back to `npm install`, which cannot resolve `workspace:*`. The shared workspace also has React 18 web apps and React 19 mobile; without package peer metadata, some React component declarations resolved the mobile React types during web type-checks. The Airline Duty Sheet row editor additionally used `FormActions` without its required `onClose` prop.

**Rule:** Keep the Admin Vercel `installCommand` pinned to `npx --yes pnpm@12.4.2 install --frozen-lockfile`. Retain the React 18 type peer extensions for `react-leaflet` and React Router in `pnpm-workspace.yaml`, then regenerate and frozen-install the full workspace lockfile. Use the shared `FormActions` API with a form submit handler; do not pass unsupported children.

## KI-081 — Restore the airline vehicle assignment key before adding references

**Status:** Fixed and deployed in migration 068 (GitHub Actions run 49623196385)

**Area:** Airline Dispatch / PostgreSQL migrations

**Cause:** Some production `airline_vehicles` tables predate the `(airline_id, vehicle_id)` unique constraint. `CREATE TABLE IF NOT EXISTS` in migration 043 does not retrofit that constraint on an existing table, so migration 068's composite assignment foreign key had no unique target.

**Rule:** Before adding foreign keys to `(airline_id, vehicle_id)`, ensure the referenced unique index exists. Preserve the composite assignment foreign key so a capacity profile cannot reference an unassigned vehicle; if existing duplicate assignments prevent index creation, reconcile those rows before retrying deployment.

## KI-082 — Keep airline resource windows tenant-scoped and non-overlapping

**Status:** Fixed and deployed in migration 069 (GitHub Actions run 49628265802); airline-user UI confirmation pending

**Area:** Airline Dispatch / driver and vehicle readiness

**Cause:** Dispatch optimization needs current driver shifts/rest, assigned vehicle availability, and reviewed temporary fleet details in addition to vehicle capacity.

**Rule:** Keep dispatch drivers separate from driver-behavior identities. Scope every roster, window, and ad-hoc request by airline and organization; serialize writes on the scoped driver or assignment row before checking window overlap. Enforce configured minimum rest between driver shifts. Ad-hoc vehicles require bounded capacity, luggage, named driver/contact, operational window and request reason, and remain unusable until an authorized internal user records a one-time approval. A rejection must include a reason.

## KI-083 — Link airlines to client organizations and scope duty-sheet options correctly

**Status:** Fixed and deployed in commit `43fa223` (GitHub Actions run `49631683377`); verify existing airline assignment in Admin

**Area:** Airline Clients / Duty Sheets

**Cause:** Duty Sheets loaded options from `GET /airlines`, which requires `airlines.clients.view`, even when the role only had `airlines.duty-sheets.view`. It then hid every airline without an organization link, but the Airline form did not expose the existing `organizationId` field, so operators could not create that link in the UI.

**Rule:** Load the duty-sheet airline selector through a dedicated internal endpoint guarded by `airlines.duty-sheets.view`. Keep its result limited to airlines linked to an organization. Expose the client-organization association in Airline create/edit, and explain how to link an airline when no eligible option exists. Never make an unlinked or cross-organization airline eligible for duty-sheet imports.

## KI-084 — Keep airline base grouping separate from optimization

**Status:** Flights catalog, CSV import/export and Duty Sheet base filters are pushed to `main`; migration 070 production deployment is not verified

**Area:** Airline duty sheet / city-based dispatch

**Cause:** A flight number needs an airline-specific operating base mapping; From/To direction does not reliably describe the fleet's assigned base. An import review filter is also not a route optimizer or saved dispatch plan.

**Rule:** Match each duty-sheet sector by exact normalized flight number to that airline's active Flights catalog; use its assigned base and derived city for the sector and sequence-linked crew rows. Never infer a base from From/To. Keep unmatched and conflicting sequences in Needs review. Do not claim a grouped import is an optimized plan. Persist and optimize each base independently only after the route optimizer and plan-version workflow exist, and flag multi-base crew duties before partitioning.

CSV import rule: treat the sample template as the column contract, validate that city matches base, cap each request at 500 rows, and never overwrite an existing flight-number mapping implicitly. Report skipped row numbers and reasons.
