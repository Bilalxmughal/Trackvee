# Technical Decisions

> Record decisions that should influence future implementation. Do not use this file for ordinary bug fixes.

---

## DEC-001 — PostgreSQL for persistent data

**Status:** Accepted

**Decision:**
Use PostgreSQL for all permanent data: vehicles, organizations, users, telemetry, alerts, geofences, driver behavior.

**Rule:**
Do not move permanent historical data to Redis.

---

## DEC-002 — Redis for live state / cache

**Status:** Accepted

**Decision:**
Use Redis for live vehicle state and short-lived cache.

**Rule:**
PostgreSQL remains the persistent source of truth.

---

## DEC-003 — GT06 over TCP on port 5023

**Status:** Accepted

**Decision:**
The deployed tracker communicates with the YoTrack gateway using binary GT06 frames over TCP port 5023. Captured production login, heartbeat, and GPS frames verify GT06 framing and CRC-ITU/X-25.

**Rule:**
Protocol changes must be deliberate and tested against actual device packets.

## DEC-004 — Strict tenant isolation

**Status:** Accepted

**Decision:**
B2B organizations must be isolated from one another at API and database levels.

**Rule:**
All queries against tenanted data must include `organizationId` filter. Never return cross-org data.

---

## DEC-005 — TypeORM synchronize: false

**Status:** Accepted

**Decision:**
TypeORM `synchronize` is disabled in production. All schema changes go through explicit SQL migration files in `apps/api/migrations/`.

**Reason:**
`synchronize: true` can cause destructive schema diffs in production. Manual migrations give full control and an auditable history.

**Rule:**
Every entity field change, new table, or index must be accompanied by a numbered SQL migration file (`0NN_description.sql`). Never enable synchronize in production.

---

## DEC-006 — Raw SQL for DISTINCT ON queries

**Status:** Accepted

**Decision:**
TypeORM query builder does not support PostgreSQL `DISTINCT ON`. Any query requiring it must use `repo.query()` with raw SQL.

**Reason:**
Attempting `DISTINCT ON` via query builder produces a syntax error 500 on PostgreSQL. Discovered during driver-behavior leaderboard implementation (commit `9240a88`).

**Rule:**
Use `repo.query()` for any query with `DISTINCT ON`. Document the raw SQL inline.

---

## DEC-007 — Vercel (frontend) + Hetzner Cloud VM (API/DB/Gateway)

**Status:** Accepted

**Decision:**
- Admin portal deployed to Vercel, auto-deploys from `main` branch (admin.trackvee.com)
- API runs on Hetzner Cloud VM via PM2, port 3000
- PostgreSQL and Redis on Hetzner Cloud VM
- Gateway (TCP port 5023) on Hetzner Cloud VM
- API proxied through nginx on the VM

**Reason:**
Vercel gives zero-config CDN and CI deploys for the React frontend. Hetzner Cloud provides the persistent VM for the long-running API, gateway, and database.

**Rule:**
Frontend changes auto-deploy through Vercel from `main`. API changes deploy through GitHub Actions over a dedicated SSH key to `/root/yotrack`; the workflow applies pending tracked SQL migrations, builds shared types and API, verifies runtime loading and local HTTP response, then restarts PM2 process `trackvee-api`. Keep `.env` on the VM and never place database credentials in GitHub Actions. A manual SSH procedure remains documented for CI recovery.

---

## DEC-008 — react-leaflet v4, not Google Maps

**Status:** Accepted

**Decision:**
Map is built with react-leaflet v4 (OpenStreetMap tiles). Google Maps is not used.

**Reason:**
No API key requirement, no usage billing, OSM tiles are free and suitable for fleet tracking.

**Rule:**
Do not upgrade react-leaflet (breaking API changes between major versions). Do not add Google Maps dependency.

---

## DEC-009 — Vehicle 3-state status model (Moving / Idle / Parked)

**Status:** Accepted

**Decision:**
Vehicle status is computed from recent valid GPS telemetry and shared by API consumers:
- **Moving**: speed ≥ 5 km/h, or validated displacement indicates low-speed movement; retain Moving through a single deceleration/noisy fix.
- **Idle**: confirmed stationary (two consecutive fixes at ≤ 2 km/h) with ignition ON.
- **Parked**: confirmed stationary with ignition OFF or unknown.
- **Offline**: latest valid GPS fix is older than 10 minutes.

**Rule:**
Keep the 5 km/h entry threshold to filter GPS jitter. Require consecutive low-speed samples to confirm a stop; derive stop duration from the start of that confirmed stationary run and do not count stale telemetry. The UI polling interval does not change the tracker device's GPS acquisition or transmission interval.

---

## DEC-010 — packages/types resolves from source

**Status:** Accepted

**Decision:**
`packages/types` is a shared types package that resolves from `./src/index.ts` in the monorepo. `dist/` is gitignored.

**Rule:**
Import shared types via `@yotrack/types`. Do not reference the types dist folder. The monorepo tsconfig paths handle resolution.

---

## DEC-011 — DB-backed client portal permissions

**Status:** Accepted

**Decision:**
Client portal page/feature access is controlled via the `role_portal_permissions` table, not hardcoded. B2B organizations retain a fixed full-access `client_owner` primary login. A B2C Individual organization has one primary login stored as `client_user`, which uses the separate configurable `client_user_b2c` profile; additional client-managed users are disabled for B2C.

**Reason:**
Allows administrators to configure client role profiles without changing B2B owner access. B2C Individual grants apply directly to the organization's single login account.

**Rule:**
Every new feature/page added to the platform must also add rows to the migration defaults for all client roles and the separate B2C profile.

---

## DEC-012 — Low score alert fires once per vehicle per day

**Status:** Accepted

**Decision:**
`low_score` alerts use an in-memory Map keyed by `vehicleId:YYYY-MM-DD` to prevent repeated firing on the same vehicle/day.

**Reason:**
Driver score is recalculated continuously as telemetry arrives. Without a cooldown, the alert would fire on every telemetry packet when score is below threshold.

**Rule:**
Cooldown map lives at module level in `driver-behavior.service.ts`. It resets on server restart (daily PM2 restarts are acceptable for this use case).

---

## DEC-013 — Mobile baseline and approved Design 2

**Status:** Accepted

**Decision:**
The Trackvee client mobile app will be created in `apps/mobile` with React Native, TypeScript, and Expo SDK 57. It will reuse the existing NestJS API, client roles, tenant isolation, and portal permission model.

The approved visual direction is **Trackvee Mobile Design 2 / Precision Map UI**: map-first Clean Light UI, compact professional typography, flat information rows, thin separators, restrained Trackvee red, and docked map panels.

Buttons use a modest corner radius rather than sharp corners. Add/create actions use a standalone red plus icon without a filled square box. Product UI must not use pills, gradients, glassmorphism, decorative cards, emoji, or generic AI dashboard styling.

**Reason:**
This direction keeps live tracking primary, carries the existing Trackvee identity into mobile, and supports dense operational information without visual clutter.

**Rule:**
Implement screens and reusable mobile components against `docs/patterns/mobile.md`. Client-visible modules and actions must remain permission-controlled and behaviorally aligned with the portal.

---

## DEC-014 — Maintenance mileage reminders are estimates

**Status:** Accepted

**Decision:**
Until tracker-reported odometer data is available, mileage since a service is estimated from the odometer entered on that service record plus GPS-derived distance.

**Rule:**
Label calculated mileage as estimated. Do not treat it as an authoritative device odometer or present it as a definitive vehicle reading. Date-based reminders remain independent of this estimate.

---

## DEC-015 — Scheduled reports use daily PKT delivery with an owner copy

**Status:** Accepted

**Decision:**
Scheduled reports run daily in `Asia/Karachi`, regenerate the selected report period (including a custom daily time window), and email a CSV to the schedule owner's current account address plus up to 10 additional addresses entered by that owner. The API uses Resend over HTTPS; credentials and a verified sender are server environment settings.

**Reason:**
An owner copy preserves delivery accountability while allowing the user-requested distribution list. Recalculating the report window each day keeps the delivery current without changing its saved vehicle and report filters.

**Rule:**
Revalidate the owner's active status, organization, reports permission, vehicle grants, and geofence scope on every delivery. The owner account address is always included; validate additional addresses and cap them at 10.

---

## DEC-016 — Device assignment history is the ownership timeline for telemetry

**Status:** Accepted

**Decision:**
Keep device inventory state and vehicle lifecycle separate from connectivity. Record device-to-vehicle assignments as non-overlapping time intervals, and attribute telemetry to a vehicle using the tracker timestamp inside the matching assignment interval. Transfers and replacements close/open intervals atomically; historical devices and vehicles are archived rather than hard-deleted when records refer to them.

**Reason:**
A tracker can be moved or replaced while trips and reports must remain attached to the vehicle that generated them. Inferring all history from the currently installed device silently changes past vehicle reports.

**Rule:**
Apply migration `031_device_assignment_and_vehicle_lifecycle.sql` before API deployment. Do not change `devices.vehicle_id` through generic CRUD or query report/history telemetry through the current assignment only. Keep expired/archived vehicle history available, while live maps and device commands require an active, unexpired vehicle.

---

## DEC-017 — Mobile usage analytics are always-on and screen-only

**Status:** Accepted

**Decision:**
Track installation model/manufacturer, OS/app versions, and allowlisted page categories with foreground duration while signed-in client users use the mobile app. Disclose this clearly in the app and public privacy policy; do not provide an opt-in prompt or user-facing on/off switch. Use a random account-scoped identifier stored in app-local storage. The internal Admin dashboard may view this data only through the `app-tracking` permission. Do not collect IMEI, SIM phone number, phone location, screenshots, keystrokes, or raw route parameters for this feature.

**Reason:**
Support needs an install inventory and usage reports without relying on persistent hardware identifiers or recording app contents and background activity.

**Rule:**
Derive account and tenant from the authenticated user and validate install ownership for every event batch. Sponsor placements may later add placement-key impression/click events, but must have separate campaign controls and disclosures; event schema readiness does not authorize ad delivery or personalized targeting.

---

## DEC-018 — Admin server operations use allowlisted GitHub workflows

**Status:** Accepted

**Decision:**
The Admin Server page reads a limited host/PM2 status snapshot and can dispatch only the existing API deployment workflow on `main`. The existing push-triggered deployment remains enabled. The API never accepts arbitrary shell text, workflow names, or branch names from a browser request.

**Reason:**
Server maintenance should use the same tested build, regression, migration, restart, and health-check path as normal deployments without putting SSH keys in the Admin app.

**Rule:**
Protect Server view and execute separately through internal role permissions. Store any GitHub Actions dispatch credential only in the server environment with repository-scoped Actions write permission; keep it out of frontend variables and responses. Continue auditing each manual dispatch.

---

## DEC-019 — Classify airline flight sectors by an airline flight catalog

**Status:** Accepted

**Decision:**
Maintain airline flight routes by flight number, From airport, To airport and operating base. Match duty sheet sectors against the airline-scoped route record. A sector touching LHE always belongs to LHE, including both LHE–ISB and ISB–LHE directions. When no route record exists, infer a base only when the sector has one unambiguous known base endpoint; otherwise require operator review.

**Rule:**
Keep airline-scoped routes and imported base snapshots tenant-safe. Do not infer an ISB/KHI base for a sector touching both bases without an explicit route catalog assignment. Group review and future optimization independently by operating base; do not describe grouped imports as optimized plans until the routing solver and plan persistence exist.
