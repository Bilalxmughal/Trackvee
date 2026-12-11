const { test } = require('node:test');
const assert = require('node:assert/strict');
require('reflect-metadata');
const { SpeedZonesService } = require('../dist/speed-zones/speed-zones.service.js');

function repository(rows = []) {
  return {
    rows,
    find: async ({ where } = {}) => rows.filter(row => !where || Object.entries(where).every(([key, value]) => row[key] === value)),
    findOne: async ({ where }) => rows.find(row => Object.entries(where).every(([key, value]) => row[key] === value)) ?? null,
    create: values => ({ id: `new-${rows.length + 1}`, ...values }),
    save: async row => row,
    remove: async row => { const index = rows.indexOf(row); if (index >= 0) rows.splice(index, 1); },
  };
}

const client = { id: 'client-a', role: 'client_admin', organizationId: 'org-a' };

test('speed-zone list never falls back to all organizations for an unscoped client', async () => {
  const service = new SpeedZonesService(repository([{ id: 'zone-a', orgId: 'org-a' }, { id: 'zone-b', orgId: 'org-b' }]));
  assert.throws(() => service.findAll({ ...client, organizationId: null }), error => error.getStatus() === 403);
  assert.deepEqual((await service.findAll(client)).map(zone => zone.id), ['zone-a']);
});

test('speed-zone update rejects another organization and cannot transfer tenant ownership', async () => {
  const rows = [{ id: 'zone-a', orgId: 'org-a', name: 'A' }, { id: 'zone-b', orgId: 'org-b', name: 'B' }];
  const service = new SpeedZonesService(repository(rows));
  await assert.rejects(() => service.update('zone-b', { name: 'changed' }, client), error => error.getStatus() === 404);
  const updated = await service.update('zone-a', { name: 'changed', orgId: 'org-b' }, client);
  assert.equal(updated.name, 'changed');
  assert.equal(updated.orgId, 'org-a');
});

test('speed-zone delete rejects another organization', async () => {
  const rows = [{ id: 'zone-b', orgId: 'org-b', name: 'B' }];
  const service = new SpeedZonesService(repository(rows));
  await assert.rejects(() => service.remove('zone-b', client), error => error.getStatus() === 404);
  assert.equal(rows.length, 1);
});
