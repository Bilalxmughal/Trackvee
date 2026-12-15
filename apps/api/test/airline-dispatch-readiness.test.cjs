const { test } = require('node:test');
const assert = require('node:assert/strict');
const { AirlineDispatchReadinessService } = require('../dist/airlines/airline-dispatch-readiness.service.js');

function makeService({ airlineOrganizationId = 'org-a', queries = [], transactionQueries = [] } = {}) {
  const airlineRepo = { findOne: async () => ({ id: 'airline-a', organizationId: airlineOrganizationId }) };
  const dataSource = {
    query: async (...args) => {
      const result = queries.shift();
      if (result instanceof Error) throw result;
      return result ?? [];
    },
    transaction: async callback => callback({
      query: async (...args) => {
        const result = transactionQueries.shift();
        if (result instanceof Error) throw result;
        return result ?? [];
      },
    }),
  };
  return new AirlineDispatchReadinessService(airlineRepo, dataSource);
}

const client = { id: 'user-a', role: 'client_admin', organizationId: 'org-a' };
const window = { startsAt: '2026-12-16T08:00:00.000Z', endsAt: '2026-12-16T09:00:00.000Z', windowType: 'available' };

test('dispatch driver operations cannot cross organization scope', async () => {
  const service = makeService({ airlineOrganizationId: 'org-b' });
  await assert.rejects(() => service.createDriver(client, 'airline-a', {
    name: 'Driver One', minimumRestMinutes: 0,
  }), error => error.getStatus() === 404);
});

test('overlapping driver windows are rejected', async () => {
  const service = makeService({ transactionQueries: [
    [{ minimum_rest_minutes: 0 }],
    [{ one: 1 }],
  ] });
  await assert.rejects(() => service.createDriverWindow(client, 'airline-a', 'driver-a', window), error => error.getStatus() === 409);
});

test('driver minimum rest is enforced between available shifts', async () => {
  const service = makeService({ transactionQueries: [
    [{ minimum_rest_minutes: 600 }],
    [],
    [{ startsAt: '2026-12-16T06:00:00.000Z', endsAt: '2026-12-16T07:45:00.000Z' }],
  ] });
  await assert.rejects(() => service.createDriverWindow(client, 'airline-a', 'driver-a', window), error => error.getStatus() === 409);
});

test('driver minimum rest cannot be increased past existing shift gaps', async () => {
  const service = makeService({ transactionQueries: [
    [{ id: 'driver-a' }],
    [
      { startsAt: '2026-12-16T06:00:00.000Z', endsAt: '2026-12-16T07:45:00.000Z' },
      { startsAt: '2026-12-16T08:00:00.000Z', endsAt: '2026-12-16T10:00:00.000Z' },
    ],
  ] });
  await assert.rejects(() => service.updateDriver(client, 'airline-a', 'driver-a', {
    driverCode: 'D1', name: 'Driver One', minimumRestMinutes: 60, active: true,
  }), error => error.getStatus() === 409);
});

test('assigned vehicle availability rejects overlapping windows', async () => {
  const service = makeService({ transactionQueries: [
    [{ id: 'assignment-a' }],
    [{ one: 1 }],
  ] });
  await assert.rejects(() => service.createVehicleWindow(client, 'airline-a', 'vehicle-a', window), error => error.getStatus() === 409);
});

test('ad-hoc vehicle crew capacity cannot exceed passenger capacity', async () => {
  const service = makeService();
  await assert.rejects(() => service.createAdHocResource(client, 'airline-a', {
    supplierName: 'Supplier', vehicleName: 'Van', registrationNumber: 'ABC-123',
    passengerCapacity: 4, luggageCapacityPieces: 4, maxCrewPerRide: 5, crewSharingAllowed: false,
    driverName: 'Driver One', driverPhone: '03000000000', ...window, requestReason: 'Peak operations',
  }), error => error.getStatus() === 400);
});

test('ad-hoc registration cannot overlap a pending or approved booking', async () => {
  const service = makeService({ transactionQueries: [
    [{ id: 'airline-a' }],
    [{ one: 1 }],
  ] });
  await assert.rejects(() => service.createAdHocResource(client, 'airline-a', {
    supplierName: 'Supplier', vehicleName: 'Van', registrationNumber: 'abc-123',
    passengerCapacity: 4, luggageCapacityPieces: 4, maxCrewPerRide: 3, crewSharingAllowed: false,
    driverName: 'Driver One', driverPhone: '03000000000', ...window, requestReason: 'Peak operations',
  }), error => error.getStatus() === 409);
});

test('ad-hoc rejection requires a reason and reviewed requests cannot be changed twice', async () => {
  const missingReason = makeService();
  await assert.rejects(() => missingReason.decideAdHocResource(client, 'airline-a', 'resource-a', { decision: 'reject' }), error => error.getStatus() === 400);

  const alreadyReviewed = makeService({ queries: [[], [{}]] });
  await assert.rejects(() => alreadyReviewed.decideAdHocResource(client, 'airline-a', 'resource-a', { decision: 'approve' }), error => error.getStatus() === 409);
});
