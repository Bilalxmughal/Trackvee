# Changelog

## 2026-12-16

### Airline Dispatch — Phase 3 resource readiness (deployed)
- Add a driver roster with configurable rest requirements and dated availability/unavailability windows; reject overlapping windows and shifts that violate configured rest gaps.
- Add dated availability/unavailability windows for vehicles assigned to the airline.
- Add ad-hoc vehicle requests with required supplier, registration, capacity, luggage, driver contact, time window and reason. Requests stay pending until approved/rejected, with actor, time and rejection reason recorded.
- Add migration 069 and resource management controls to Airline Settings.
- Deploy migration 069, pass API build/regression checks, restart `trackvee-api`, and verify the API health endpoint (expected unauthenticated HTTP 401) in GitHub Actions run `49628265802`.
- Fix Duty Sheet airline selection by using a dedicated permission-scoped options route and allowing airlines to be linked to their client organization from Airline Clients.
- Deploy the Duty Sheet selection fix; API build, 97 regression tests, API health check, and Admin/Portal/website Vercel deployments pass in commit `43fa223` / GitHub Actions run `49631683377`.
- Add the airline Flights catalog with flight/base CRUD and add LHE/ISB/KHI/Needs review filters to Duty Sheet review. Source is on `main`; production migration 070 status is not verified. Per-base route optimization and saved plans remain unimplemented.
- Add Flights CSV import/export and a downloadable sample template. Imports validate flight number/base/city, limit batches to 500, and report invalid/repeated/existing rows without changing existing mappings.
- Standardize Admin import/export buttons and CSV import modal across Crew, Flights, Vehicles, Devices and other export pages with shared components, while keeping each module's permissions, parsing, previews and result reporting intact.
- Remove the flight icon from Airline Flights rows, add delete-permission-gated select-all and confirmed bulk deletion, and render row content in normal font weight.

### Fixed
- [Admin/Vercel] Pin deployment installs to pnpm 12.4.2 with the frozen workspace lockfile; npm fallback cannot resolve `workspace:*` packages.
- [Admin] Wire the Airline Duty Sheet row editor through the shared form submit/cancel actions so it satisfies the required close handler.
- [Workspace] Keep React 18 web component types separate from React 19 mobile types for Leaflet and Router declarations.
- [API/Database] Add the missing unique airline/vehicle assignment index before the dispatch profile foreign key; the first deployment attempt exposed a legacy-schema gap.

## 2026-12-15

### Airline Dispatch — Phase 2 (pushed and deployed)
- Add private, tenant-scoped, SHA-256-idempotent duty-sheet PDF imports with a restart-recoverable DB-backed parser queue, page/row provenance, UTC/local time fields, overnight rollover, exact airline Crew ID matching, correction/validation, standby and DHD/DHT review, and explicit import approval. The sample 5-page sheet parses into 56 flight sectors, 151 crew rows, 56 standby rows and 2 movement rows requiring DHD/DHT classification. Approval does not create or publish a dispatch plan. Migration 067 is pending deployment.
- Add the Airline Duty Sheets Admin page and dedicated internal permission grants.
- Fix duty sheet upload action sizing so the label stays on one line beside the airline selector.
- Correct the workspace lockfile after the initial deployment attempt failed frozen-lockfile parsing; the retry completed at `089e0fb`, applied migration 067, passed API build/tests and restarted `trackvee-api` successfully.

### Airline Dispatch — Phase 3 (deployed)
- Add migration 068 and internal settings APIs for immutable effective-dated base rules (timezone, ETD reporting offset, ETA pickup offset, waiting, travel buffer and FO/CP sharing) plus per-assigned-vehicle passenger/luggage capacity profiles.
- Complete the Dispatch Readiness panel with driver shifts/rest, vehicle windows, overlap checks and approval-gated ad-hoc vehicles through migration 069. GitHub Actions run `49628265802` applied migration 069 and restarted the API successfully.

### Airline Dispatch — Phase 1
- Add airline-issued Crew IDs to existing Crew management with per-airline uniqueness, manual entry, validated import preview, CSV export/template, and display in trip history and mobile crew scan results. Existing records are not backfilled from names; apply migration 066 before deployment.
- [Admin] Add permission-gated crew row selection, page-level select all, and confirmed bulk deletion to All Crew Members.

- [Airline Security] Restrict airline management and crew-trip read APIs to internal staff until client B2B/B2C permissions are implemented; retain public vehicle login and explicitly allowed scanner-session routes. Add regression coverage for client denial and scanner access.

## 2026-12-13

- Mobile audit fixes: disabled public OSM city prefetch, added OSM attribution for cached tiles, restricted road snapping to an explicitly approved HTTPS endpoint, made logout wait for push-token removal, failed closed on permission-load errors, enabled Android production version auto-increment, fixed mobile lint errors, and upgraded Axios.

> Concise history of meaningful implemented changes. Do not write long explanations here.

## 2026-12-13

### Fixed
- [Mobile] Keep live-map and vehicle-detail car markers centered on the vehicle position, show speed/status in the marker label, road-snap display coordinates only, and stop dead-reckoning after 45 seconds without a fresh GPS fix.
- [API] Evaluate scheduled alert days, dates, and time windows using Pakistan local time instead of the server timezone.

## 2026-12-12

### Added
- [Admin/API/Marketing/Mobile] Manage LinkedIn, Facebook, Instagram, and TikTok links under Website Settings > Get in Touch and show enabled links in the website footer and Mobile More.

### Fixed
- [Mobile] Rename the More screen app label and installed app display name to Trackvee Live.
- [Website/Mobile] Hide social icons unless the Admin setting is explicitly enabled; style Mobile More's “Stay in the loop” heading like the other section labels and match its icons to the rounded-square preference icons.
- [Mobile] Open social profile links through the OS so an installed social app can handle them instead of opening an in-app browser.
- [Marketing/Mobile] Show the four social icons without a social card or text labels; keep TikTok visible until a profile URL is configured.
- [Website] Replace Clearbit default logos with local text fallbacks and separate Next.js development output from production builds to prevent stale local asset 404s.

## 2026-12-11

### Fixed
- [Mobile] Keep Map permission notices visible until Location and Notifications OS permissions are granted; recheck after returning from Settings.
- [API] Fix Share Link creation for internal Admin users by deriving the new link's organization from its selected vehicle; preserve authenticated client and vehicle scoping for Portal/Mobile users.
- [Mobile] Gate Share Links with its own `share-links.view` grant and show the API's safe load error instead of an opaque generic alert.
- [Mobile] Replace native pull-to-refresh spinners across mobile lists with the Trackvee animated location mark while preserving native pull gestures.
- [Mobile] Replace app-owned loading spinners with the animated Trackvee location-mark indicator; keep the existing logo on full-screen tab startup and preserve native pull-to-refresh behavior.
- [Mobile] Raise the live-map status pills so they clear the raised Dashboard tab button.
- [Mobile] Flatten the three History summary metrics into one compact row without separate card surfaces.
- [Mobile] Raise the live-map vehicle status card, keep History's collapsed sheet visible without a dismiss arrow, and stop opening the keyboard automatically with the vehicle selector.
- [Admin] Standardize summary metric cards across Vehicles, Devices, Device Health, Command Center, and Mobile Push Notifications.
- [Admin/API] Fix the Hetzner performance chart to use the full card width and add persisted 24-hour/7-day host, API, gateway, PostgreSQL, and active-tracker trends; configurable threshold alerts and backup-file freshness checks use migration 064.
- [Admin/API] Add an internal Server Health & Operations page with Hetzner host/PM2 status, recent API workflow runs and an audited, allowlisted button to deploy API and run pending migrations; automatic push deployments remain enabled.
- [API/Admin] Create B2C Individual organizations with one `client_user` primary login so the configurable B2C role grants apply; retain fixed `client_owner` for B2B and migrate existing B2C logins with session revocation.
- [Portal/Mobile] Gate Device Health menus, summaries, and data loading with the dedicated `device-health.view` role permission so B2C users cannot see it when that grant is disabled.
- [Admin/Portal] Preserve catalog-supported client role actions when loading Role Access profiles, including B2C Reports:export, and refresh portal permissions when the authenticated organization type changes.
- [Website/Mobile] Align the Privacy Policy with the mobile app and Hetzner services, gate optional website analytics on consent, add a public account-deletion request page, and open Privacy/Terms/Deletion pages from Mobile More in the in-app browser.
- [Admin/Portal/API] Repair Super Admin Client Users support login by opening an isolated Client Portal session, validating active client targets, and adding a flat support-session banner with Exit view. The support token stays in the Portal tab and does not overwrite the Admin login.
- [Admin/API/Mobile] Keep launch-image URLs origin-safe, serve local Admin previews through the API proxy, resolve legacy localhost upload URLs to the API on mobile, and restrict image uploads to internal staff permissions.
- [Mobile] Replace the blue Expo placeholder shown during startup with the Trackvee logo in both the app loading view and native splash.
- [Mobile] Show the user-facing app version in More instead of the Expo SDK version; it reads `expo.version` from the app config.
- [Mobile] Remove recursive push-token listener resync that flooded API registration requests and left app screens loading; mobile TypeScript check passes. Source fix is not built or deployed yet.
- [Security/API] Add runtime DTO validation for organization, city, vehicle, device, telemetry, airline/crew, alert, geofence, POI, speed-zone, push-campaign, share-link, and vehicle-group requests; prevent organization-wide routes from client access and scope airline crew, airport, and speed-zone mutations to tenant ownership.
- [Security/Dependencies] Upgrade API bcrypt to v6 and pin patched Expo transitive `shell-quote` and `node-forge`; bcrypt no longer pulls the vulnerable `node-pre-gyp`/`tar` chain. Full advisory scan could not be completed because `pnpm audit` did not return.
- [Verification] API, gateway, Admin, Portal builds and Mobile typecheck pass locally; API regression suite passes (73 tests), including speed-zone tenant-scope regressions.
- [Security/API/Gateway] Remove the fixed Super Admin seed password, fail closed for share-link signing and gateway command auth, validate refresh-token request bodies, make API docs opt-in, and reject unregistered tracker IMEIs before accepting login or telemetry.
- [Security/Repository] Stop tracking the committed SSH private-key file locally and ignore `*.key`; the exposed key still needs revocation from authorized servers and replacement because it remains in Git history.
- [Mobile] Request location and notification permissions once on first launch, register a granted push token after sign-in, and only report push as enabled after API registration succeeds.
- [Mobile/Android] Reserve navigation-bar safe area across routed screens so bottom actions and the custom tab bar stay above system controls.
- [Verification] EAS `preview-production` has no FCM V1 service-account key assigned; Android handset push and sound still require credential setup and physical-device QA. No Android build was created.

### Added
- [Mobile] Add a raised center Dashboard tab, fleet-wide More links for History and Replay using the shared grouped vehicle selector, and a map-overlay History sheet that expands to the map edge.

### Updated
- [Mobile] Place fleet History and Replay in two side-by-side cards at the top of Fleet Tools. Make foreground app usage tracking always on for signed-in client users, hide its labels/controls in the app, remove the API opt-out, and disclose collection in the public Privacy Policy. Follow system appearance using Expo's automatic interface style; a new native app build is required for this setting.
- [Admin/Portal/Mobile] Replace Tabler UI glyphs with Phosphor Regular icons while preserving existing icon placements and stored POI marker IDs.
- [Admin/API/Portal/Mobile] Add per-action inherit/allow/deny overrides for the single B2C Individual login across the complete client portal permission catalog; retain B2C role defaults and enforce the individual override in API and app permission resolution. Migration 065 preserves existing B2C access.
- [Admin/API/Mobile] Add mobile installation inventory and foreground screen-time analytics, internal App Tracking dashboard, per-install push registration linking, and sponsor-ready event types. Migration 062 and a new native app binary are required; deployment/build status is tracked in `CURRENT_STATE.md`.

## 2026-12-10

### Fixed
- [Mobile] Use one smooth right-to-left page transition across stack routes, with matching back motion and interactive swipe-back support.
- [Mobile] Standardize every page-back icon to the same left-facing arrow and 20px size across screens.
- [API/Admin/Portal/Mobile] Show ignition-off vehicles as Parked for two minutes, then Offline, using a persisted transition timestamp that is not reset by repeated heartbeats; keep Device Health packet status independent.
- [Admin] Default client alert browser notifications to off; add a confirmed Settings toggle with a per-admin preference that survives refresh and logout/login in the same browser.
- [API/Mobile] Restore Offline, POI, Geofence, and Speed Zone alert evaluation; enforce Idle, No GPS, and Over Parking durations; honor Low Score schedules; scope every rule lookup to its organization.
- [Admin/Portal] Deliver permission-gated browser notifications from scoped alert history while the web app is open, and bind Speed Zone rules to configured speed zones.
- [Mobile] Bind Speed Zone rules to configured speed zones and preserve per-vehicle alert editing.
- [Verification] API suite: 70 tests pass; Admin and Portal production builds and Mobile typecheck pass. Production behavior has not been rechecked.
- [Deployment] Guard the Oracle deploy workflow's legacy `.next` cleanup so it runs only when those generated files remain tracked.
- [Mobile/Build] Add a `preview-production` internal APK profile for EAS production variables with the preview update channel.
- [Mobile/Maps] Use the native map basemap for online street views instead of public OSM raster tiles that were showing `Access blocked` in the APK; preserve locally cached tiles for explicit offline mode.

## 2026-12-03

### Fixed
- [API] Rate-limit failed password and airline driver PIN logins with normalized identifiers and a bounded retry window.
- [API/Operations] Repair migration-ledger baseline handling for the two historical 055 migrations and add idempotent migration 060 to reconcile missing permission tables. Run the API regression suite before applying migrations in CI.
- [Repository] Stop tracking generated Next.js build output, ignore `.next`, and remove the app-local npm lockfile so pnpm remains authoritative.
- [Admin/Portal] Split route pages into lazy-loaded chunks and retain the existing loading treatment while a page loads.
- [Mobile] Remove placeholder iOS App Store identifiers from EAS submit config and document the credentials needed when iOS submission is configured.

### Deployment
- [API/Operations] Deploy audit fixes to Oracle in GitHub Actions run `47073430169` (commit `ca277ab`): migration 060 applied, 58 API tests passed, PM2 API restart succeeded, and the local health check returned 401 as expected.

## 2026-12-02

### Fixed
- [Admin/Portal/Mobile/API] Align Client Users permission checks across surfaces: route internal API permissions by target user role, fix org-permission read grants, prevent partial user/access saves, hide unauthorized permission editors, and apply B2C role defaults in Mobile.
- [Admin/Mobile] Remove the `#` prefix from campaign IDs, explain partial push status, split campaign recipient details into User name/Email/Client/City columns, add filtered history CSV and full summary/breakdown/recipient report export, and simplify the mobile notification inbox into flat More-style rows.
- [Mobile] Remove the NFC scan badge from Driver Login, style vehicle and PIN controls as framed fields with four PIN cells, and reduce login screen movement when the keyboard opens.
- [Mobile] Refresh Get Started with clearer fleet-focused copy and a more polished, faded 3D-style illustrated DHA route map, while keeping the moving demo vehicle and scroll-free responsive layout.
- [Mobile] Replace the Get Started map with an animated 3D fleet-tracking illustration and a clearly labeled tracking preview badge.
- [Mobile] Keep the Get Started demo vehicle rotation as a plain degree string to prevent an invalid animated transform from stopping app startup.
- [Mobile] Align Expo SDK 57 native package versions and verify that `expo-asset` is included in Android autolinking, addressing the `ExpoAsset` runtime compatibility error. A fresh native build is still required for the updated modules.
- [Mobile] Redesign Sign in with a focused credential card, clearer email/password fields, accessible focus feedback, and a richer Airline Driver Login outline action while preserving authentication flows.
- [Mobile] Standardize the shared `back` and `arrow-left` Tabler glyphs so navigation back buttons render consistently across screens.
- [Mobile] Make Get Started open Sign in on its first tap without stacking duplicate routes, and replace the rounded Sign in back control with a plain arrow that returns to onboarding.

## 2026-12-01

### Deployment
- [API/Operations] Replace the retired Oracle deploy target with a guarded GitHub Actions API deployment and add a PostgreSQL migration ledger runner with checksums and production-baseline checks. Configure the documented SSH secrets before activation.
- [API/Operations] Decode the deploy key from a Base64 GitHub secret before SSH setup after Actions could not parse the raw key secret.


### Added
- [API/Admin] Assign every push campaign a globally sequenced numeric ID, show it first in campaign history, and use it in campaign detail URLs. Migration 058 backfills existing campaigns.
- [Admin/API/Mobile] Add scheduled and immediate mobile push campaigns with user, city, client, B2B/B2C and all-client targeting; per-user/device delivery results, click/read analytics, campaign breakdowns, and CSV export.
- [Admin/API] Replace the campaign audience mode buttons with searchable City, Client, and User dropdowns; cascade city/client/type filters and allow combined audience targeting. Remove the explanatory subtitle from the page header.
- [Mobile/API] Add a notification inbox and unread badge on the home map header, Mark all as read, permission-scoped tracker alerts in the inbox, and authenticated click tracking. Migration 057 is required before API deployment.

### Fixed
- [Admin] Compact the Campaign history rows, truncate long subject/message previews to one line, and add filter-aware pagination with the shared table controls.
- [Admin] Let the Campaign date picker extend beyond the history card and replace the detail-page text back button with an arrow before the Campaign details title.
- [Admin] Remove the campaign-overview filler copy; render the audience menus through a viewport-positioned portal so the compose modal cannot clip them. Campaign history now has a global date range and search/status/client-type/engagement/delivery filters; Date and Time lead the columns, and View opens a dedicated campaign-details route.
- [Admin/Portal/Mobile] Standardize human-readable dates as `DD-MMM-YYYY` (and append time for timestamps) across date displays and export views; keep ISO values for date inputs and API payloads.
- [Admin] Redesign Mobile Push Notifications as an engagement dashboard with a campaign-history table showing subject, message, status, recipients, clicks, and date. Add a detailed campaign report and an animated Compose window that closes from its explicit close control or Escape, never from an outside click.
- [Admin] Audience filters now close the previously open dropdown when another opens or a click lands outside; select-all toggles to `Deselect all` when every visible option is selected.
- [API] Claim due push campaigns inside a row-locking transaction and validate returned IDs before dispatch, preventing a missing campaign ID from aborting scheduler processing.
- [API] Accept composed audience filters in preview and avoid null search parameters in the city-options query.

---

## 2026-11-21

### Added
- [Admin/API] Per-crew trip review includes scan pins, route playback and stops, PKT timestamps, onboard duration, GPS distance coverage, vehicle details, and an optional routing-backed ETA.

### Fixed
- [Mobile/API/Admin] Use the direct HTTPS API for mobile sign-in, validate driver sessions against the server, and restrict manual driver session revocation to authorized Admin staff.
- [Mobile] Keep only Get Started on the onboarding screen.
- [Mobile/API/Admin] Capture crew stop locations from fresh scanner GPS with a recent tracker fallback, and show the source in trip details.
- [API] Bound airline scanner access to authenticated vehicle sessions, current assignments, and airline and vehicle scope.
- [API] Disabled TypeORM schema synchronization and corrected the vehicle bulk-import column selection.
- [Admin/Portal/Web] Switched API origin requests to the verified HTTPS hostname.

## 2026-11-29

### Map layout
- [Admin] Group Zones, POIs, Speed Zones, Traffic and map style controls in a wrapping toolbar to prevent overlap and clipping when the map narrows.

### Updated
- [Admin/API] Allow only Super Admin to edit Admin role permissions; enforce saved Admin grants in UI/API and prevent Admin from changing its own grants. Super Admin retains locked full access.

### Runtime fix
- [API] Add the CommonJS export for shared types to resolve `ERR_PACKAGE_PATH_NOT_EXPORTED` during permission module startup; verify compiled module loading in addition to compilation.

### Added
- [Admin/Portal/API] Complete Client Portal Roles with all portal pages, nested Vehicle Groups, Device Health, Live Sharing and Command Center; align defaults, UI visibility and API enforcement. Migration 056 seeds the missing role keys without overwriting saved grants.
- [Admin/API] Add persistent internal role permissions for all sidebar pages, nested airline/settings/report pages, global map features, CRUD actions, imports/exports, device assignments, commands, and force sign-out. Admin and Super Admin retain locked full access; migration 055 is required before API deployment.

### Fixed
- [Admin] Keep Role Access permission headers visible while vertically scrolling internal and client role matrices, simplify the role heading, and highlight permission rows on hover.
- [API/Admin] Protect Super Admin accounts from user CRUD and force sign-out, restrict internal user mutations to Admin/Super Admin, and give Admin the same role-management scope as Super Admin except for the locked Super Admin role.
- [Admin/API] Enforce saved internal role grants in navigation, page routes, selected CRUD controls, and API requests while keeping Admin and Super Admin full-access and immutable in role configuration.

## 2026-10-07

### Changed
- [Admin/Portal/Mobile] History and Replay now show an estimated stop through the first moving GPS fix across a 10–15 minute telemetry gap, while keeping the GPS gap visible and labeling the estimate; longer gaps remain unconfirmed.

## 2026-10-03

### Fixed
- [Admin/Portal/Mobile] History and Replay now mark telemetry silences over 10 minutes as GPS data gaps, draw dashed route connectors, and exclude those gaps from confirmed stop duration.

## 2026-09-30

### Changed
- [Admin] Added consistent 24px horizontal gutters to top-level Clients, Client Users, Vehicles, Devices, Users, Customers, Organizations, and Telemetry data tables. Tables already contained in padded cards/sections keep their existing spacing.
- [Admin] Standardized Client, Client Users, Vehicles, Telemetry, Devices, Device Health, and Audit Logs tables with themed range text, selectable row counts, numbered pages, and Prev/Next controls. Existing filter, export, and server-side audit pagination behavior is preserved.
- [Admin] Reduced large-fleet live-map work by preserving unchanged telemetry/trail state, limiting animation to active markers at 30 FPS, separating stale-status updates from road snapping, and keeping follow windows in non-overlapping grid slots while dragging.

### Added
- [Gateway/Operations] Added a bounded GT06 simulator plus isolated LOADTEST fleet seed/cleanup scripts and a staged Oracle capacity-test runbook (10→50→100→300 devices; localhost only).
- [API/Admin/Portal] Moved device assignment, replacement, removal, and assignment history into Vehicle details; made Devices an inventory-only page with Total/Assigned/In Stock cards. Removing a tracker expires its vehicle and excludes it from live tracking while preserving client history and reports; cross-vehicle reuse requires removal first. Migration 032 distinguishes device-removal expiry from manual expiry.
- [API/Admin/Portal] Added time-bounded device assignment/transfer/replacement history, stock and connection states, lifecycle expiry/archive, searchable client/user inventory filters, added-date range, vehicle detail timelines, and report attribution by packet-time assignment. Migration 031 is required before API deployment.
- [API/Admin/Portal] Added reusable scheduled report templates with saved report filters, editable delivery windows/times/recipients, optional additional recipients, an owner copy, Active/Pause/Edit/Delete, and migration 030. Oracle requires the migration and Resend sender/API key before email delivery is active.

### Changed
- [Admin/Portal] Removed the misleading Vehicle Owner column and standardized device/vehicle feature dates to `DD-Mon-YYYY`, such as `01-Jan-2026`.
- [Portal] Kept expired vehicles visible as labeled rows in the map's vehicle panel while excluding them from markers and live counts; added flat All/Active/Expired filters to the Vehicles page.
- [Documentation] Made B2B and B2C role-permission coverage mandatory for every new client-facing page or feature unless explicitly excluded.
- [API/Admin/Portal] Fixed intentional device removal being rejected as “Device Already Assigned”; only direct non-null vehicle-to-vehicle reassignment is blocked. Added searchable vehicle device/client filters, lifecycle and expiry counts/columns, and removed the Devices user filter.
- [Admin/API/Portal] Added configurable B2C Client User role permissions and per-client-user page/action permissions across ten portal areas, with a permission shortcut and granted-page count. Migration 033 adds Dashboard and Live Map overrides.

## 2026-09-29

### Added
- [Mobile] Added More > Device Health with scoped connection/GPS/GSM/power diagnostics, search, health filters, pull-to-refresh and focused-screen 30-second refresh; it uses the existing API and needs no migration or native module.
- [API/Admin/Portal] Added a Device Health Center with server-received packet age, GPS fix/receive age, tracker timestamp lag, GSM, external power and GT06 voltage-level diagnostics. Client access uses `vehicles.view` and existing organization/per-user vehicle scope; no schema migration is required.
- [Portal/Mobile] Removed raw tracker IMEI values from client-facing lists, health panels, map fallbacks/search, alerts, notification fallbacks, command prompts, and report output/export.
- [Gateway/Protocol] Corrected GT06 CRC from CRC-16/IBM to CRC-ITU/X-25 after validating 109 captured production frames; added captured-frame regression tests. Checksum warnings remain diagnostic-only.
- [API/Admin/Portal/Mobile] Added grouped vehicle selection and flat service logging with standard/custom service types, `DD-MM-YYYY` dates, and a service-type Maintenance alert rule. Date and estimated-distance reminders are evaluated on the next valid telemetry packet; push uses each rule's notification settings. Migration 029 is required before API deployment.

## 2026-09-28

### Added
- [Mobile/API] Added More > Notifications & refresh preferences for per-device push and sound, plus configurable fleet refresh on app resume; foreground polling pauses in background. Migration 028 stores push sound preference on the owner-scoped device token.
- [Mobile] Matched Reports to the admin/portal report contract: all 13 types, group-aware multi-select, PKT custom date/time, conditional filters, grouping, searchable previews, saved filters and shareable CSV export.
- [Mobile/API] Added permission-gated organization user management in More, including profile CRUD, group-aware vehicle access, custom module permissions and bounded templates. API user/permission routes now enforce tenant scope, role hierarchy, grant limits and self-protection; migration 027 adds nullable Behavior/Reports/Users overrides.
- [Admin/Portal/API/Mobile] Added a shared WAV notification-sound library: authorized internal users upload and activate sounds, alert rules select/play shared tones, and the API sends each installed tone to capable mobile devices with a built-in fallback. Migration 026 and one EAS native-module release are required; future uploads do not need app rebuilds.
- [Mobile] Added in-app Play/Stop previews for all five selectable alert notification tones; audio playback requests no microphone permission.
- [API/Admin/Portal/Mobile] Added per-alert mobile push sound controls with sound on/off and five bundled tone choices; Android uses versioned sound channels and legacy devices retain the existing Trackvee channel. Migration 025 and a new EAS binary are required.
- [Mobile/API] Added permission-scoped fleet alert-rule CRUD in the mobile Alerts tab, with searchable group selection, three-step setup, schedules and per-rule mobile push. Alert list responses now redact inaccessible vehicle targets and expose mutation capability only for complete permitted scope; added regression tests.
- [Mobile/API] Added opt-in Expo push registration, per-rule mobile-push delivery scoped by tenant, alert-view permission and vehicle access, and authenticated notification deep links to alert event details. Added migration 024 and push/event-access regression tests. Signed EAS credentials/build and device QA remain release prerequisites.
- [Mobile] Added the bundled Trackvee notification chime for Android channels and iOS push alerts; changing notification sound requires a new native build.
- [Mobile] Added permission-gated Geofence circle/polygon and POI management with map drawing, shared POI icon search, group filtering and CRUD. API Geofence/POI operations now enforce tenant scope and per-user permissions; added migration 023 for persisted Geofence enter/exit options and regression tests.
- [Mobile] Added dedicated selected-vehicle History and Replay routes with PKT custom date/time filters, route map controls, direction/stop markers, point details, virtualized history list, timeline scrubbing, replay seek and speed controls.
- [Mobile] Added a dedicated vehicle-scoped Alert page; vehicle alerts remain isolated through the selected-IMEI API routes.
- [Mobile] Vehicle View history arrows with tap details and PKT time, on-map replay controls with play/pause/scrub and range presets, related telemetry cards, and vehicle-specific alert rule management.
- [API] Migration 022 and vehicle-specific alert routes; shared/global alert rules split or exclude the selected IMEI during edit/delete.
- [API] Regression tests for shared-rule isolation, cross-tenant alert access, command authorization, empty vehicle access lists, and org-permission self/cross-tenant edits.
- [Mobile] Added permission-gated Driver Behavior leaderboard, vehicle event/score detail with 30-day chart, and editable organization settings.
- [Mobile] Added a compact 30-day daily-average fleet score line chart above Driver Behavior scores; API trend results honor tenant and custom vehicle access.
- [API] Enforced Driver Behavior role permissions and tenant/custom vehicle scope, whitelisted settings fields, kept score deletion internal-admin-only, and added authorization regression tests.

### Changed
- [Mobile] Improved Log Service with searchable grouped vehicle selection, modal service-type and calendar pickers, separate service/due/reminder sections, required-field markers, 500–10,000 km service intervals converted to absolute due odometer, blank reminder defaults, and removed Provider from the form.
- [Mobile] Fixed alert-tone preview cleanup calling `pause()` after Expo Audio had released its native player.
- [Admin] Kept the Settings side menu stable while switching between Cities and Notifications in place.
- [Admin] Moved Notification Sounds under Settings, directly below Cities, while preserving its existing role-based access and legacy URL.
- [Mobile] Prevented authenticated back navigation from returning to onboarding, made alert push status persist visually across Alerts visits, kept push enabled for legacy rules with no saved preference, and flattened the notifications row.
- [Mobile] Moved alert trigger values above the alert-type list with clear context and matching initialized defaults; removed the border around the Mobile Push setting.
- [Mobile] Moved the fleet Add/Edit Alert wizard into the Expo Router stack with status-bar safe-area spacing, a raised bottom action and native swipe/hardware back navigation.
- [Mobile] Improved alert-form keyboard layout on iOS and Android, keeping form controls reachable while typing; mobile push now defaults on for newly created fleet and vehicle alert rules while edits preserve their existing setting.
- [Gateway] Valid GT06 GPS frames are acknowledged only after API persistence succeeds, with bounded retries/timeouts and serialized socket processing; reconnect cleanup no longer drops a newer socket. Admin and mobile live polling now reject stale overlapping results.
- [Mobile] Matched vehicle-group creation/edit selection to the client portal with searchable, collapsible Unassigned and existing-group sections, group-level checkboxes, per-vehicle selection, Select All and Deselect All. Moving a selected vehicle mirrors the portal's single-group membership behavior.
- [Mobile] Added permission-gated vehicle-group create, edit, membership selection and delete actions to Vehicles. Group edits retain memberships for vehicles outside the user's visible vehicle scope.
- [Mobile] Replay speed selection is now a flat borderless control. Vehicle list now groups vehicles from `/vehicle-groups`, filters by status and search, shows plate/name plus live telemetry, and provides Follow, Trip Replay, Last Hour/Today/Yesterday History, permission-gated Edit Alert and Engine Cut/Restore actions. The existing permission-gated Vehicles tab remains immediately after Map; History shortcuts apply Pakistan-time presets.
- [Documentation] Updated mobile status and parity matrix to distinguish implemented screens from missing mobile features and device/release verification.
- [Mobile] Centered the four live-map status metrics against their separators; zoom now derives the visible region from native map bounds for iOS and Android. Replay/History date and Load controls use one flat row, and History event details show one address, From/To times, and driving-consistent ignition.
- [Mobile] Added top spacing to the live-map fleet status cards, red active Follow state, screen-fitted Replay/History filters, centered speed-menu chevron, taller Replay controls and History rows, and camera-based live-map zoom.
- [Mobile] Prevented initial live-map zoom from using the stale Karachi default while the fleet fit is animating; restyled the four fleet status summaries as one docked band with short dividers.
- [Mobile] Increased Vehicle View sheet/action area and tightened its bottom inset. Removed Replay/History vehicle search, put Today/Yesterday/Last Week and From/To controls on one row, and added 12-hour AM/PM date-time selection.
- [Mobile] Replay car now shows speed; widened the speed menu. History event selection highlights driving paths green, uses red Parked markers, and shows From/To addresses/times and stop duration in content-sized details.
- [Mobile] Vehicle detail telemetry dividers, Google Maps coordinate action, non-banner Follow behavior, formatted odometer, taller action row, and Engine Cut icon action; corrected stop-duration lower-bound query when no moving sample exists.
- [Mobile] History and Replay now share vehicle search, PKT custom date/time pickers and Today/Last 24H/Yesterday/Week/Month presets. History groups route samples into Start/Driving/Idle/Parked/End events with times and stop durations; Replay uses larger media controls, track navigation, a speed dropdown, and an edge-safe seek bar.
- [Mobile] Removed the direction arrow's white background and removed Replay's 10s/30s controls.
- [Mobile] Reworked Vehicle View into a compact non-scrolling telemetry sheet with a coordinate-to-map action and separate Follow, Replay, History, Alert and Engine Cut actions; preserved its existing top bar.
- [Mobile] Main map zoom uses map region deltas; supported map styles and compact status cards, plus searchable/filterable/sortable vehicle list with the shared Engine Cut confirmation dialog.
- [API] Engine commands require role permission and access to the target vehicle; device/vehicle listings respect explicit empty vehicle access lists. Org-permission reads/writes now validate the target user, tenant and editable fields.

---

## 2026-09-27

### Added
- [Mobile] Recorded the approved Trackvee Mobile Design 2, Expo SDK 57 baseline, primary navigation flow, mobile-specific requirements, and shared portal parity rules.
- [Mobile] Added the Expo SDK 57 app foundation: client-only secure login, refresh-token handling, permission-aware navigation, live OpenStreetMap fleet map, vehicle list/detail, alert rules, and grouped vehicle selection with server-generated report previews.

### Changed
- [Mobile] Enlarged the live-map car icon, restored the Vehicles tab for roles with missing permission keys, and fixed iOS marker selection and map-to-vehicle navigation without weakening explicit access denials.
- [Mobile] Fixed vehicle-marker navigation by waiting for permissions and removing its native callout; moved search beside alerts, added Street/Satellite map types and right-side controls, and kept Vehicles after Map in navigation.
- [Mobile] Matched the map zoom-in control to the boxed zoom-out control while keeping the plus red; corrected vehicle marker heading, reduced its size, and made its live status color/dot update with telemetry. Selected speed now shows tenths of km/h and fleet polling runs every five seconds.
- [Mobile] Session restoration now caches the validated client profile and keeps it through temporary API/network failures. Refresh-token failures clear the session only when the server definitively rejects the token; client/admin role separation remains enforced.
- [Mobile] Corrected iPhone safe-area spacing on map and tabs, moved the login back control below the status bar, prevented bottom navigation clipping, and aligned map/report controls with Design 2.
- [Mobile] Anchored the login back control to the top safe area, kept welcome actions toward the bottom, and clarified network/server login errors while preserving generic credential errors.
- [API/Admin/Portal/Mobile] Unified live vehicle status from recent valid GPS samples with movement hysteresis and corrected stop duration to require a fresh confirmed stationary run.
- [Mobile] Matched map markers to the admin car asset, added heading rotation, short position interpolation, zoomed-out clustering, and a map-first vehicle detail sheet without changing main-map top controls.
- [API] Scoped telemetry stats, latest-position, and history endpoints to each client user's authorized devices.
- [Documentation] Replaced duplicated agent instructions with canonical `AGENTS.md` plus a minimal `CLAUDE.md` pointer, added task-based context routing, feature/deployment references, and split shared patterns into domain files to reduce context usage.
- [Documentation] Corrected stale current state: Reports and Audit Logs are complete, migrations are present through 021, and current product priorities are maintenance, device health, scheduled reports, and fuel monitoring.

## 2026-09-26 (Session 3)

### Added
- [API] Migration 018 deployed: `speed_zones` table (id, org_id, name, type, coordinates JSONB, speed_limit, color, created_at) on production DB.
- [Portal — PortalPermsContext] New context (`apps/portal/src/contexts/PortalPermsContext.tsx`): fetches `GET /role-portal-permissions`, scopes to logged-in user's role, exposes `canDo(feature, action): boolean`. Fallback hardcoded for network failure.
- [Portal — Layout] Topbar buttons (Alerts/Geofences/POIs/Behavior/Reports/Users) now conditionally rendered via `canDo`. Users button separated with divider.
- [Admin — roles.ts] `ORG_PORTAL_TOPBAR: PortalPageDef[]` added — single source of truth for topbar permission features (alerts, geofences, pois, driver-behavior, reports, users). `ORG_PORTAL_PAGES` trimmed to core 3 (dashboard, map, vehicles).
- [Admin — RoleAccessPage] Client Portal section: "Topbar Features" table added below pages table, mirrors Trackvee section pattern exactly. `toggleOrgTopbar()` handler added.
- [Portal — UsersModal] Restructured Add User modal to 3 tabs: Profile (unchanged), Vehicles (group-wise list from `/vehicle-groups`, toggle group/individual, all/specific radio), Permissions (dynamic from `canDo` — only shows features current user's role can grant).
- [Portal — UsersModal] `ALL_MODULES` array as single source of truth (portalKey → permKey mapping). Extended `OrgPerm` with `driverBehaviorView/Edit`, `reportsView`, `usersView/Add/Edit/Delete`.

---

## 2026-09-26 (Session 2)

### Added
- [Portal — DriverBehaviorModal] Clicking a leaderboard row now opens vehicle detail view (inline, same modal): summary tiles (Harsh Brake/Rapid Accel/Sharp Turn/Overspeed), 30-day SVG score chart, recent events table with severity, speed, time, and map pin → OSM iframe + Google Maps link.
- [Portal — UsersModal] Permissions tab redesigned to match admin: Permission Templates (View Only / Field Staff / Manager), Module Permissions as table (Module | VIEW | ADD | EDIT | DELETE with 26×26 icon-toggle cells, per-action color).
- [Portal — UsersModal] Profile tab: password show/hide eye icon, Active/Inactive status field (was missing — now saved in payload), tab renamed from "Info" → "Profile", field order matches admin (Role → First/Last Name → Email → Password → Status).
- [Portal — UsersModal] Permissions tab now available for ALL roles (Admin, Super Admin, User) — not just client_admin. client_owner excluded (fixed full access).
- [Auth] Login separation: internal admin roles cannot login to portal.trackvee.com, org user roles cannot login to admin.trackvee.com. Wrong-role login shows "Invalid email or password". Wrong-role token in storage is auto-cleared on page load.

### Fixed
- [Admin — MapPage] White screen crash caused by malformed geofence/speed-zone polygon data (undefined coordinates). Added null/undefined filter before `L.polygon()` call; shapes with < 3 valid points are skipped silently.

---

## 2026-09-26

### Added (Portal)
- [HistoryLayer] Red polyline (#dc2626), clickable blue SVG polygon arrow markers with async Nominatim address lookups, 26px P/I segment markers with popups, STOP (ignition-off) markers, green start / black end dots — all matching admin.
- [HistoryLayer] D-mode driving segment click now opens popup at midpoint: from/to timestamps + async addresses, duration, avg speed — same as admin.
- [DriverBehaviorModal] New full-screen popup (Behavior topbar button) with Driver Scores leaderboard tab and Settings tab — replacing the left-panel settings-only panel.
- [DriverBehaviorPanel] Fixed layout to horizontal row (label | input | unit), corrected units (km/h/s), corrected deduction labels to match admin.
- [VehicleMultiSelect] New portal component — search, vehicle groups with toggle, Select All / Deselect All with dash indicator, inline styles (light theme).
- [ReportsModal] Full rewrite: VehicleMultiSelect (multi-vehicle, group-aware), `/vehicle-groups` API, Period dropdown (Today/Yesterday/This Week/Last Week/This Month/Last Month), 13 report types, conditional Speed Limit / Min Stop / Min Speed, Group By dropdown, 2D-array row rendering, CSV export, summary row — matching admin filter logic.

---

## 2026-09-22

### Fixed
- [Driver Behavior] Driver behavior page stuck loading — added axios 20s timeout and AbortController cleanup to prevent infinite spinner on slow/hanging API calls (`61f866d`).
- [Driver Behavior] Fixed `DISTINCT ON` 500 error on leaderboard endpoint — TypeORM query builder does not support PostgreSQL `DISTINCT ON`; replaced with raw `repo.query()` SQL (`9240a88`).
- [Gateway] Fixed old compiled code running on server after `git pull` without rebuild — established required deploy procedure: pull → build → restart.

### Added
- [Alerts] `low_score` alert type — fires once per vehicle per day when daily driver behavior score drops at or below configurable threshold (default: 70).
- [Alerts] `AlertsModal.tsx` wizard updated: `low_score` option with threshold input, score range hint, label and color.
- [Driver Behavior] `DriverBehaviorService` wired to `AlertsService` via `AlertsModule` import — low_score detection runs after daily score upsert.
- [Driver Behavior] Driver Behavior Scoring module — event detection (harsh brake, rapid accel, sharp turn, overspeed), daily score 0–100, leaderboard, 30-day history chart, per-org configurable settings.
- [Portal] "Users" page (renamed from "My Users" in client sidebar).

---

## 2026-09-22 (Baseline — project documentation added)

### Project State at Documentation Creation

The following modules were already implemented and production-deployed at this point:

**Infrastructure**
- Oracle Cloud VM: API (PM2, port 3000), PostgreSQL, Redis, TCP Gateway (port 5023)
- Vercel: admin portal (admin.trackvee.com), auto-deploys from main
- DNS: Hostinger, trackvee.com domain

**API (NestJS)**
- Auth: JWT, refresh tokens, role guards
- Users: internal staff roles (super_admin, admin, ops, live_ops, agent, chat_support, viewer)
- Organizations: multi-tenant B2B, org management
- Client Users: org user roles (client_owner, client_super_admin, client_admin, client_user)
- Vehicles: CRUD, org-scoped
- Devices: CRUD, IMEI-linked, org-scoped
- Gateway: TCP AT06 protocol, packet parsing, live state push
- Telemetry: ingestion, storage, live state (Redis), trip detection
- Alerts: 14 alert types, `alert_triggers` log, per-org config
- Geofences: circle + polygon, enter/exit/both, alert integration
- POIs: point-of-interest storage
- Cities: city-based vehicle filtering
- Role Portal Permissions: DB-backed client portal page access
- 14 SQL migration files applied

**Admin Portal (React)**
- 17 pages: Dashboard, Map, Vehicles, Devices, Telemetry, Alerts, Geofences, POIs, Driver Behavior, Clients, Client Users, Users, Roles, Settings, Setup, Login, Client Portal
- Map: live tracking, history playback, direction arrows, P-markers, vehicle search, geofence overlay
- Client Portal: org-user access with permission-controlled pages

**Documentation**
- AI development rules, project memory structure, decisions, known issues, changelog
# 2026-09-30
- Fixed vehicle-device removal being rejected by the cross-vehicle assignment conflict check.
- Added searchable client/device controls, lifecycle counts, tracking-expiry filters, and named vehicle actions in Admin; removed the Devices user filter.
- Added separate B2C role permissions and per-user CRUD controls/counts across 10 portal areas. Migration 033 adds Dashboard/Map overrides.
---

## 2026-10-03

### Fixed
- [API/Admin/Portal/Mobile] History and Replay now fetch every telemetry page in the selected range instead of silently stopping at the first 2,000/5,000 points; route endpoints are labeled START and END, and mobile bridges sparse ignition-off fixes at the same location into a stop event.
- [Admin/Portal/Mobile] Filter unusable GPS fixes consistently; split parked intervals across long, distant GPS gaps; use green START, red END, and black parked `P` markers.
