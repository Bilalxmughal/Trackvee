-- B2C Individual organizations have one primary login. Give it the client_user
-- role so normal organization-type resolution applies the configurable B2C profile.
-- B2C organizations do not support additional client-managed users.
UPDATE users AS u
SET role = 'client_user',
    token_version = token_version + 1,
    updated_at = NOW()
FROM organizations AS o
WHERE u.organization_id = o.id
  AND o.type = 'b2c'
  AND u.role = 'client_owner';
