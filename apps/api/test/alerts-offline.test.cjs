const { test } = require('node:test');
const assert = require('node:assert/strict');
require('reflect-metadata');
const { AlertsService } = require('../dist/alerts/alerts.service.js');

function setup({ lastSeenAt, organizationId = 'org-a', minutes = 5, schedule = null }) {
  const events = [];
  const rule = {
    id: 'alert-a', orgId: 'org-a', name: 'Offline', type: 'offline', active: true,
    config: { minutes }, schedule, vehicleImeis: [], excludedVehicleImeis: [], notifications: { appPush: false },
  };
  const alertRepo = {
    find: async () => [rule],
    findOne: async ({ where }) => where.id === rule.id ? rule : null,
  };
  const logRepo = {
    create: row => ({ ...row }),
    save: async row => { const saved = { ...row, id: `log-${events.length}`, triggeredAt: new Date() }; events.push(saved); return saved; },
    findOne: async ({ where }) => {
      const threshold = where.triggeredAt?.value;
      return events.find(row => row.alertId === where.alertId && row.imei === where.imei && (!threshold || row.triggeredAt >= threshold)) ?? null;
    },
  };
  const service = new AlertsService(alertRepo, logRepo, {}, {}, {}, {}, {}, {}, {}, {}, {
    find: async () => [{ imei: 'imei-a', inventoryStatus: 'assigned', lastSeenAt, vehicle: { organizationId, isActive: true, lifecycleStatus: 'active' } }],
  });
  return { service, events };
}

test('offline alert logs once after its duration threshold and does not repeat for the same outage', async () => {
  const { service, events } = setup({ lastSeenAt: new Date(Date.now() - 10 * 60_000), minutes: 5 });
  await service.checkOfflineAlerts();
  await service.checkOfflineAlerts();
  assert.equal(events.length, 1);
  assert.equal(events[0].payload.thresholdMinutes, 5);
});

test('offline alert respects organization, vehicle, duration, and schedule scope', async () => {
  const fresh = setup({ lastSeenAt: new Date(Date.now() - 2 * 60_000), minutes: 5 });
  await fresh.service.checkOfflineAlerts();
  assert.equal(fresh.events.length, 0);
  const foreign = setup({ lastSeenAt: new Date(Date.now() - 10 * 60_000), organizationId: 'org-b' });
  await foreign.service.checkOfflineAlerts();
  assert.equal(foreign.events.length, 0);
  const scheduledOut = setup({ lastSeenAt: new Date(Date.now() - 10 * 60_000), schedule: { timeFrom: '23:59', timeTo: '23:59' } });
  await scheduledOut.service.checkOfflineAlerts();
  assert.equal(scheduledOut.events.length, 0);
});
