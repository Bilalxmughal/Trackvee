const { test } = require('node:test');
const assert = require('node:assert/strict');
const { shouldRecordBaselineMigration } = require('../scripts/migrate.cjs');

test('production baseline replays 055 internal-role migration when its table is absent', () => {
  assert.equal(shouldRecordBaselineMigration(
    { name: '055_internal_role_permissions.sql' },
    { has_internal_role_permissions: false },
  ), false);
});

test('production baseline replays 055 multi-city migration when its table is absent', () => {
  assert.equal(shouldRecordBaselineMigration(
    { name: '055_user_city_access.sql' },
    { has_user_city_access: false },
  ), false);
});

test('production baseline records the 055 migrations only when their tables exist', () => {
  assert.equal(shouldRecordBaselineMigration(
    { name: '055_internal_role_permissions.sql' },
    { has_internal_role_permissions: true },
  ), true);
  assert.equal(shouldRecordBaselineMigration(
    { name: '055_user_city_access.sql' },
    { has_user_city_access: true },
  ), true);
});

test('production baseline records other verified-version migrations unchanged', () => {
  assert.equal(shouldRecordBaselineMigration({ name: '056_client_portal_role_catalog.sql' }, {}), true);
});
