const { test } = require('node:test');
const assert = require('node:assert/strict');
const { resolveAirlineFlightBase } = require('../dist/airlines/flight-base.js');

test('both directions of a route containing LHE belong to the LHE base', () => {
  assert.deepEqual(resolveAirlineFlightBase('LHE', 'ISB'), { base: 'LHE', source: 'route-rule' });
  assert.deepEqual(resolveAirlineFlightBase('ISB', 'LHE'), { base: 'LHE', source: 'route-rule' });
});

test('an explicit flight catalog base resolves sectors between two non-LHE bases', () => {
  assert.deepEqual(resolveAirlineFlightBase('ISB', 'KHI', 'KHI'), { base: 'KHI', source: 'flight-catalog' });
});

test('an ISB to KHI sector without a catalog assignment stays unresolved', () => {
  assert.deepEqual(resolveAirlineFlightBase('ISB', 'KHI'), { base: null, source: 'needs-review' });
});

test('a sector containing only one configured base can use that base as a route fallback', () => {
  assert.deepEqual(resolveAirlineFlightBase('ISB', 'DXB'), { base: 'ISB', source: 'route-rule' });
  assert.deepEqual(resolveAirlineFlightBase('KHI', 'DXB'), { base: 'KHI', source: 'route-rule' });
});
