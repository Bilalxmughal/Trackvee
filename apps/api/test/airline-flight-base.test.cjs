const { test } = require('node:test');
const assert = require('node:assert/strict');
const { resolveAirlineFlightBase, getAirlineBaseCity } = require('../dist/airlines/flight-base.js');

test('flight uses the base assigned in its airline flight catalog', () => {
  assert.deepEqual(resolveAirlineFlightBase('KHI'), { base: 'KHI', source: 'flight-catalog' });
});

test('unmatched flight numbers need operator base confirmation', () => {
  assert.deepEqual(resolveAirlineFlightBase(undefined), { base: null, source: 'needs-review' });
});

test('base city labels come from the selected base', () => {
  assert.equal(getAirlineBaseCity('LHE'), 'Lahore');
  assert.equal(getAirlineBaseCity('ISB'), 'Islamabad');
  assert.equal(getAirlineBaseCity('KHI'), 'Karachi');
  assert.equal(getAirlineBaseCity('DXB'), null);
});
