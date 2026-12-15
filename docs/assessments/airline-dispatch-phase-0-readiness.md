# Airline Dispatch Phase 0 — Readiness and Security Gate

**Status:** Phase 0 closed by user direction on 15 December 2026. Security changes remain local, not pushed or deployed. Google routing feasibility and an ID-bearing crew-location crosswalk remain prerequisites before using residential coordinates or running optimization.

## Completed in this phase

- Confirmed and closed an existing access gap in airline bulk trip deletion: client JWT roles can no longer invoke the internal Admin delete action. The request now uses a validated DTO with a nonempty, unique, bounded list of UUIDs. The existing internal role permission catalog remains the authorization path for staff.
- A client can assign an airline vehicle only when the vehicle belongs to the authenticated client's organization. The airline itself was already checked through `getAirline`; the vehicle lookup is now checked too.
- Clients without an organization cannot create a tenantless airline/airport or list all airports through the missing-organization path.
- Added focused regression coverage for the denied paths and a permitted same-tenant vehicle assignment. Preserve this rule for every future airline bulk action and resource reference: derive tenant from the signed-in account, check both sides of a relationship, and fail closed if tenant identity is missing.
- The existing `/airlines` management and trip-read APIs are now restricted to internal staff because there is no Portal/Mobile airline permission catalog or client UI consumer yet. The vehicle scanner login remains public and the explicitly marked vehicle-session routes still work. Add client dispatch routes only with explicit B2B/B2C grants, API checks, and home-coordinate protection.
- The API regression suite now covers internal/client access and scanner-session pass-through; build and all 81 API tests pass locally.

## Proposed data ownership contract — requires business confirmation

- Every new dispatch import, duty, crew assignment, task, resource reservation, plan version, movement and report fact will have a non-null Trackvee `organization_id` owner.
- Recommended model: the airline/client Trackvee organization owns the plan and its crew locations; transport vendors are explicit service-provider references. Never infer ownership from nullable legacy `airlines.organization_id` or a submitted organization ID.
- If operations instead needs a vendor-owned account, choose that before the first migration; ownership must be consistent across API, database constraints, reports and roles.
- Exact residential coordinates are restricted dispatch data. Generic crew listings, export, logs and solver diagnostics should not expose them. Plan/map access must be explicitly permission-gated.

## Confirmed existing-page and identity flow

- Continue assigning airline vehicles in the existing **Airlines > Vehicle** page with the current Trackvee vehicle/client organization relationship.
- Continue managing crew in the existing **Airlines > Crew** page. The airline supplies the operational Crew ID manually or by bulk upload; the duty sheet uses the same ID for matching.
- Replace the current generated crew-facing identifier with the airline-supplied Crew ID in that existing page and its CSV import/export. Preserve the UUID as Trackvee's internal database key. Do not generate the operational ID or match only by crew name.
- Add airport locations and other dispatch settings to the existing client settings flow.

## Proposed identity and time rules — requires business confirmation

- Crew ID is a stable airline-issued string unique within an airline. Trim surrounding whitespace, preserve leading zeroes and original identifier text. Do not match on display name or assign an invented ID to legacy crew. Verify that every active crew has a source ID for backfill.
- The supplied home-coordinate CSV has names and coordinates but no Crew ID. Obtain an updated ID-bearing CSV or an airline-approved ID mapping file. Invalid `(0,0)` points stay unresolved.
- Airport reporting deadline is local ETD minus 90 minutes. Crew pickup time is calculated backwards using route time, configured travel buffer and pickup dwell/wait.
- Recommended interpretation of ETA plus 45 minutes: crew is ready for vehicle pickup then. Confirm whether this is instead vehicle dispatch time.
- Recommended waiting configuration: planned pickup dwell and maximum wait/no-show threshold are separate values, by airline/base with effective dates. The plan table displays Travel Time and start/end; buffer/wait settings stay in Admin configuration.
- FO/CP clubbing defaults to a configurable hard compatibility rule, effective by airline/base. On permits clubbing; Off forbids it. Capacity and luggage restrictions still apply.

## Google optimization readiness — remaining work

- Confirm which Google Cloud project and billing account will own server routing calls. Enable Route Optimization API for that project and verify Lahore routing quality with non-sensitive sample coordinates.
- Create a server-side service identity/OAuth credential with least privilege. Store it on Hetzner, not in the repository, mobile bundle or chat. The Android Maps API key is a separate client credential.
- Set request quotas/budget alerts and meter shipment units per optimization run. A plan draft remains a candidate; Trackvee validates every hard rule and the dispatcher publishes it.
- Confirm provider terms and retention for crew home coordinates before submitting residential points to Google. Use the protected routing adapter and avoid coordinates in URLs/logs.

## Phase 0 exit gate

1. The security changes are merged into an approved deployment and verified against a tenant-crossing regression case. Current local code is not pushed or deployed.
2. The four business choices above are confirmed: plan owner, waiting semantics, ETA+45 semantics and Crew ID coordinate mapping source.
3. Google server credentials/API access and a usage budget are configured and a redacted Lahore feasibility request succeeds.
4. Airline privacy/access roles for residential coordinates and dispatch publish/revise/report actions are agreed.

Until these gates close, Phase 1 can prepare schema and UI locally, but no real home-coordinate dataset should be loaded into the dispatch planner.
