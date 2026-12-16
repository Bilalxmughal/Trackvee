# Current State

Last verified production API deploy: 2026-12-16 (GitHub Actions run `49631683377` succeeded for `43fa223`; API build and 97 tests passed, migrations were current, PM2 restarted `trackvee-api`, and the local health check returned the expected unauthenticated 401). The Duty Sheet airline-selection fix is in this deploy. Admin, Portal and website Vercel deployments for this commit succeeded.

Mobile audit follow-up on 2026-12-13: source changes stop public OSM bulk tile downloads, show attribution for cached OSM tiles, send road-snap coordinates only to an explicitly configured approved HTTPS endpoint (raw GPS point is used otherwise), require confirmed push-token removal before sign-out, and fail closed on permission-fetch errors. Android production version auto-increment is enabled, mobile lint errors are fixed, and Axios is upgraded. These changes are included in the current source push; no new EAS binary is being created. No licensed offline tile provider or current EAS FCM credential verification is available in source.

## Status

YoTrack is production-active. Core API, gateway, admin portal, and client portal are operational. Current work is feature expansion on a stable multi-tenant base.

Mobile live-map markers now show speed/status, use display-only nearby-road snapping and a body-centered anchor, and stop dead-reckoning after 45 seconds without fresh GPS. Alert schedules now evaluate in Asia/Karachi. Android remote alert delivery still depends on an FCM V1 service-account credential configured in EAS; no credential or new mobile build has been added in this task.

Security audit follow-up on 2026-12-11: local changes remove the committed private-key file from the Git index, harden high-risk request DTOs and tenant scopes, and remediate selected dependency chains. API/Gateway/Admin/Portal builds, Mobile typecheck, bcrypt runtime smoke check, and all 73 API regression tests pass locally. The old key still needs revocation anywhere it was authorized; the fresh full dependency audit did not return; several inline request bodies still need runtime DTO validation; GT06 registered-IMEI spoofing remains an open protocol limitation. Changes are not pushed or deployed. See KI-053–KI-057 in `KNOWN_ISSUES.md`.

Mobile App Tracking API and migration 062 are deployed on Hetzner. The current local source changes make installation metadata and foreground screen usage always-on for signed-in client users, hide all tracking labels/controls in the app, disclose it in the public privacy policy, and remove the user opt-out endpoint. API/Admin deployment and a new native mobile binary are still required; no build or deployment has been created. Sponsor impression/click event fields are reserved for a future sponsor campaign feature; no ads are served. See KI-062.

Mobile Share Links now wait for the `share-links.view` grant before appearing or loading data; unauthorized direct navigation shows a clear access state, and API load messages are surfaced. Source change is included in the current push; see KI-066.

Airline Dispatch Phases 1–3 are deployed; migrations 067–069 are applied. Phase 3 includes versioned base rules, assigned-vehicle capacity profiles, airline driver roster/rest settings, driver and vehicle availability windows with overlap checks, and approval-gated ad-hoc vehicles. The supplied 5-page duty sheet parses to 56 sectors, 151 crew-assignment rows, 56 standby rows and 2 DHD/DHT rows awaiting movement-type confirmation. Base and missing sequence values require operator confirmation. Import approval does not create or publish a dispatch plan. Airline-user runtime confirmation is still needed. Google optimization is Phase 4; the plan review/map UI is Phase 5.

Airline flight catalog and city-base review are on `main`: Flights stores one airline-scoped mapping per flight number and base; the city is derived from that base (LHE/Lahore, ISB/Islamabad, KHI/Karachi). Duty Sheet import matches by normalized flight number and filters rows by base. Unmatched flights remain for operator review. Production deployment of migration 070 is not verified. This prepares city groups; Google route optimization and persisted city plans are still not implemented. A server-side Route Optimization credential and location-data access gates remain prerequisites.

Airline Flights includes permission-gated CSV import/export, sample templates, and select-all/bulk-delete controls guarded by the delete grant. Import checks the base/city pair, skips duplicates or already-existing flight numbers, and displays row-level reasons. Admin CSV actions and import modals use shared components. Production UI deployment is not verified.

Duty Sheet airline selection now uses a dedicated `airlines.duty-sheets.view` endpoint. Airline create/edit exposes client organization linking, and the empty selector explains how to link an airline. The code is deployed; verify the existing airline-to-organization assignment in Admin. No production records were changed.

Portal and Mobile dashboards now support combined City and Vehicle Group filters across fleet metrics and dashboard lists. Filter data remains limited to the signed-in user's vehicle scope; Portal build and Mobile typecheck pass locally. Source changes are included in the current push; Vercel and physical-device verification remain pending.

Mobile Map now keeps separate notices for missing Location and Notifications OS permissions, retries permission prompts when possible, opens system Settings after denial, and rechecks when the app returns to foreground. OS permission is kept distinct from push-token registration. Source change is included in the current push; device verification remains pending.

Social links are configurable under Admin Website Settings > Get in Touch and are shared by the marketing footer and Mobile More. Both surfaces hide links unless Admin explicitly enables them. Mobile More uses the “STAY IN THE LOOP” section label, matching typography, rounded-square icons, and a flat icon row. Social taps use OS link handling to open an installed social app or external browser. TikTok stays visible before a profile URL is configured when enabled. Website/Mobile URLs are platform-domain checked and HTTPS-only. Local source change; physical-device/site runtime verification pending.

Website default partner logos now use text fallbacks instead of Clearbit requests. Next development output is isolated in `.next-dev` from production `.next` output to prevent local chunk/manifest 404s when builds and dev server overlap. Restart the local web dev server to apply the new output directory; changes are not pushed.

Share Link creation now derives the tenant from the selected vehicle for internal Admin accounts, while client create requests remain organization- and vehicle-scoped. This API fix is local and not deployed; see KI-067.

## Production architecture

- API: Hetzner Cloud VM, PM2 process `trackvee-api`, port 3000.
- Gateway: Hetzner Cloud VM, PM2 process `trackvee-gateway`, TCP port 5023.
- Database: PostgreSQL, TypeORM `synchronize: false`.
- Frontends: Vite admin and portal projects deployed from `main` through Vercel.
- Repository on Hetzner: `/root/yotrack` (`~/yotrack` as root).

## Completed product areas

- Authentication with strict admin/client portal role separation.
- Multi-tenant organizations, users, custom module permissions, and vehicle-level access.
- Live tracking, map history, trip replay, vehicle groups, engine commands, and tracking-expiry badge.
- Mobile includes client-only authentication, permission-aware Map/Vehicles/Alerts/Reports/More navigation, grouped/searchable Vehicles with permission-gated CRUD and menu actions, live map, vehicle detail, vehicle-scoped and fleet-wide alert rule management with custom vehicle scope enforced by API list responses, PKT History/Replay, all 13 report types with grouped vehicle selection, custom PKT dates, conditional filters, grouping, saved filters and CSV sharing, permission-gated Geofence/POI management, Driver Behavior with a compact 30-day fleet trend, leaderboard, detail/chart and settings, and organization Users with scoped CRUD, vehicle restrictions and custom permissions. More now includes per-device push/sound preferences and optional refresh on foreground return; fleet polling pauses in background. New mobile alert rules default to mobile push enabled; Add/Edit Alert is a safe-area-aware router screen with native back gestures and a keyboard-safe action. Mobile push registration, per-rule push delivery, tenant/vehicle-scoped notification event deep links, and server evaluation for Offline, POI, duration-based conditions, zones, and maintenance alerts are implemented in source. Client portal browser notifications are permission-gated and tenant-scoped; Admin browser alert notifications default off and use an explicit per-admin browser preference. Closed-browser Web Push remains unimplemented.
- Mobile page navigation now uses a shared right-to-left stack transition with reverse back motion and consistent 20px left-arrow controls. API tests (70), Admin/Portal builds, and Mobile typecheck passed locally on 2026-12-10. Production verification remains pending.
- Mobile now has a raised center Dashboard tab, grouped fleet History/Replay entry points from More, and a draggable History sheet over the map that remains visible when collapsed. The vehicle picker does not auto-focus its search field, and app-owned loading and pull-to-refresh indicators use the animated Trackvee location mark. These latest UI adjustments are local and await physical-device QA; no push or build was requested.
- Admin and client Portal UI icons now use Phosphor React, and Mobile UI uses direct Phosphor React Native icon imports behind `PhosphorIcon`; persisted POI marker IDs remain unchanged. Admin/Portal builds, Mobile typecheck, and iOS/Android JavaScript exports pass locally. Changes are not pushed or physically device-verified.
- Shared live status and confirmed stop-duration handling across API, admin, portal, and mobile; mobile map clustering, animated vehicle positions, and map-first vehicle detail. Mobile online street views use native map tiles to avoid blocked public OSM raster tiles; offline tile downloads still need a licensed provider.
- Vehicle map status now uses the tracker ignition-off heartbeat: Parked during a 2-minute grace period, then Offline, with shared status across API/admin/portal/mobile. Device Health continues to report packet connectivity separately. Migration 061 is pending deployment.
- History and Replay across API, admin, portal, and mobile retrieve dense date ranges in deterministic offset pages, filter unusable GPS fixes, and avoid counting long location jumps as parked time; START is green, END red, and parked `P` black.
- Device Health Center is implemented across API, admin, client portal, and mobile source. Hetzner API build/restart and portal build completed on 2026-09-29; production tenant/vehicle-scope behavior and physical-device mobile QA remain pending.
- Device inventory separates stock state from tracker connectivity, records time-bounded assignment/replacement history, and attributes reports by tracker time. Assignment, replacement, removal, and history are managed from Vehicle details; Devices is inventory-only with total/assigned/in-stock counts. Removing a tracker expires the vehicle; portal map markers/live counts exclude it while the left panel shows an `Expired` row. Admin Vehicles includes lifecycle counts, searchable client/device controls, tracking-expiry filters, and named actions. Apply migrations 031–033 before API deployment; legacy installation dates are approximate. Per-user permissions cover all 10 portal areas, with a separate configurable B2C role profile.
- GT06 CRC-ITU/X-25 verified against 109 captured production frames; valid GPS ACK follows confirmed API persistence with bounded retry. The production gateway restart and post-restart GPS persistence were verified on 2026-10-14.
- Vehicles, devices, telemetry, alerts, geofences, POIs, speed zones, driver behavior scoring, and vehicle service history with due-date and estimated-distance reminders.
- Reports in admin and portal: 13 report types, vehicle groups, period/conditional filters, CSV/Excel/Print, saved reports.
- Scheduled Report Delivery in API/admin/portal source: reusable report templates with saved filters/vehicles, custom PKT report windows or rolling periods, delivery time, up to 10 extra recipients, and Active/Pause/Edit/Delete management. Production migration/configuration and delivery were verified on 2026-10-09: one active schedule, one successful send, zero recorded errors. Pause/resume UI behavior has not been independently tested in production.
- Audit logs for internal operations.
- Client portal topbar permission gating through DB-backed role portal permissions.
- The repository contains SQL migrations through `063_b2c_individual_single_login.sql`; production migration 060 was applied by the successful 2026-12-03 API deploy. The automatic runner reconciles the two historical 055 schema tables and applies pending migrations during API deployment. Push campaigns use globally sequenced numeric IDs with recipient snapshots and accepted/failed/click/read reporting; mobile includes a notification inbox and unread badge. Physical-device push QA remains pending.

## Active constraints

- Every schema change requires a migration.
- Workspace typechecks and builds pass locally, but `pnpm -r lint` is not currently reproducible; see KI-048 before treating lint as a quality gate.
- Internal role permissions and multi-city staff access are covered by migration 055 and the idempotent migration 060 reconciliation; migration 060 and the updated API were deployed successfully on 2026-12-03.
- API changes on `main` deploy through GitHub Actions to Hetzner; the initial deployment succeeded. Gateway changes still use the separate gateway deployment procedure.
- API auto-deploy targets Hetzner `/root/yotrack` and PM2 `trackvee-api`. GitHub Actions secrets are configured: `DEPLOY_HOST`, `DEPLOY_USER`, Base64-encoded `DEPLOY_SSH_PRIVATE_KEY_B64`, and verified `DEPLOY_KNOWN_HOSTS`.
- Every new client-facing page/feature must be configured for both B2B and B2C role profiles, role-management controls, and UI/API guards as applicable; B2B grants do not imply B2C access.
- B2C Individual account flow is fixed in source: one `client_user` primary login uses the configurable `client_user_b2c` profile, extra client logins are blocked, and organization email changes sync to that login. Migration 063 converts existing B2C `client_owner` sessions. API/Admin/Portal builds and Mobile typecheck pass locally; production rollout remains pending.
- Admin Client Users now includes full-catalog per-action Inherit/Allow/Deny overrides for the single B2C Individual login; Portal, Mobile, and API use the same effective permissions. Migration 065 preserves existing per-user access. These changes are local and not deployed.
- Admin Server Health & Operations now includes a full-width chart, persisted host/API/gateway/PostgreSQL/tracker metrics, configurable threshold alerts, and backup-file freshness status. Migration 064 and source changes are local and not deployed; charts begin collecting after deployment. Automatic push deployment remains active. Manual dispatch/history need a repository-scoped `GITHUB_ACTIONS_DISPATCH_TOKEN` in `/root/yotrack/.env`.
- Synthetic live-tracking test fleet `LOADTEST sep30a` is retained in production after 10/50/100/300-device stages passed at 30-second intervals (1,840 ACKed packets, zero session failures). Do not clean it up until the user says load testing is complete; reuse the staged runbook in `docs/LOAD_TESTING.md` for further tests.
- Preserve react-leaflet v4 and custom marker pointer-event behavior.
- Use raw SQL for PostgreSQL `DISTINCT ON` queries.
- Pending discussion: review Hetzner VM shape and monthly cost with the user; do not resize or change the production instance before that discussion.
- Admin live-map performance optimizations are pushed to `main`; production browser verification with a 300-vehicle fleet remains pending.

## Next product priorities

1. Complete Trackvee mobile release readiness and physical-device QA; see `docs/FEATURE_MATRIX.md` for exact gaps.
2. Fuel monitoring and cost analytics.
3. Production delivery check for scheduled reports after Hetzner configuration.

## Blockers

- Mobile Android startup: fresh physical-device logs confirmed the installed binary crashed without its Android Maps key. Source now requires the EAS `GOOGLE_MAPS_ANDROID_API_KEY`; the Firebase config is stored in EAS as the `GOOGLE_SERVICES_JSON` production secret file. The `preview-production` profile creates an internal APK with these production build variables. EAS Android Credentials were rechecked on 2026-12-11 and still have no FCM V1 service-account key, blocking Android push delivery and physical sound QA. First-run permission/token sync and system-navigation safe-area updates are source changes only and have not been device-verified. A recursive push-token registration loop was confirmed from server access logs and fixed locally; the mobile typecheck passes, but a new build and device verification are still pending. Web browser notifications require the web app to remain open; closed-browser Web Push and custom browser sound remain unimplemented. See `apps/mobile/BUILD_CHECKLIST.md` and `KNOWN_ISSUES.md`.

Mobile foundation is in progress. Android export is verified; native-device interaction, remaining mobile parity, signed EAS builds, and store distribution setup remain. Production maintenance also requires migration 029 before the API restart.

Scheduled report delivery has one successful production send; pause/resume behavior still needs an authenticated UI check with a non-customer schedule. Device Health admin UI and API scoping verified in production and source; client portal session verification was not performed (no test client account available). Gateway CRC runtime verification complete: fresh build/restart 2026-10-14, zero post-restart CRC warnings, GPS persisted.

See `docs/FEATURE_MATRIX.md` for feature parity and `KNOWN_ISSUES.md` for operational/regression constraints.
