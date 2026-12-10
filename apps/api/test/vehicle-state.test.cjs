const { test } = require('node:test');
const assert = require('node:assert/strict');
const { resolveVehicleLiveStatus } = require('../dist/telemetry/vehicle-state.js');

const now = Date.parse('2026-12-10T12:00:00.000Z');
const freshGps = [{
  timestamp: new Date(now - 30_000), latitude: 31.5, longitude: 74.3,
  speedKmh: 0, ignition: false,
}];

test('keeps an ignition-off vehicle Parked during the two-minute grace period', () => {
  const status = resolveVehicleLiveStatus(freshGps, now, {
    ignitionOffAt: new Date(now - 119_999), lastIgnition: false,
    lastSeenAt: new Date(now - 10_000),
  });
  assert.equal(status, 'parked');
});

test('marks vehicle Offline at two minutes after the ignition-off signal', () => {
  const status = resolveVehicleLiveStatus(freshGps, now, {
    ignitionOffAt: new Date(now - 120_000), lastIgnition: false,
    lastSeenAt: new Date(now - 10_000),
  });
  assert.equal(status, 'offline');
});

test('does not reset the ignition-off timer when subsequent heartbeats arrive', () => {
  const status = resolveVehicleLiveStatus([], now, {
    ignitionOffAt: new Date(now - 3 * 60_000), lastIgnition: false,
    lastSeenAt: new Date(now - 5_000),
  });
  assert.equal(status, 'offline');
});

test('uses a fresh ignition-on heartbeat as Idle when GPS has not arrived yet', () => {
  const status = resolveVehicleLiveStatus([], now, {
    ignitionOffAt: null, lastIgnition: true,
    lastSeenAt: new Date(now - 20_000),
  });
  assert.equal(status, 'idle');
});

test('still marks stale vehicles Offline when no fresh ignition heartbeat exists', () => {
  const status = resolveVehicleLiveStatus([], now, {
    ignitionOffAt: null, lastIgnition: true,
    lastSeenAt: new Date(now - 11 * 60_000),
  });
  assert.equal(status, 'offline');
});
