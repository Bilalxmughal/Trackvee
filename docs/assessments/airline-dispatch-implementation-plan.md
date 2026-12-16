# Airline Crew Dispatch — Phased Implementation Plan

**Status:** Phases 1–3 are deployed. Phase 3 includes immutable base-rule versions, assigned-vehicle capacity profiles, driver roster/rest settings, driver and vehicle availability windows with overlap checks, and approval-gated ad-hoc vehicle requests. Migrations 068–069 are deployed; migration 069 was applied by GitHub Actions run `49628265802`. Airline-user runtime confirmation remains. Crew residential coordinates remain protected.
**Date:** 15 December 2026
**Deployment constraint:** Do not push. Any implementation phase is to be committed locally only until the user explicitly asks to push/deploy.

## Product and design boundary

Add an optional airline crew transport and dispatch vertical to Trackvee. Preserve fleet tracking, current customer data, existing airline scan/check-in/check-out, permissions and integrations. Use the existing airline area in Admin; do not create a separate replacement fleet product.

The following mockups are the required visual reference, not implemented screens:

- [Dispatch plan and live map layout](assets/airline-dispatch-plan-mockup-v1.png)
- [Generated plan review after Create Plan](assets/airline-dispatch-generated-plan-mockup-v1.png)

Follow the same Clean Light look, Trackvee red, expanded Airlines navigation on the left, operational plan content on the left side of the page, and map on the right. The dispatch screen also needs a left plan list and a live map of that account's authorized vehicles. Selecting a plan/vehicle/stop filters and highlights the related movements; the map distinguishes planned stops/routes from actual live tracker locations. Do not copy the mockup's sample identities or times into production data.

## Agreed functional requirements

### Airline and crew data

- Keep vehicle assignment in the existing **Airlines > Vehicle** page and use the current vehicle/client organization relationship. Do not create a second vehicle inventory for dispatch.
- Keep crew management in the existing **Airlines > Crew** page and preserve its current flows. Replace the generated crew-facing/display identifier with the airline's existing Crew ID entered manually or imported in bulk. Keep the UUID as Trackvee's internal record key.
- The airline-issued Crew ID must match the identifier printed in the duty sheet. Use exact ID matching within the airline; names alone are not a reliable key. Enforce uniqueness by `(airline_id, crew_id)` and preserve the ID after trips have been imported.
- Update the existing Crew page and CSV import/export. Include Crew ID as a separate field/column alongside Crew Name, Designation and Location. Import should report missing IDs, duplicate IDs, invalid/missing coordinates and unresolved rows. Do not fuzzy-match by name or silently merge.
- The supplied coordinate CSV currently has no Crew ID. It must gain a Crew ID column or be accompanied by an approved ID-to-location crosswalk before coordinates can safely join to crew. Invalid `(0,0)` coordinates remain unresolved.
- Protect exact home coordinates with restricted APIs, role grants, audit and retention rules. Crew names and IDs can be listed for dispatch; residential points are visible only to explicitly authorized dispatch roles.
- Maintain an airline-scoped **Airlines > Flights** catalog with one record per flight number, operating base, and the city derived from that base (LHE/Lahore, ISB/Islamabad, KHI/Karachi). Match duty-sheet sectors by exact normalized flight number; apply that base to the sector and its sequence-linked crew rows. Do not infer a base from From/To. Unmatched flight numbers go to Needs review.
- After upload, expose LHE, ISB, KHI and Needs review filters so operators can review each city's imported sector and assigned crew rows separately. Future optimization must create one independent candidate per operating base and must not duplicate a multi-sector crew duty across plans without an explicit cross-base handling rule.

### Duty-sheet import and operational time

- Upload a duty sheet, parse it into a reviewable draft, and let the operator correct/approve extracted flight sectors and crew assignments before creating a plan.
- Preserve import source, page/row lineage, parser version, source file hash and prior imports. Reimporting the same document must be idempotent.
- Support flight sectors, multi-sector duties, overnight/operational dates, standby and deadhead/deadhead-transport rows. Do not flatten all source rows into separate independent rides.
- Store normalized event instants in UTC and operational date/base timezone separately, retaining source local and UTC values for audit.
- Airport reporting deadline default: local ETD minus 90 minutes. Arrival pickup target default: local ETA plus 45 minutes. Rules are configurable and effective-dated by airline/base/airport.
- Add airport locations and operational rules inside the existing client settings flow, not a separate settings silo.

### Routing, fleet and scheduling

- Prefer evaluating **Google Route Optimization API** as the optimization engine because the customer has Google billing and wants road-aware vehicle/task assignment. Use server-side Google route data; keep Trackvee responsible for tenant scope, business rules, validation, persistence, publication and audit.
- Google optimization must be tested against the real airline constraints: nine initial vehicles, vehicle/driver availability, seat and luggage capacities, crew-sharing rules, time windows, route feasibility, ad-hoc vehicles and multi-stop chaining. If a required hard rule cannot be represented or reliably enforced, validate it in Trackvee and consider OR-Tools as the solver fallback.
- An optimization result is a **candidate** only. An authorized dispatcher reviews and publishes it. Optimizer/API errors, stale input or infeasible assignments leave the current published plan unchanged.
- An ad-hoc vehicle can be added when the configured fleet cannot cover a task. It needs an availability interval, capacity/luggage limits, driver, vendor/cost details and approval before dispatch.
- Vehicle chaining should support deadhead, crew pickup, airport drop-off, return to base, next pickup and repositioning. Avoid unnecessary returns to an airport/base when the next task is feasible.
- Crew-location waiting time and travel buffer are Admin-configurable inputs to time calculation. They are **not columns** in the plan table. Show Travel Time, and calculate block start/end using the route estimate plus configured buffer and stop/wait rules. Prevent double-counting a buffer in both route duration and final deadline check.
- FO/CP clubbing is a configurable airline rule: On allows compatible FO/CP crew to share a ride; Off keeps them separate. Do not assume role compatibility from the solver; validate it in Trackvee as a hard constraint.

### Plan table and decisions

Use this exact visible column order (Trip ID has no `#` prefix; Crew ID is a separate column; Travel Time follows Trip End Time):

`Trip ID | Base | Flight No. | Block Type | Trip Start Time | Trip End Time | Travel Time | Crew ID | Crew | Crew Count | Vehicle | Status`

- One Trip ID groups the related blocks. Each block is a separate row, ordered by time.
- For a crew-sharing block, show IDs separately from names, e.g. Crew ID `C102, C118`; Crew `Bilal Mughal, Ali Raza`; Crew Count `2`.
- Deadhead appears before pickup; drop-off follows pickup; return/next-leg follows drop-off. Deadhead and empty return rows can show linked crew IDs/names for context but Crew Count remains `0`. Label that field/context so it cannot be mistaken for passengers onboard.
- Only show configured travel duration in Travel Time. Do not display Buffer or Waiting columns.
- Every block shows its own planned start and end. When actuals exist, show them separately from planned times.
- Follow means accept/use the current assignment. No Follow requires a reason and opens the permitted change flow: crew add/change, vehicle change or flight change. Validate affected future blocks again and create a new plan revision. Completed blocks cannot be modified by re-optimization.

### Plan list and map

- Keep a Dispatch page with all plans in a left list/pane and a right live map. Plan list includes operational date, base, version, status and assignment/exception counts.
- The map shows all live vehicles within the signed-in account's authorized vehicle scope, with last GPS/update freshness and status. A selected plan overlays planned routes and pickup/drop-off markers; distinguish planned position from actual tracker position.
- Pickup/drop-off markers show a location symbol and a concise label: crew name, stop status and scheduled time. Example: `Bilal Mughal · Pickup · 08:15 · Planned`.
- Map status should include Planned, En route, Arrived, Picked up, Dropped off, Delayed, Exception and GPS stale/unavailable as appropriate. Never imply a stale tracker position is live.
- Selecting a plan row, vehicle or stop highlights/zooms the corresponding route/location. Keep route colors and marker states consistent with the mockups and existing Trackvee map patterns.

### OCC changes, actuals and reporting

- Published plans are immutable versions. OCC flight/crew/vehicle changes create a new revision with actor, timestamp, reason, affected assignments and before/after reference.
- Re-optimize only unstarted future work. Completed movements remain unchanged. In-progress movement changes need a recorded operational handoff/override.
- Link existing scan/check-in/check-out and historical device assignments/GPS to execution records. Track original planned, optimized, revised and GPS actual KM separately, with GPS confidence/gaps.
- Daily/monthly reports must support calendar date and operational date, airline/client and vendor, planned/revised/GPS actual km, time, deadhead/reposition, delays, exceptions and audit lineage. A shared vehicle movement's distance must not be multiplied by its crew count.

## Delivery phases

### Phase 0 — Security and rule lock (gate before crew location ingestion)

The current findings, local fixes and remaining decisions are tracked in [Phase 0 readiness](airline-dispatch-phase-0-readiness.md).

1. Fix the existing `DELETE /airlines/trips/bulk` tenant-scope issue and review adjacent airline read/write service methods.
2. Define airline customer vs transport-vendor ownership and mandatory tenant relationships.
3. Confirm airline-issued Crew ID format and airline-scoped uniqueness; determine whether current crew records have source IDs for backfill and how the coordinate CSV is cross-walked.
4. Confirm whether ETA+45 is pickup dispatch time or crew-ready time; confirm wait-time meaning (vehicle dwell at pickup vs maximum permitted wait).
5. Confirm base-specific rules, FO/CP pairing scope, capacity/luggage inputs, driver availability/rest rules and ad-hoc approval/cost policy.
6. Enable Route Optimization API in Google Cloud and create server-only OAuth/service credentials; configure budget limits. Never commit or chat-paste credentials; do not reuse a mobile-restricted Android Maps key.

**Exit gate:** threat model, tenant model, field definitions, rule examples and one approved sample duty/crew crosswalk. No unapproved home coordinates enter a plan.

### Phase 1 — Existing Crew page, airline Crew ID, import/export

- Add airline Crew ID to the crew schema through a numbered SQL migration; keep UUID as the internal record key and TypeORM synchronization disabled.
- Backfill only from airline-authoritative IDs. Do not invent IDs or infer them from names. Preserve existing Airlines > Crew page and its flows.
- Update API DTO validation, tenant-safe lookups, Crew UI table/form/search, CSV template/help/errors, import preview and export.
- Resolve existing crew and coordinate rows by exact `(airline_id, crew_id)`. Keep missing/duplicate IDs in a review queue.

**Acceptance:** IDs persist through CRUD and exports; valid import is repeatable; duplicate/missing IDs and `(0,0)` locations are rejected or held for review; cross-tenant ID cannot read/update another airline's crew; existing NFC and trip history still work.

### Phase 2 — Duty-sheet import and time normalization

- Implemented locally: private upload outside the public web root, upload ledger, restart-recoverable database-backed parse queue, parser version/hash, page/row provenance, draft rows, row corrections, exact Crew ID match validation and explicit approval. The source PDF is not served from a public path.
- The supplied five-page PDF parses into 56 flight sectors, 151 crew assignment rows, 56 standby crew rows and two DHD/DHT section rows. The flight sheet does not identify base reliably; base and missing duty sequence remain mandatory operator confirmations. The two movement rows remain unclassified because the source presents DHD/DHT together without a reliably extracted per-row label.
- Flight rows retain UTC source times, local source times, operational date and normalized UTC instants with rollover. Phone, gender, full page text and residential coordinates are excluded from normalized draft fields. Unmatched IDs and name differences stay visible.
- Re-uploading identical bytes returns the prior import. Import approval validates the draft only; it does not run optimization, create/publish a plan or alter crew locations.
- Migration 067 is deployed. Live API/Admin verification and validation of additional airline PDF layouts remain pending before production use.

**Acceptance:** supplied-style 5-page sheet yields previewable normalized sectors; parser output never auto-publishes; invalid/repeated/ambiguous rows remain visible; retry creates no duplicate duties; source file is tenant-private.

### Phase 3 — Rule settings and resource readiness

- Implemented: immutable effective-dated LHE/ISB/KHI rule versions for timezone, reporting/pickup offsets, crew wait, travel buffer and FO/CP sharing; capacity/luggage/max-crew/crew-sharing profiles for the airline's existing assigned vehicles; scoped driver roster and rest settings; dated driver/vehicle availability and unavailability reasons; overlap and rest-gap validation; and ad-hoc vehicle requests with required supplier, registration, capacity, driver contact, time window and reason. Requests require one-time internal approval or rejection with actor/time/reason recorded.
- Migrations 068–069 are deployed. Migration 069 adds the driver, resource-window and ad-hoc request schema.
- No dispatch plan is created in Phase 3. Google routing/optimization is Phase 4; the plan list, Follow/No Follow review and live map is Phase 5.
- FO/CP sharing is explicit: On allows grouping subject to capacity and route rules; Off keeps FO and CP in separate rides.

**Acceptance:** rule changes are immutable and selected by effective date; availability inputs are stored as exact instants; driver rest and overlap conflicts are rejected; ad-hoc capacity/driver data is mandatory and requests cannot be approved without reviewer attribution; FO/CP On/Off behavior is explicit.

### Phase 4 — Google routing and optimization feasibility

- Implement server-side Google Route Optimization integration and provider adapter; use OAuth secret from Hetzner environment, bounded timeouts, retries, idempotency, quota and spend metrics.
- Convert crew pickup/dropoff jobs, vehicle capacities, driver windows, waiting service time, buffers and compatibility into an optimization request.
- Partition a reviewed operational date into independent base requests using the accepted Flights catalog/base rules. Do not mix LHE, ISB and KHI vehicle pools; flag cross-base multi-sector crew work for dispatcher review.
- Validate all hard constraints again in the API after response. Show skipped/unassigned tasks and infeasibility explanations; never relax hard rules silently.
- Add provider contract/coverage/latency/cost testing for Lahore and route geometry/display terms. If optimizer limits are discovered, benchmark OR-Tools fallback using Google route matrix inputs.

**Acceptance:** integration tests use mocked Google responses; sandbox requests prove real input/output for a redacted duty; wrong credentials, quota exhaustion and provider timeout do not publish or corrupt plans; spend is metered per tenant and solve.

### Phase 5 — Dispatch plan UI and plan table

- Implement dispatch plan list and selected-plan detail, matching the two committed mockups.
- Build vehicle-grouped movement blocks and exact table column order.
- Add Follow/No Follow decision flow, reasons, crew/vehicle/flight change actions, map highlighting, exception list and draft save.
- Show planned route and live authorized vehicle locations on the right-side map; label crew pickup/drop-off with status and scheduled time.

**Acceptance:** table has no `#` before Trip ID; Crew ID and Crew names are separate columns; Travel Time follows Trip End; no Buffer/Waiting columns; deadhead precedes pickup; return follows drop-off; empty deadhead/return Crew Count is zero; map distinguishes plan from live GPS; role and tenant tests block unauthorized crew/home location/vehicle data.

### Phase 6 — Immutable publish and OCC revision

- Add append-only plan versions, atomic publish, source version check, stale-candidate rejection and audited OCC changes.
- No Follow creates a revision and revalidates impacted future assignments. Freeze completed and in-progress movements except an explicit handoff.

**Acceptance:** concurrent change makes an optimization candidate stale; repeat publish is idempotent; prior published versions remain viewable; completed movement values never change after reoptimization.

### Phase 7 — Live operation, reconciliation and reports

- Link existing NFC/scan execution and tracker telemetry to plan movements.
- Show live/stale GPS status and planned vs actual timestamps and KM confidence.
- Implement daily/monthly airline/client/vendor reports and controlled CSV export; define shared-trip billing attribution before totals are published.
- Add historical simulation/utilization after roster and telemetry quality is sufficient.

**Acceptance:** data gaps are labeled, not fabricated; passenger count does not multiply movement KM; all exports are tenant/permission filtered; calendar and operational date filters reconcile overnight duties.

### Phase 8 — Controlled pilot and scale gate

- Start with one airline/base and the nine configured vehicles, shadow/manual fallback, dispatcher training and measured budgets.
- Track unassigned-task rate, late risk, deadhead ratio, vehicle utilization, dispatcher edits, route-provider spend/latency, solver failure and GPS confidence.
- Enable the module per tenant only after operations signs off. Add servers/worker capacity only from measured CPU, memory, queue delay and API latency.

## Architecture, migrations and verification safeguards

- Keep the existing NestJS API as auth/tenant/transaction authority; use a durable DB-backed job/outbox for parsing and optimization. Solver calls must not block HTTP requests.
- Add schema only through immutable numbered SQL migrations; use `pnpm --filter @yotrack/api db:migrate`, never TypeORM `synchronize`.
- Add granular internal airline-dispatch permissions for view, import, private location, optimize, publish, revise and export. UI hiding alone is not authorization.
- Regression coverage must include cross-tenant access, employee ID uniqueness/import, duplicate/replay/idempotency, UTC/local rollover, shared capacity, FO/CP pairing, driver and ad-hoc availability, route API failure, stale plan versions, follow/no-follow, frozen completed movements, map marker freshness and reports.
- API changes require workspace types/API builds and API tests before migration/restart. Admin changes need Admin build. A typecheck alone does not confirm map/dispatch visual acceptance; use browser visual QA and sample-device check only where relevant.

## Deployment and commit plan (do not push)

- Commit each coherent phase locally with only its intended files staged. Do not stage or alter the user's unrelated working-tree changes.
- Current production API deployment is GitHub Actions `deploy.yml` on pushes to `main` (or an explicit workflow dispatch); it installs, builds shared types/API, runs API tests, applies pending migrations, runtime-loads the compiled module, restarts `trackvee-api`, and checks the local API response. Admin/Portal auto-deploy through Vercel when their changes reach their configured main branch. A local commit that is not pushed is **not on Hetzner**.
- Therefore there are **no server commands to run for this plan-only commit**. When a future implementation commit is approved for push, the workflow should run automatically. If manual recovery is needed after that code is on `main`, follow `docs/DEPLOYMENT.md`; do not manually run a migration and then also allow the workflow to apply it.

## Remaining business decisions before Phase 0 can close

1. Is `(airline, Crew ID)` the final uniqueness rule, and are source IDs available for all active crew to replace the current generated crew-facing ID?
2. Will the coordinate CSV be amended to include Crew ID, or will airline operations provide an approved mapping file?
3. Does “waiting at crew location” mean fixed dwell time, maximum wait/no-show threshold, or both? Recommendation: configure planned dwell and maximum wait/no-show threshold separately.
4. Does ETA+45 mean vehicle dispatch/pickup target or the crew-ready pickup time?
5. Are LHE/ISB/KHI each separate operational bases with their own vehicle pools, local rule profiles and daily plan IDs?
6. Which roles can reveal exact residential locations, publish a plan, approve an ad-hoc vehicle and export client/vendor reports?
