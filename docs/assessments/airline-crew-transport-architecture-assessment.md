# Trackvee Airline Crew Transport Management & Intelligent Dispatch

## Architecture assessment (read-only)

**Assessment date:** 14 December 2026
**Scope:** Existing Trackvee source, migrations, documented operating model, and the supplied Lahore duty-sheet PDF and crew-coordinate CSV.
**Implementation status:** No application code, database schema, or production data was changed for this assessment.

**Requirements update (15 December 2026):** the user has Google Maps Platform billing and requested proper Google-based fleet optimization. This update supersedes the initial OR-Tools-first recommendation below: evaluate Google Route Optimization API as the primary candidate, validate every airline hard constraint in Trackvee, and keep OR-Tools as a fallback if Google cannot represent or reliably satisfy a required rule. The detailed agreed UI/data requirements and phases are in [the implementation plan](airline-dispatch-implementation-plan.md).

## Executive recommendation

Trackvee already has a useful **airline crew scan and vehicle-trip foundation**: airline, crew, vehicle-assignment, airport, and per-crew trip records; NFC lookup and vehicle PIN sessions; scan-time location; trip replay; tracker-derived distance; and an optional OSRM-compatible ETA endpoint. Reuse this foundation for actual ride execution and live GPS evidence.

The requested vertical is a different product capability: it needs to turn flight duties and crew assignments into auditable, capacity-constrained, time-windowed vehicle work. That capability is **not present** today. Add it as an optional airline module alongside current fleet management, with new tenant-scoped scheduling data, a versioned import/plan/revision model, an operator-approved dispatch board, and a separate optimization worker. Do not retrofit planning state into `crew_trips`; retain that table for actual check-in/check-out rides.

For a nine-vehicle initial fleet, first pilot Google Route Optimization API as the assignment and sequencing engine, because the user already has Google billing. Keep Trackvee responsible for tenant checks, airline rules, candidate validation and human-approved publication. Use OR-Tools with an approved routing matrix provider as a fallback if the Google service cannot satisfy a required hard constraint. The optimizer proposes a plan; it never edits completed ride segments or silently replaces a published plan. A language model should not choose routes or assignments.

**Blocking before any airline customer data is loaded:** fix and regression-test tenant scoping on `DELETE /airlines/trips/bulk`. The controller is JWT guarded, but the internal-role interceptor lets non-internal client roles pass through and `deleteCrewTrips()` currently deletes by supplied IDs without checking the requesting organization. Also make new dispatch rows tenant-owned and non-null scoped; existing `airlines.organization_id` is nullable and cannot be treated as a sufficient isolation boundary.

## 1. Current Trackvee architecture

| Area | Existing implementation | Assessment for this vertical |
|---|---|---|
| Repository and apps | pnpm monorepo. NestJS API, TCP GT06 gateway, React/Vite Admin and client Portal, Expo/React Native mobile, Next.js marketing site. | Extend the existing API and Admin for internal dispatch; add Portal screens only where airline/customer roles need them. Keep mobile’s existing crew scan flow. |
| Runtime and storage | PostgreSQL is authoritative, TypeORM uses `synchronize: false`, Redis supports live state/cache. Production docs/current state identify a Hetzner VM for API/gateway and Vercel for web apps; PM2 names are `trackvee-api`, `trackvee-gateway`, `trackvee-portal`. | Keep current deployment topology initially. Schedule/optimizer work should run outside HTTP request handlers. `PROJECT.md` contains an older Oracle hosting description; reconcile that documentation before adding infrastructure instructions. |
| API/background work | Nest modules, REST endpoints and scheduled polling-style work; observed schedulers use process-local `setInterval` for alerts, reports, campaigns, and sampling. No durable dispatch queue/worker is present. | Imports and optimization need durable, idempotent jobs. A DB-backed job/outbox with leases and retries is the smallest fit; avoid relying on an in-memory timer for work that must survive a restart. |
| Authentication/roles | JWT authentication; internal staff roles are checked by a global permission interceptor. Client organizations use separate client roles and feature/vehicle grants. Vehicle login is a special scoped session with an active-session check. | Add separate airline-dispatch permissions and scopes. Do not make a new role implicitly internal or reuse vehicle tokens for dispatcher screens. |
| Tenancy | Organizations represent B2B/B2C customers; many data services scope queries by `organizationId`. Some airline records support nullable organization IDs for internal/global management. | Dispatch schedules, imports, plans, changes, assignments, and actual reconciliation must have a mandatory tenant owner. Put tenant identity in every query and enforce it with FKs/unique constraints where feasible. |
| Vehicle/device | Shared vehicle inventory, time-bounded device assignments, tracker metadata, ignition/power and lifecycle fields. | Reuse vehicle records and time-bounded assignment history; add airline-specific capacity/availability as a separate profile or effective-dated roster, not duplicate vehicles. |
| GPS/history | GT06 gateway persists telemetry through the API. Telemetry carries timestamp, coordinates, speed, heading, validity, ignition and raw fields. Historical device assignment is available for attribution. | Reuse the telemetry query and device-assignment-at-time logic for actuals. Tracker points are evidence, not a guaranteed continuous road path. |
| Distance | Shared reports and airline trip service derive distance from GPS points, with invalid fixes filtered and long gaps capped/excluded. Airline trip routing joins historical device assignment and its trip-distance calculation has a 10-minute gap rule. | Preserve GPS-derived actual km as a distinct measure. Do not call straight-line or inferred distance “actual road km.” Track confidence, sample gaps, and calculation version. |
| Maps/routing | Admin/Portal maps use React Leaflet and OSM basemaps; mobile has native mapping. Airline ETA optionally calls an OSRM-compatible route endpoint. Basemap display is not route optimization. | Put route/matrix/geocoding behind server-side provider interfaces. Never make the solver depend on a browser basemap. Confirm the selected provider’s coverage, license, terms, privacy, traffic support, and availability for Lahore. |
| Geofences/alerts | Shared circle/polygon geofences and alert infrastructure. | Potentially useful for airport arrival and depot/yard events after dispatch planning; they do not replace flight-duty time windows or airport rules. |
| Reports/audit | General fleet report types, saved/scheduled reports, audit-log module and global display IDs exist. There is no airline cost/reconciliation/utilization reporting or immutable dispatch plan ledger. | Reuse report/export patterns and audit plumbing, but model revisions and plan snapshots explicitly; a generic audit log alone is not a plan history. |
| UI | Clean Light, Trackvee red (`#dc2626`), shared API clients and established Admin/Portal patterns. Airline Admin currently has Dashboard, Clients, Crew, Vehicle, Trips and Settings views. | Add dispatch/import/plans/reports screens by extending the existing airline section and shared controls. Avoid a separate frontend unless scale or operational ownership later requires it. |

### Existing airline code and schema

Current migrations `043`–`054` create and extend `airlines`, `airline_crews`, `airline_vehicles`, `crew_trips`, and `airline_airports`. Current entities support airline/crew names, designation, stop label/coordinates, NFC UID, phone, vehicle assignment, scan timestamps and locations, trip status, flight number/date, per-crew passenger count, planned destination and initial ETA. Vehicle records include a PIN hash and a revocable active vehicle session.

The Admin Airlines page has client/airline, crew, vehicle, trip and airport/settings flows. Crew CSV import already accepts name, designation, airline, stop name, latitude/longitude, NFC UID and phone. It does not import the supplied flight duty sheet format or have a durable employee ID field. The current trip API records **one crew member per actual ride**; grouped trip views are derived for display, not an operational shared-ride plan.

Current scan location prefers a recent scanner GPS fix (with timestamp and accuracy checks), then falls back to recent valid vehicle telemetry. Reverse geocoding currently calls public Nominatim. ETA is optional through `AIRLINE_ROUTING_BASE_URL`; the existing route endpoint returns one route estimate, not a traffic-aware fleet matrix. Treat these as execution/replay components to reuse, subject to privacy and provider review.

## 2. Supplied sample data and domain implications

The supplied PDF is a five-page duty sheet with about 28 flight-sector rows across pages, plus distinct standby and deadhead/deadhead-transport sections and a blank final page. It includes sequence, aircraft registration, flight number, sector, UTC and local ETD/ETA, crew role/member details, mobile/gender, sign-in/out and FDP fields. Some crew recur across sectors. It is therefore not safe to flatten every printed row into an independent one-way crew ride.

The supplied CSV has 172 name/coordinate rows, no employee ID column, two repeated names, and 38 coordinates represented as `(0,0)`. `(0,0)` must be treated as missing/invalid, not as a real residence. A name-only match across operational files is ambiguous; establish a stable employee ID crosswalk before import. Validate coordinates and show unresolved/missing records before publishing a plan.

Treat both files and extracted results as sensitive. The duty sheet contains crew contact and employment details; the coordinate file contains precise home/residential locations. The solver should receive only the fields required to plan (crew/task ID, coordinates or protected location reference, time windows, compatibility constraints). Do not feed gender or phone to optimization. Keep raw source documents access-controlled with retention rules, record a source hash and parser version, and make upload/preview failures non-destructive.

## 3. Reuse, extend, and build

| Capability | Reuse | Extend or build |
|---|---|---|
| Organizations, user auth and permissions | JWT, organization model, internal/client permission infrastructure, vehicle scope | Add explicit `airline-dispatch` module entitlement and granular view/import/plan/optimize/publish/revise/report/private-location permissions. |
| Fleet and GPS | Vehicles, devices, assignment history, telemetry, trip replay, map widgets | Add capacity/luggage/crew-sharing profile and driver roster/shift availability; add dispatch leg IDs/actual event linkage. |
| Crew and airports | Airline/crew/airport tables and NFC lookup | Add stable employee ID, effective-dated protected home point, flight/duty/sector assignments, rule profile and data quality state. |
| Actual crew rides | Existing check-in/check-out and per-crew actual trip record | Link actual ride events to immutable plan version and movement/leg; allow shared vehicle ride to have multiple crew/task memberships without duplicating vehicle movement distance. |
| Route distance/ETA | Existing route endpoint for point-to-point display and tracker-based GPS actual | Add matrix API, time-dependent routing estimates, caching/provider version, optional map matching, confidence fields, and provider failover policy. |
| Reports and audit | Shared export/report controls and audit-log infrastructure | Create plan/revision ledger, actual-vs-plan dimensional facts, client/vendor billing views and utilization simulation. |
| User experience | Admin Airlines navigation, tables, filters, modal/import patterns, shared design system | Duty sheet import preview, dispatch timeline/map, unassigned/late-risk panel, OCC revision dialog, immutable plan version comparison. Add Portal parity only after the airline account/persona model is defined. |
| Optimization | Nothing in current code; no solver dependency | Pilot Google Route Optimization API with Trackvee-side hard-rule validation and human publication; retain isolated OR-Tools worker as fallback. |

## 4. Proposed optional module architecture

Keep Trackvee as a **modular monolith for account, fleet, permissions and actual trip execution**, with a separately deployable compute worker for imports and optimization. Nine vehicles and one city do not justify breaking all airline domain CRUD into microservices.

```text
Duty-sheet upload / crew-coordinate import
                 |
          Import API + private object storage
                 |
   parser -> normalized draft -> validation preview
                 |
           dispatcher approval
                 v
  PostgreSQL: duty, flight legs, crew assignments,
  resources, plan versions, movements, audit events
       |                         |
       | durable outbox/job      | existing fleet/device/telemetry
       v                         v
 Google Route Optimization API (or OR-Tools fallback) <- Google/approved routing data
       |
 candidate plan + diagnostics -> dispatcher review/publish
       |
 actual scan/GPS events -> immutable actual legs -> reconciliation/reports
```

API remains the authorization and transaction boundary. The worker takes a tenant-checked job and a versioned input snapshot; it cannot publish directly. On completion it writes a candidate with input-version IDs and solver/provider versions. The API confirms that the source version is still current, applies policy checks, and requires an authorized human publish action. If the source changed while optimization ran, mark the candidate stale and ask for a new run.

The vertical is optional per organization. Existing vehicle-management customers should see no new pages or altered fleet behavior unless the airline module is enabled and their role grants it.

## 5. Proposed data model (new migrations only after approval)

Do not extend `crew_trips` into a planning ledger. Keep it as an execution record and add normalized planning entities. All new tenant-owned records should have non-null `organization_id`; use composite uniqueness/FKs to prevent cross-tenant references.

1. **`airline_duty_imports`** — tenant, airline, operational date, uploaded object key, SHA-256, original filename metadata (not user-controlled path), parser/template version, uploaded actor/time, review state, retention/deletion state.
2. **`airline_duty_import_rows`** — source page/row/sequence, normalized row type (`flight_sector`, `standby`, `deadhead`, `deadhead_transport`), raw-redacted source fields, parse confidence/issues and approval state. Keep row lineage to the source; avoid retaining redundant PII longer than necessary.
3. **`airline_crew_profiles` / crew extension** — stable airline employee ID (unique within tenant/airline), role/designation, active period, optional protected coordinate reference, location validation status and consent/legal basis metadata. Prefer a separate `crew_private_locations` table for home coordinate, geocode/address and access audit. Do not use display name as a primary join key.
4. **`airline_flight_duties`, `airline_flight_legs`, `airline_duty_crew_assignments`** — operational date, flight/carrier identifier, aircraft, sector sequence, origin/destination, scheduled UTC instants, source local values/offset, crew employee ID, flight role, duty type and source row. Model one duty containing multiple ordered sectors; repeated flight number is not globally unique.
5. **`airline_rule_profiles`** — airport, timezone, effective dates, outbound reporting lead (default 90 min), inbound pickup offset (default 45 min), dwell/buffer assumptions and explicit policy version. Store defaults as configurable policy, not hard-coded business logic.
6. **`airline_driver_rosters`, `airline_vehicle_profiles`, `airline_resource_availability`** — vehicle capacity/seats, luggage volume or count, crew-sharing compatibility, operating restrictions, driver assignment/availability, shift and required rest intervals, maintenance/unavailable intervals, effective dates. Reference Trackvee vehicle IDs; no duplicate vehicle master.
7. **`airline_transport_tasks`** — normalized work item such as crew-home pickup, airport dropoff, arrival pickup, deadhead, reposition, return leg. Includes pickup/dropoff location references, time window, passenger/luggage load, source duty/crew links, status and service time. For crew-sharing, one vehicle movement has many task/crew links.
8. **`airline_plan_versions`** — tenant, operational date, immutable parent/source version, kind (`original`, `optimized`, `occ_revision`, `manual`), state (`candidate`, `published`, `superseded`), creator/publisher, timestamps, solver/routing version and input hash.
9. **`airline_plan_movements` / `airline_plan_stops` / `airline_plan_task_assignments`** — ordered vehicle and driver legs, deadhead distance/time, pickup/drop-off windows, route matrix snapshot, task links, assignment reasons, planned km/time, plan version. A plan version is append-only after publication.
10. **`airline_occ_change_events`** — actor, reason code, timestamp, immutable before/after references, crew/flight/vehicle changes, affected tasks, acknowledgement, source channel. Avoid “edit in place” on a published plan.
11. **`airline_actual_movements` / `airline_reconciliation_facts`** — scan events, GPS/device/assignment provenance, route km and confidence, odometer snapshots where present, planned/optimized/revised/GPS actual kilometer values and calculation version. One vehicle movement should own movement km; distribute billable passenger attribution under a documented policy rather than multiplying the full vehicle km by every crew member.
12. **`airline_dispatch_jobs` / outbox** — idempotency key, tenant, input snapshot, run state, lease/retry count, timeout and diagnostic summary. Avoid storing sensitive full solver payloads in generic logs.

Use UTC `timestamptz` for event instants and preserve source local strings/offset/timezone for audit. Store `operational_date` separately from calendar timestamps. Keep a `service_timezone` IANA identifier (e.g. `Asia/Karachi`) and define rollover rules for a duty that crosses midnight. Pakistan’s current fixed offset does not remove the need for correct timezone-aware storage, especially if an airline or airport is later outside Pakistan.

## 6. Routing and optimization

### Routing service

Create an interface such as `getRoute(origin,destination,departureTime,vehicleProfile)` and `getMatrix(origins,destinations,departureTimeBucket,profile)`. The API key stays server-side. Normalize provider units, errors, attribution requirements, freshness and provider versions. Cache matrix cells by rounded protected location ID, vehicle profile, departure bucket and provider/map-data version; use short TTL for traffic-sensitive values and longer TTL only for traffic-free base estimates. Never cache raw home coordinates in logs or general Redis keys.

For a first production pilot, compare:

- **Google Routes API**: road distance/time and traffic-aware option where available; simple managed operations. It bills route matrix per origin-destination element. Google’s current global list shows Compute Route Matrix Essentials at $5/1,000 events after its 10,000 monthly no-cost cap; Pro is $10/1,000 after its 5,000 cap. Rates/tiers and eligibility can change; set quotas/budget alerts and calculate with actual matrix-call telemetry. The current feature is not the Google Route Optimization API.
- **Self-hosted OSRM/Valhalla/GraphHopper**: can reduce per-call fees and keep coordinates in-house, but adds map-data updates, routing ops, monitoring and no live traffic unless separately sourced. Current OSRM-compatible ETA is not evidence that a reliable, maintained routing engine is already deployed.
- **OpenRouteService or another commercial routing provider**: assess geographic coverage, matrix limits, traffic, commercial terms, data retention and price before selecting. Do not use a public/demo endpoint for production/residential-coordinate traffic.

Google Maps display SDK/basemap and routing are separate services and separate cost drivers. A route provider call does not imply a paid map screen. Keep web/mobile basemap choices independent from optimization provider.

### Solver

Pilot **Google Route Optimization API** first for vehicle assignment, visit sequence, time windows, capacity and driver schedules. It is a managed solver, but the API response is still only a candidate: Trackvee must recheck FO/CP compatibility, operational date rules, crew-sharing policy, tenant scope, plan-version freshness and all other hard constraints before publication. Run it asynchronously from the NestJS request path. If the API cannot represent or consistently satisfy an airline hard constraint, use **Google Routes API** for route/matrix inputs with OR-Tools in an isolated worker. Do not run two paid optimization engines for the same plan, and do not use an LLM as the route optimizer.

Model hard constraints first: one assignment per required task; vehicle/driver availability; seats and luggage; compatible sharing rules; pickup before dropoff; airport reporting deadline; arrival pickup at ETA+45; legal/contractual rest and shift limits; travel-time feasibility; already started/completed movement frozen. Then optimize weighted operational objectives: late risk, total deadhead, total fleet km/time, unfair load, and unserved tasks. The operator must see why a task is unassigned or late; never hide infeasibility by relaxing a safety constraint.

For outbound duty, **ETD(LOC) − 90 minutes is the airport reporting deadline**, not the vehicle departure time. Each pickup departure must be calculated backwards from that deadline using road time, pickup sequence, dwell and contingency. For inbound duty, ETA(LOC)+45 minutes is the configurable crew pickup target. Test whether the airline’s definition means pickup commencement or crew-ready time; encode the agreed interpretation in the rule profile.

Start with a manual/explainable baseline, then run Google Route Optimization in shadow mode against representative duty sheets and historical/synthetic cases. Compare deadline misses, deadhead km, fleet-hours, capacity violations, skipped tasks and dispatcher edit rate before enabling “publish optimized plan.” Benchmark OR-Tools fallback only for constraints or operational requirements the Google service does not meet.

## 7. GPS integration and actual movement

Use existing GT06 telemetry and historical device-assignment intervals to attach GPS fixes to a vehicle at the fix time. Link movement to a published plan movement only through explicit vehicle/time/task context; do not infer a crew pickup solely because a tracker passed near a home coordinate.

Preserve four separate kilometer measures:

- **Original planned km** from the first approved plan version.
- **Optimized km** from the solver candidate that was published.
- **Revised planned km** from each subsequent OCC-published revision.
- **GPS actual km** from valid time-ordered tracker points and, when approved, map-matched road geometry.

Also preserve odometer delta if reliable. Flag missing/invalid fixes, duplicate/out-of-order points, device reassignment, long gaps, ignition-off periods and low-confidence matching. A 10-minute gap cap can prevent unrealistic straight-line jumps but is not recovered mileage; show a gap/confidence label and do not claim exact actual distance when continuity is inadequate. Completed actual segments are append-only/corrected by a superseding adjustment event, never overwritten by a re-optimization.

For map matching, use a provider approved for this privacy profile or a self-hosted service. Existing public Nominatim reverse-geocoding of scan points is a review item because crew scans can occur at residential pickup locations. Avoid sharing those points with third parties until privacy notice, contract, retention, provider terms, and user authorization are approved. Prefer no reverse-geocode for sensitive home coordinates; show a protected crew/location label to dispatchers.

## 8. OCC change management and immutable plans

Keep the original imported duty plan immutable after approval. An OCC event (flight retime/cancel, crew substitution, vehicle breakdown, driver absence, airport diversion) creates a new plan version. The operator reviews the impact set, reruns only affected future tasks, compares old/new assignments and deadlines, enters a reason, and publishes the revision.

At publish time use a transaction and optimistic source-version check. Freeze completed and in-progress ride segments; freeze any pickup that has already begun unless the dispatcher explicitly records a safe handoff event. For unstarted tasks only, allow reassignment. Preserve the original assignment, each revision, candidate solution, actor, reason, timestamps and provider/solver versions. Audit reads of residential locations as well as writes to the plan.

When a flight changes after some crew have been dropped at the airport, do not automatically generate a duplicate pickup. Represent post-dropoff/return/reposition as explicit tasks. Notify the dispatcher of infeasible changes; ask for a manual operational decision where constraints cannot be met.

## 9. Reconciliation and analytics

Daily and monthly reports should filter by both **calendar date** and **operational date** and state which one is active. Include airline/client, vendor, flight/duty, vehicle, driver, crew task, plan version, status, planned/optimized/revised/GPS actual km, travel and wait duration, deadhead/reposition km, late/missed pickups, GPS data confidence, exception and correction references.

Avoid charging the same vehicle km once per crew member. Define vendor/client billing attribution (shared vehicle leg allocation, minimum charges, deadhead treatment, waiting, cancellation and manual override) with the airline before report implementation. Keep raw operational actuals separate from billable totals and export the source plan/revision identifiers.

Historical fleet simulation can replay prior duties and telemetry against the nine-vehicle fleet profile, compare assignments, estimate required vehicles by peak window, utilization, deadhead ratio, on-time performance, idle time and infeasible days. Simulation must use historical vehicle/driver availability and should label missing GPS/roster inputs; it cannot establish a counterfactual as fact.

## 10. Security, privacy and tenant isolation

### Confirmed issue in existing airline API

`InternalRolePermissionInterceptor` immediately passes through roles that are not internal staff. `AirlinesController` has `JwtAuthGuard`, but `AirlinesService.deleteCrewTrips()` calls `tripRepo.delete(tripIds)` with no airline or organization predicate. Thus the endpoint’s service deletion is not tenant-safe for authenticated client callers if they can supply/obtain trip IDs. The internal permission catalog does not protect non-internal callers here. Before adding airline dispatch, make this deletion organization-scoped, validate the airline/organization for every selected trip, restrict the operation to an intended role/permission, and add cross-tenant regression tests. Review adjacent airline mutations and reads using the same service-level standard.

### Required controls for new work

- Non-null tenant owner on every import, flight, task, plan, revision, and report fact. Derive tenant from the authenticated principal and authorized airline relation; never accept a client-supplied tenant as authority.
- Service-level authorization on every identifier lookup/mutation, even when an interceptor/UI already checks a permission. Bulk APIs validate every row/ID and are all-or-nothing or return explicit per-item outcomes.
- Separate permissions for import/approve, view plans, optimize, publish, OCC revise, report/export, and reveal private locations. Admin UI hiding is not authorization.
- Put exact home coordinates and address in a protected table/field with restrictive API projections; audit view/export; prevent inclusion in logs, telemetry, general crew tables, broad CSV exports and solver diagnostics. Use encryption at rest with managed key rotation and TLS in transit. Coordinate use must be limited to dispatch need and retention policy.
- Use signed/private object storage for source PDFs/CSVs, malware/size limits, MIME/content validation, parser timeouts, encrypted storage and deletion lifecycle. Do not expose public object URLs.
- Treat PDF content as untrusted; parser output is a draft, never a published plan. Track source row lineage and approval.
- Minimize the data sent to routing vendors; use pseudonymous stop IDs and coordinate provider policies/retention. Prevent residential coordinates in URLs, access logs, analytics and crash reports.
- Audit actor, tenant, data version and reason for every import approval, private-location access, plan publication, override, export and delete/correction.
- Apply rate limits and DTO validation; use optimistic locking and idempotency keys to prevent double-publish/double-dispatch.

## 11. Development phases and dependencies

| Phase | Scope and dependency | Exit criteria |
|---|---|---|
| 0. Domain and security readiness | Fix airline tenant-scope gaps; define airline-as-tenant vs transport-vendor model, billing rules, 90/45-minute interpretation, employee ID source, sharing/rest/luggage policies, data retention and routing-provider procurement. | Signed-off glossary, permissions, data contracts, threat model and sample import mapping. No production residential data until security fix and privacy controls are reviewed. |
| 1. Foundation/import | Add organization entitlement/role grants, import storage/ledger, stable crew employee IDs and coordinate validation, parse preview with row-level errors, operational date/time-zone handling. | Reimport is idempotent; bad rows (including `(0,0)`) are quarantined; no duplicate crew via name guessing; user approves before records enter active schedule. |
| 2. Duty and rules model | Add flights/sectors/duty assignments, standby/DHD classification, airport rule profiles, fleet capacity and driver roster. | Multi-sector/overnight test set reconciles with source rows and no time ambiguity remains. |
| 3. Routing and manual dispatch | Approved matrix provider, caching/quotas, route/ETA confidence, dispatch calendar/map, manual assignment and deadhead/pickup/dropoff/reposition tasks. | Dispatcher can create a valid plan and see unassigned/infeasible tasks; no solver yet. Route costs and provider failure are observable. |
| 4. Optimization shadow mode | Google Route Optimization integration, durable jobs, input snapshots, Trackvee hard-rule validation, diagnostics and candidate-plan UI. Replay representative historical duty sets. | Zero hard-constraint violations; accepted operational KPIs; provider/input version metadata; solver failure leaves current plan untouched; cost per solve is measured. |
| 5. Publish and OCC revisions | Immutable versions, approval, safe re-optimization of future work only, reasoned changes, actor audit and notifications. | Concurrent source changes make candidates stale; completed/in-progress segments remain intact; rollback means publish a new version, not mutate history. |
| 6. GPS actual/reconciliation/reporting | Link scan/actual ride/telemetry to movements; confidence and gap rules; planned-vs-actual and client/vendor daily/monthly reports; historical simulation. | Reconciled kilometer definitions approved by finance/operations; shared passenger trips do not multiply vehicle km; exports are tenant/permission filtered. |
| 7. Controlled rollout | Pilot with one airline/base and the nine-vehicle fleet; shadow/manual fallback; capacity monitoring; dispatcher training and incident runbooks. | Operations approves success thresholds and fallback; staged enablement per tenant; measured routing/solver/server costs within agreed budget. |

## 12. Risks and operational edge cases

1. **Source data quality:** missing employee ID, duplicate names, invalid home points, OCR line wrapping, multiple flight sectors, and duty-sheet revisions. Require a preview/crosswalk and explicit exceptions queue.
2. **Time semantics:** UTC versus local columns, operational day crossing midnight, flight number reused each day, report deadlines, airport pickups, stale/retimed ETAs and time-zone changes. Store source and normalized time; never infer the date from a bare local clock silently.
3. **Operational feasibility:** aircraft change, cancellation/diversion, crew swap, no-show, vehicle/driver sickness, traffic, luggage overload, incompatible sharing, mandatory breaks, airport access/parking and dwell time. Show infeasible reasons and retain manual dispatch.
4. **Plan race conditions:** late OCC edits while a solver runs, two dispatchers publishing, an actual pickup happening while a candidate is open. Use versions, locks/optimistic checks and reject stale candidates.
5. **GPS quality:** device outage/reassignment, location delay, invalid fix, tunnel/urban canyon, duplicate packets and map-match drift. Report confidence; never fabricate complete actual mileage from sparse points.
6. **Privacy:** home coordinates can expose a crew member’s residence. Limit use, viewing, export, storage and vendor transmission; residential coordinates must not appear on general fleet maps or sponsor analytics.
7. **Provider dependence/cost:** route matrix quotas, geographic gaps, traffic SKU charges, rate changes, geocoding/vendor terms and outage. Cache within contract, meter per tenant, alert on spend and have a safe fallback.
8. **Solver opacity:** an apparently low-km solution could cause late arrivals, poor fairness or impossible loading. Hard constraints, objective breakdown, assignment explanation and human publish are mandatory.
9. **Shared-ride accounting:** per-crew trip records can overcount vehicle km when multiple crew ride together. Keep one movement actual and separate passenger/service attribution.
10. **Legacy model constraints:** nullable `airlines.organization_id`, global/internal airport paths, generic audit logs and existing delete behavior are not a sound foundation for new tenant data without explicit scope checks and migration design.

## 13. Recommended implementation strategy

1. **Do not replace core fleet management.** Feature-flag/entitle the airline vertical per organization; current fleet, mobile and client portal behavior remains intact.
2. **Resolve tenant and actor models first.** Decide whether an airline client organization owns the data and which carrier/vendor organization operates vehicles. Store explicit relations; do not overload nullable `airlines.organization_id`.
3. **Close the current tenant deletion gap and review airline endpoints.** This is a prerequisite to loading crew PII or residential coordinates.
4. **Import as a reviewed draft.** Use a template-aware PDF parser and crew CSV crosswalk; preserve source lineage; no automatic fuzzy-identity merge and no direct publication from parsed rows.
5. **Build manual dispatch before automated optimization.** Formalize tasks, resource constraints and time rules and validate them with dispatchers. A solver cannot fix an ambiguous or incomplete operations model.
6. **Pilot Google Route Optimization API server-side.** Shadow mode first; the Nest API remains the policy/transaction boundary. Keep Google credentials on Hetzner, measure shipment-unit billing, start with one base and nine known vehicles, and let a dispatcher override each unstarted task with a reason. Use OR-Tools plus Google routing data only if the Google optimizer fails a hard-rule acceptance test.
7. **Separate plans from actuals.** Immutable published versions plus append-only OCC changes; link existing scan trips and GPS telemetry into actual movement/reconciliation records. Completed segments are never altered by reoptimization.
8. **Use a staged deployment.** Local/parser fixtures -> migration review -> staging with synthetic/consented data -> shadow simulation -> airline pilot -> tenant-by-tenant rollout. Establish per-tenant quotas, metrics, backups, privacy retention and rollback procedures.

### Estimated infrastructure and routing API costs

These are planning estimates, not a quote. Actual Hetzner VM type/current utilization, route provider, matrix size/cache behavior, traffic requirement and production volume have not been measured in this assessment.

- **Google Route Optimization API:** Fleet Routing is the relevant SKU for requests with two or more vehicles. It bills per shipment unit, so each optimization draft/retry may add billable units. The current global list shows 1,000 no-cost units and $30/1,000 at the first paid tier. For illustration only, 50 shipment units per daily solve × 22 workdays = 1,100 units (about $3 above the 1,000 cap); 10 such solves per day would be about 11,000 units (about $300 above the cap), before tier changes/tax. Verify the exact Google billing account, currency, current price and what the request counts as a shipment before enabling.
- **OR-Tools fallback:** no per-solve solver-vendor fee, but it needs worker compute and engineering/operations. Use the current Hetzner host only if measured API/gateway headroom is adequate; otherwise profile an isolated worker. Hetzner’s [current Germany/Finland Cloud price list](https://docs.hetzner.com/general/infrastructure-and-availability/price-adjustment/) lists CX23 at €5.49/month and CPX22 at €19.49/month before VAT and add-ons; these are price points, not a capacity recommendation.
- **Basic road matrix with Google Routes Essentials:** first 10,000 matrix elements/month have a no-cost cap; the [current global price list](https://developers.google.com/maps/billing-and-pricing/pricing) shows $5 per 1,000 elements through the first paid tier. Illustrative monthly use: 25,000 elements -> about $75 (15,000 billable); 100,000 -> about $450 (90,000 billable). Matrix elements = origins × destinations, so cache and sparse/nearby candidate matrices matter more than raw request count.
- **Traffic-aware matrix:** Google classifies traffic-aware matrix use as Pro; free cap and paid rate differ (the [current list](https://developers.google.com/maps/billing-and-pricing/pricing) shows 5,000 free and $10/1,000 at the first tier). At 25,000 Pro elements/month this is roughly $200 after the 5,000 cap. Confirm exact route modifier/SKU and Pakistan account billing before rollout.
- **Point-to-point route rendering/ETAs:** Compute Routes Essentials has its own 10,000 monthly no-cost cap and then $5/1,000 at the first tier. Estimate it separately from matrix elements and map loads.
- **Google Routes API:** use separately only when an extra route matrix/route geometry call is needed for validation or map display. It is billed separately from Route Optimization; meter both products and confirm display terms for the selected map.
- **Self-hosted routing:** no per-element API bill, but compute, map-data storage/update, monitoring, traffic-data licensing and operations become the cost. Do not run a public demo endpoint or public Nominatim for production home coordinates.
- **Maps:** existing Leaflet/OSM display is separate from route matrix billing. A Google Maps SDK or paid map tiles would add separate usage and terms; do not assume it is needed for this module.

Put hard quota limits and budget alerts on provider credentials, track billable matrix elements by organization and plan run, and report cache hit rate, optimization run count and route freshness. Pricing reviewed 14 December 2026; verify official pricing again before selecting a contract.

## 14. Architecture decision summary

| Decision | Recommendation |
|---|---|
| Product boundary | Optional airline vertical; no replacement of Trackvee fleet product. |
| Backend boundary | Existing NestJS API owns auth, tenancy, persistence and publication; add a durable asynchronous worker. |
| Optimization engine | Pilot Google Route Optimization API; validate hard rules in Trackvee; OR-Tools fallback only if required; human-approved publishing. |
| Road network | Server-side provider abstraction; choose Google Routes, a commercial provider, or self-hosted engine only after Lahore coverage, traffic, privacy, cost and terms review. |
| Planning versus actuals | New immutable plan/revision/task model; existing `crew_trips` plus telemetry remain actual execution evidence. |
| Tenant/security | Mandatory tenant key on every new record/query; fix existing bulk trip deletion and audit adjacent airline endpoints before onboarding. |
| Data protection | Isolate residential locations and access; minimize vendor/solver payloads; encrypt, audit and retain only as needed. |
| Rollout | Import preview -> manual dispatch -> shadow solver -> approved optimization -> OCC revisions -> reconciliation/reporting -> limited pilot. |

## Source files reviewed

- Trackvee guidance/state: `CURRENT_STATE.md`, `KNOWN_ISSUES.md`, `PROJECT.md`, `DECISIONS.md`, `docs/CONTEXT_MAP.md`, `docs/FEATURE_MATRIX.md`, `docs/patterns/map.md`, `docs/patterns/device-inventory.md`, `docs/patterns/mobile.md`.
- Existing airline implementation: `apps/api/src/airlines/airlines.controller.ts`, `airlines.service.ts`, airline entities/DTOs, `apps/api/src/internal-role-permissions/internal-role-permission.interceptor.ts`, `apps/admin/src/pages/AirlinesPage.tsx`.
- Existing schema: migrations `043`–`054` listed in `apps/api/migrations/`.
- User-provided samples: Duty Sheet 14-12-2026.pdf and crew-lahore-2026-12-14.csv. Sample content was inspected for structure/data quality only; personal names, phone numbers and coordinate values are intentionally omitted here.
