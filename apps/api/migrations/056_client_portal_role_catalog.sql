-- Complete the portal role catalog without overwriting intentional existing grants.
-- The B2C profile is a configuration key, not a users.role enum value.
INSERT INTO role_portal_permissions (role, permissions)
VALUES ('client_user_b2c', '{"dashboard":["view"],"map":["view"],"vehicles":["view"],"device-health":["view"],"alerts":["view"],"share-links":["view"]}'::jsonb)
ON CONFLICT (role) DO NOTHING;

UPDATE role_portal_permissions
SET permissions = permissions
  || CASE WHEN permissions ? 'device-health' THEN '{}'::jsonb ELSE '{"device-health":["view"]}'::jsonb END
  || CASE
       WHEN permissions ? 'share-links' THEN '{}'::jsonb
       WHEN role IN ('client_owner', 'client_super_admin') THEN '{"share-links":["view","add","edit","delete"]}'::jsonb
       ELSE '{"share-links":["view"]}'::jsonb
     END
  || CASE
       WHEN permissions ? 'engine_cut' THEN '{}'::jsonb
       WHEN role IN ('client_owner', 'client_super_admin') THEN '{"engine_cut":["execute"]}'::jsonb
       ELSE '{}'::jsonb
     END
WHERE role IN ('client_owner', 'client_super_admin', 'client_admin', 'client_user', 'client_user_b2c');

-- Split report storage and delivery actions out of the former reports.view grant.
-- Preserve explicit empty/denied Reports entries and any saved subfeature grants.
UPDATE role_portal_permissions
SET permissions = jsonb_set(
  permissions,
  '{reports}',
  (permissions->'reports') || '["export"]'::jsonb,
  true
)
WHERE role IN ('client_owner', 'client_super_admin', 'client_admin', 'client_user', 'client_user_b2c')
  AND permissions->'reports' ? 'view'
  AND NOT (permissions->'reports' ? 'export');

UPDATE role_portal_permissions
SET permissions = permissions
  || CASE WHEN permissions ? 'saved-reports' THEN '{}'::jsonb ELSE '{"saved-reports":["view","add","delete"]}'::jsonb END
  || CASE WHEN permissions ? 'scheduled-reports' THEN '{}'::jsonb ELSE '{"scheduled-reports":["view","add","edit","delete"]}'::jsonb END
WHERE role IN ('client_owner', 'client_super_admin', 'client_admin', 'client_user', 'client_user_b2c')
  AND permissions->'reports' ? 'view';
