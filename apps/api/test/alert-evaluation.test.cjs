const { test } = require('node:test');
const assert = require('node:assert/strict');
const { sustainedConditionMet } = require('../dist/alerts/alert-evaluation.js');
const { isScheduleActive } = require('../dist/alerts/alert-schedule.js');

const sample = (timestamp, matches = true) => ({ timestamp: new Date(timestamp), gpsValid: matches, speedKmh: 0, ignition: true });

test('duration alerts wait until the configured condition has lasted long enough', () => {
  const rows = [sample(0), sample(60_000), sample(120_000), sample(180_000)];
  assert.equal(sustainedConditionMet(rows, 60_000, 180_000, row => row.gpsValid, 600_000), true);
  assert.equal(sustainedConditionMet(rows.slice(2), 60_000, 180_000, row => row.gpsValid, 600_000), false);
});

test('duration alerts reset after a condition break or a long telemetry gap', () => {
  assert.equal(sustainedConditionMet([sample(0), sample(60_000), sample(120_000, false), sample(180_000)], 60_000, 180_000, row => row.gpsValid, 600_000), false);
  assert.equal(sustainedConditionMet([sample(0), sample(60_000), sample(700_000)], 100_000, 700_000, row => row.gpsValid, 120_000), false);
});

test('alert schedules support time windows that cross midnight', () => {
  assert.equal(isScheduleActive({ timeFrom: '22:00', timeTo: '06:00' }, new Date('2026-12-10T23:00:00')), true);
  assert.equal(isScheduleActive({ timeFrom: '22:00', timeTo: '06:00' }, new Date('2026-12-10T12:00:00')), false);
});
