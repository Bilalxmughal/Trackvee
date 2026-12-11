# Users and Permissions Pattern

## Authentication separation

- Portal accepts only `client_owner`, `client_super_admin`, `client_admin`, `client_user`.
- Admin accepts only internal staff roles.
- Wrong-role login and normal authentication failure both show `Invalid email or password`.
- A stored token for the wrong surface is cleared silently.

## Super Admin Client Portal support session

- “Login as this user” is a support view, not remote-control software: it opens a separate Client Portal tab and cannot view the user's screen, video, or device activity.
- Only Super Admin can request the short-lived (2-hour) impersonation token; API rejects inactive targets and non-client roles. The token subject and all portal/API permission checks remain the target user, with normal organization scoping.
- Keep the Admin tab's token untouched. Transfer the token only through `postMessage` after checking exact configured origins and the expected popup/opener window; never put it in a URL or persistent browser storage.
- The Portal stores the support token in the popup's `sessionStorage`, prioritizes it over any regular portal token, and disables refresh-token fallback. Exit view clears that temporary token and closes the support tab; it must not clear or replace Admin's session.
- Keep a clear, flat support-session banner visible in the Portal with the target user/client and an Exit view action. Do not imply that this grants TeamViewer-like screen control.

## Portal user form

Tabs: Profile, Vehicles, Permissions.

- Profile: Role, First/Last Name, Email, Password with visibility control, Active/Inactive.
- Vehicles: all/specific selection, group-aware vehicle list, plate display.
- Permissions: modules limited to what the editing user can grant; View/Add/Edit/Delete table; enabling write automatically enables View.
- The logged-in user cannot change their own role or delete themselves.
- Fixed owner access is not editable.

Per-user access uses `GET /org-permissions/:userId` and `PUT /org-permissions/:userId`; vehicle IDs are stored in the same permission record.

When saving a client-managed user and their access together, include `permissions` in the same `POST /users` or `PATCH /users/:id` payload. The API validates the grant as `add` or `edit` and persists it with the user operation; do not follow a successful profile write with a separately gated permissions request. Internal staff must use the separate `/org-permissions` endpoints and require `client-users.permissions.view/edit`.

## Mobile organization users

- The More > Users screen is available only with effective `users.view`; create, edit, and delete actions require their matching `users` action.
- User management is limited to the caller's organization and strictly lower roles. A user can update their own profile but cannot change their own role, permissions, active state, or delete themselves. `client_owner` is fixed and cannot be managed.
- The editor has Profile, Vehicles, and Permissions sections. Vehicle choices come from `/users/vehicle-access-options`, are limited to the caller's vehicle scope, and retain searchable, collapsible group selection. `vehicleIds: null` means all organization vehicles; `[]` means none.
- Permission templates are bounded by the caller's own effective grants. Custom module actions are enforced by the API as well as the UI; granting Add/Edit/Delete also grants View. Users, Reports, and Driver Behavior overrides inherit role defaults when their per-user columns are `NULL`.
- The authenticated user payload includes `organizationType`; B2C Individual organizations have one primary login stored as `client_user`, use the separate `client_user_b2c` profile, and do not support additional client-managed users. Keep B2B primary logins as fixed `client_owner` accounts. Admin manages the B2C user's individual overrides from Client Users > that account's permissions action. Overrides are tri-state per catalog action: absent/inherit follows the B2C role profile, `true` allows, and `false` denies. `feature_overrides` takes precedence over legacy columns for B2C; an explicit View denial also blocks the page's other actions. Apply migration `063_b2c_individual_single_login.sql` to existing B2C primary logins; it revokes their old sessions. Migration `065_b2c_user_feature_overrides.sql` preserves current B2C access while adding overrides for the full portal permission catalog.
- `/users/org-users`, `/users/vehicle-access-options`, user CRUD, and `/org-permissions/:userId` derive organization scope from the authenticated client. Never trust a submitted organization ID or allow grants outside the caller's vehicle/action scope.
- Migration `027_extended_user_permissions.sql` adds nullable per-user Driver Behavior, Reports, and Users grants and backfills missing Reports:view role defaults. Apply it before deploying the updated API.

## Role-level portal gating

Flow: admin role configuration -> `role_portal_permissions` -> portal permission context -> `canDo(feature, action)` -> UI visibility/action guard.

Topbar feature mapping:

- alerts -> `alerts`
- geofences -> `geofences`
- pois -> `pois`
- behavior -> `driver-behavior`
- reports -> `reports`
- users -> `users`

Every new client-facing page/feature must be configured for both B2B and B2C role profiles; update the shared `CLIENT_PORTAL_PERMISSION_CATALOG`, defaults, role-access controls, portal navigation/action guards, and backend enforcement together. Do not assume B2B grants cover B2C. B2C `client_user` accounts use the separate `client_user_b2c` role-permission map selected from the authenticated organization type. The catalog includes core pages, Vehicle Groups, Device Health, operational panels, Live Sharing, Command Center, Saved Reports and Scheduled Reports; report export, saved-report actions and schedule actions are separately configurable. A write grant also carries View only where the feature supports View. Per-user overrides remain limited to Dashboard, Live Map, Vehicles, Alerts, Geofences, POIs, Driver Behavior, Maintenance, Reports, and Users. Dashboard/Map per-user overrides require migration `033_core_user_permissions.sql`.

For Share Links, Admin creates the link under the organization attached to the selected vehicle's tracker because internal staff accounts do not have a client `organizationId`. Client Portal and Mobile must use the authenticated organization and only a tracker returned by that user's tenant/vehicle-scoped device access.

## Internal Admin role gating

- Admin page and feature grants use `INTERNAL_PERMISSION_CATALOG` from `packages/types/src/admin-permissions.ts`; internal grants are stored separately in `internal_role_permissions` and never share the client `role_portal_permissions` table.
- Super Admin always has full access and its Role Access row is locked. Admin starts with full access, but only Super Admin may change its grants. Admin cannot change its own grants; saved Admin grants must be enforced by UI and API without a role bypass. Super Admin user accounts remain protected from edit, delete, role assignment, and force sign-out.
- Internal staff receive only their own effective grant map from `GET /role-internal-permissions`; Admin and Super Admin can read all role maps and update mutable roles. API requests are checked against the permission catalog by the global internal-role interceptor. Client portal requests continue through their existing tenant and role permission checks.
- When adding a page, nested page, or feature action, update the shared catalog, its default grants where needed, route/navigation/action visibility, and the API path-to-permission mapping together. Granting a write action also grants View for catalog entries that support View.
- Route `/users` API actions for internal staff by the target account type: client roles use `client-users` grants, internal staff roles use `users` grants. Keep `org-permissions` GET on `client-users.permissions.view` and writes on `.edit`; never show its UI or issue requests without the matching grant.
- Apply `055_internal_role_permissions.sql` before deploying the API. Build and source checks do not establish that production has the migration or enforcement.
- Keep permission-matrix column headers sticky within the matrix scroll container so action labels remain visible while reviewing long role definitions. Apply the same behavior to internal roles, client portal roles, and their topbar-feature tables.

## Primary sources

- `apps/admin/src/config/roles.ts`
- `apps/admin/src/pages/RoleAccessPage.tsx`
- `apps/portal/src/contexts/PortalPermsContext.tsx`
- `apps/portal/src/components/UsersModal.tsx`
- `apps/mobile/app/users.tsx`
- `apps/api/src/users/users.controller.ts`
- `apps/api/src/org-permissions/client-feature-access.ts`
