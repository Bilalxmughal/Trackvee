const { test } = require('node:test');
const assert = require('node:assert/strict');
require('reflect-metadata');
const { AirlinesService } = require('../dist/airlines/airlines.service.js');
const { CreateAirlineCrewDto } = require('../dist/airlines/dto/airline-request.dto.js');
const { validate } = require('class-validator');
const { plainToInstance } = require('class-transformer');

function makeService() {
  const records = [];
  const crewRepo = {
    findOne: async ({ where }) => {
      if (where.id) return records.find(record => record.id === where.id) ?? null;
      if (where.airlineCrewId) return records.find(record => record.airlineId === where.airlineId && record.airlineCrewId === where.airlineCrewId) ?? null;
      return null;
    },
    create: value => ({ id: `record-${records.length + 1}`, ...value }),
    save: async record => { records.push(record); return record; },
  };
  const service = new AirlinesService(
    { findOne: async ({ where }) => ({ id: where.id, organizationId: 'org-a' }) },
    crewRepo,
    {}, {}, {}, { query: async () => [] }, {},
  );
  return { service, records };
}

test('airline Crew ID is trimmed without losing leading zeroes', async () => {
  const { service, records } = makeService();
  await service.createCrew({ role: 'admin' }, 'airline-a', { airlineCrewId: ' 00041 ', name: 'Crew One' });
  assert.equal(records[0].airlineCrewId, '00041');
});

test('duplicate Crew ID is rejected within the same airline', async () => {
  const { service, records } = makeService();
  await service.createCrew({ role: 'admin' }, 'airline-a', { airlineCrewId: '00041', name: 'Crew One' });
  await assert.rejects(
    () => service.createCrew({ role: 'admin' }, 'airline-a', { airlineCrewId: '00041', name: 'Crew Two' }),
    error => error.getStatus() === 409,
  );
  assert.equal(records.length, 1);
});

test('same Crew ID is allowed for a different airline', async () => {
  const { service, records } = makeService();
  await service.createCrew({ role: 'admin' }, 'airline-a', { airlineCrewId: '00041', name: 'Crew One' });
  await service.createCrew({ role: 'admin' }, 'airline-b', { airlineCrewId: '00041', name: 'Crew Two' });
  assert.equal(records.length, 2);
});

test('crew updates can add an official ID without changing the internal record key', async () => {
  const { service } = makeService();
  const created = await service.createCrew({ role: 'admin' }, 'airline-a', { airlineCrewId: '00041', name: 'Crew One' });
  const updated = await service.updateCrew({ role: 'admin' }, 'airline-a', created.id, { airlineCrewId: '00042' });
  assert.equal(updated.id, created.id);
  assert.equal(updated.airlineCrewId, '00042');
});

test('crew creation DTO requires a bounded Crew ID', async () => {
  const missing = plainToInstance(CreateAirlineCrewDto, { name: 'Crew One' });
  const tooLong = plainToInstance(CreateAirlineCrewDto, { name: 'Crew One', airlineCrewId: 'x'.repeat(101) });
  assert.ok((await validate(missing)).some(error => error.property === 'airlineCrewId'));
  assert.ok((await validate(tooLong)).some(error => error.property === 'airlineCrewId'));
});
