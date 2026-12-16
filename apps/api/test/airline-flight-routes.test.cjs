const { test } = require('node:test');
const assert = require('node:assert/strict');
const { AirlineFlightRoutesService } = require('../dist/airlines/airline-flight-routes.service.js');
const { BulkImportAirlineFlightsDto } = require('../dist/airlines/dto/airline-flight-route.dto.js');
const { plainToInstance } = require('class-transformer');
const { validate } = require('class-validator');

function createService({ inserted = [], queryCalls = [] } = {}) {
  const airlines = { findOne: async () => ({ id: 'airline-a', organizationId: 'org-a' }) };
  const manager = { query: async (sql, params) => { queryCalls.push({ sql, params }); return inserted; } };
  const dataSource = { transaction: async callback => callback(manager) };
  return { service: new AirlineFlightRoutesService(airlines, dataSource), queryCalls };
}

const user = { id: 'user-a', role: 'admin' };

test('bulk flight import inserts tenant-scoped rows and skips existing flight numbers', async () => {
  const { service, queryCalls } = createService({ inserted: [{ flightNumber: '100' }] });
  const result = await service.bulkImport(user, 'airline-a', [
    { flightNumber: '100', baseCode: 'LHE', cityName: 'Lahore', isActive: true, sourceRow: 2 },
    { flightNumber: '300', baseCode: 'ISB', cityName: 'Islamabad', isActive: true, sourceRow: 3 },
  ]);

  assert.equal(queryCalls.length, 1);
  assert.match(queryCalls[0].sql, /ON CONFLICT \(airline_id, flight_number\) DO NOTHING/);
  assert.deepEqual(queryCalls[0].params.slice(0, 2), ['org-a', 'airline-a']);
  assert.deepEqual(result, {
    imported: 1,
    skipped: [{ rowNumber: 3, flightNumber: '300', reason: 'Flight number already exists for this airline' }],
  });
});

test('bulk flight import rejects a city that does not match its selected base', async () => {
  const { service, queryCalls } = createService();
  await assert.rejects(
    () => service.bulkImport(user, 'airline-a', [
      { flightNumber: '100', baseCode: 'LHE', cityName: 'Karachi', isActive: true },
    ]),
    error => error.getStatus() === 400,
  );
  assert.equal(queryCalls.length, 0);
});

test('bulk import DTO rejects unsupported city names and batches larger than 500 rows', async () => {
  const unsupportedCity = plainToInstance(BulkImportAirlineFlightsDto, {
    items: [{ flightNumber: '100', baseCode: 'LHE', cityName: 'Rawalpindi' }],
  });
  assert.ok((await validate(unsupportedCity)).length > 0);

  const tooMany = plainToInstance(BulkImportAirlineFlightsDto, {
    items: Array.from({ length: 501 }, () => ({ flightNumber: '100', baseCode: 'LHE', cityName: 'Lahore' })),
  });
  assert.ok((await validate(tooMany)).length > 0);
});
