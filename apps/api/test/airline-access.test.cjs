const { test } = require('node:test');
const assert = require('node:assert/strict');
require('reflect-metadata');
const { AirlinesService } = require('../dist/airlines/airlines.service.js');
const { DeleteCrewTripsDto } = require('../dist/airlines/dto/airline-request.dto.js');
const { AirlineAccessGuard } = require('../dist/airlines/airline-access.guard.js');
const { resolvePermission } = require('../dist/internal-role-permissions/internal-role-permission.interceptor.js');
const { validate } = require('class-validator');
const { plainToInstance } = require('class-transformer');

const client = { role: 'client_admin', organizationId: 'org-a' };

function service(overrides = {}) {
  const calls = { deleted: [], assigned: [] };
  const airlineRepo = {
    findOne: async () => ({ id: 'airline-a', organizationId: 'org-a' }),
    create: value => value,
    save: async value => value,
  };
  const crewRepo = {};
  const avRepo = {
    findOne: async () => null,
    create: value => value,
    save: async value => { calls.assigned.push(value); return value; },
  };
  const tripRepo = { delete: async ids => { calls.deleted.push(ids); } };
  const airportRepo = { find: async () => { throw new Error('unscoped airport query'); } };
  const dataSource = { query: async () => [] };
  const instance = new AirlinesService(
    airlineRepo, crewRepo, avRepo, tripRepo, airportRepo,
    { ...dataSource, ...overrides.dataSource }, {},
  );
  return { instance, calls };
}

test('client cannot bulk delete airline trips, including another tenant trip', async () => {
  const { instance, calls } = service();
  await assert.rejects(
    () => instance.deleteCrewTrips(client, ['other-tenant-trip']),
    error => error.getStatus() === 403,
  );
  assert.deepEqual(calls.deleted, []);
});

test('internal user retains bulk trip deletion', async () => {
  const { instance, calls } = service();
  assert.deepEqual(await instance.deleteCrewTrips({ role: 'admin' }, ['trip-a']), { success: true, deleted: 1 });
  assert.deepEqual(calls.deleted, [['trip-a']]);
});

test('client cannot assign a vehicle outside its organization', async () => {
  const { instance, calls } = service();
  await assert.rejects(
    () => instance.assignVehicle(client, 'airline-a', 'vehicle-b'),
    error => error.getStatus() === 404,
  );
  assert.deepEqual(calls.assigned, []);
});

test('client can still assign a vehicle in its organization', async () => {
  const { instance, calls } = service({ dataSource: { query: async () => [{ id: 'vehicle-a' }] } });
  await instance.assignVehicle(client, 'airline-a', 'vehicle-a');
  assert.deepEqual(calls.assigned, [{ airlineId: 'airline-a', vehicleId: 'vehicle-a' }]);
});

test('client without an organization cannot list airports or create tenantless airline records', async () => {
  const { instance } = service();
  const unscoped = { ...client, organizationId: null };
  await assert.rejects(() => instance.listAirports(unscoped), error => error.getStatus() === 403);
  await assert.rejects(() => instance.createAirport(unscoped, { name: 'Airport', lat: 1, lng: 1 }), error => error.getStatus() === 403);
  await assert.rejects(() => instance.createAirline(unscoped, { name: 'Airline' }), error => error.getStatus() === 403);
});

test('duty-sheet airline options are internal-only and exclude unlinked airlines', async () => {
  const queryCalls = [];
  const rows = [{ id: 'airline-a', displayId: 17, organizationId: 'org-a', name: 'Trackvee Air' }];
  const { instance } = service({ dataSource: { query: async (...args) => { queryCalls.push(args); return rows; } } });

  assert.deepEqual(await instance.listDutySheetAirlines({ role: 'admin' }), rows);
  assert.match(queryCalls[0][0], /WHERE organization_id IS NOT NULL/);
  await assert.rejects(
    () => instance.listDutySheetAirlines(client),
    error => error.getStatus() === 403,
  );
});

test('airline client organization options return only organization fields for internal users', async () => {
  const queryCalls = [];
  const rows = [{ id: 'org-a', displayId: 8, name: 'Airline Client', type: 'b2b', isActive: true }];
  const { instance } = service({ dataSource: { query: async (...args) => { queryCalls.push(args); return rows; } } });

  assert.deepEqual(await instance.listAirlineClientOrganizations({ role: 'admin' }), rows);
  assert.match(queryCalls[0][0], /FROM organizations/);
  assert.doesNotMatch(queryCalls[0][0], /email|contact_no|owner_id/i);
  await assert.rejects(
    () => instance.listAirlineClientOrganizations(client),
    error => error.getStatus() === 403,
  );
});

test('duty-sheet option route uses duty-sheet view instead of airline-client view', () => {
  assert.deepEqual(
    resolvePermission('GET', '/api/v1/airlines/duty-sheet-clients'),
    [{ key: 'airlines.duty-sheets', action: 'view' }],
  );
  assert.deepEqual(
    resolvePermission('GET', '/api/v1/airlines/client-organizations'),
    [{ key: 'airlines.clients', action: 'view' }],
  );
  assert.deepEqual(
    resolvePermission('GET', '/api/v1/airlines/flight-clients'),
    [{ key: 'airlines.flights', action: 'view' }],
  );
  assert.deepEqual(resolvePermission('POST', '/api/v1/airlines/airline-a/flights'), [{ key: 'airlines.flights', action: 'add' }]);
  assert.deepEqual(resolvePermission('POST', '/api/v1/airlines/airline-a/flights/import'), [{ key: 'airlines.flights', action: 'import' }]);
  assert.deepEqual(resolvePermission('GET', '/api/v1/airlines/airline-a/flights/export'), [{ key: 'airlines.flights', action: 'export' }]);
  assert.deepEqual(resolvePermission('PATCH', '/api/v1/airlines/airline-a/flights/route-a'), [{ key: 'airlines.flights', action: 'edit' }]);
  assert.deepEqual(resolvePermission('DELETE', '/api/v1/airlines/airline-a/flights/route-a'), [{ key: 'airlines.flights', action: 'delete' }]);
});

test('bulk trip deletion DTO rejects empty, repeated, and malformed IDs', async () => {
  for (const tripIds of [[], ['bad-id'], ['550e8400-e29b-41d4-a716-446655440000', '550e8400-e29b-41d4-a716-446655440000']]) {
    const dto = plainToInstance(DeleteCrewTripsDto, { tripIds });
    assert.ok((await validate(dto)).length > 0);
  }
});

function airlineGuard(user, allowVehicleSession = false) {
  const guard = new AirlineAccessGuard({ get: () => allowVehicleSession });
  const handler = () => undefined;
  const context = {
    getHandler: () => handler,
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  };
  return guard.canActivate(context);
}

test('airline management routes require internal staff accounts', () => {
  for (const role of ['super_admin', 'admin', 'ops', 'live_ops', 'agent', 'chat_support', 'viewer']) {
    assert.equal(airlineGuard({ role }), true);
  }
  assert.throws(() => airlineGuard(client), error => error.getStatus() === 403);
  assert.throws(() => airlineGuard({ role: 'client_owner', organizationId: 'org-a' }), error => error.getStatus() === 403);
});

test('vehicle sessions pass only on explicitly marked scanner routes', () => {
  const session = { _isVehicle: true, airlineId: 'airline-a', vehicleId: 'vehicle-a' };
  assert.equal(airlineGuard(session, true), true);
  assert.throws(() => airlineGuard(session, false), error => error.getStatus() === 403);
});
