ALTER TABLE org_user_permissions
  ADD COLUMN IF NOT EXISTS feature_overrides JSONB;

-- Preserve existing B2C per-user permissions as explicit action overrides.
-- Null actions continue to inherit from the B2C Individual role profile.
UPDATE org_user_permissions p
SET feature_overrides = jsonb_build_object(
  'dashboard', jsonb_strip_nulls(jsonb_build_object('view', p.dashboard_view)),
  'map', jsonb_strip_nulls(jsonb_build_object('view', p.map_view)),
  'vehicles', jsonb_strip_nulls(jsonb_build_object('view', p.vehicles_view, 'add', p.vehicles_add, 'edit', p.vehicles_edit, 'delete', p.vehicles_delete)),
  'alerts', jsonb_strip_nulls(jsonb_build_object('view', p.alerts_view, 'add', p.alerts_add, 'edit', p.alerts_edit, 'delete', p.alerts_delete)),
  'geofences', jsonb_strip_nulls(jsonb_build_object('view', p.geofences_view, 'add', p.geofences_add, 'edit', p.geofences_edit, 'delete', p.geofences_delete)),
  'pois', jsonb_strip_nulls(jsonb_build_object('view', p.pois_view, 'add', p.pois_add, 'edit', p.pois_edit, 'delete', p.pois_delete)),
  'driver-behavior', jsonb_strip_nulls(jsonb_build_object('view', p.driver_behavior_view, 'edit', p.driver_behavior_edit)),
  'reports', jsonb_strip_nulls(jsonb_build_object('view', p.reports_view)),
  'users', jsonb_strip_nulls(jsonb_build_object('view', p.users_view, 'add', p.users_add, 'edit', p.users_edit, 'delete', p.users_delete)),
  'maintenance', jsonb_strip_nulls(jsonb_build_object('view', p.maintenance_view, 'add', p.maintenance_add, 'edit', p.maintenance_edit, 'delete', p.maintenance_delete))
)
FROM users u
JOIN organizations o ON o.id = u.organization_id
WHERE p.user_id = u.id AND p.org_id = o.id AND o.type = 'b2c' AND u.role = 'client_user'
  AND p.feature_overrides IS NULL;
