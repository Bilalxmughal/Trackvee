const { test } = require('node:test');
const assert = require('node:assert/strict');
const { LoginAttemptLimiter } = require('../dist/auth/login-attempt-limiter.js');

const WINDOW_MS = 15 * 60_000;

test('login limiter blocks the next attempt after ten failures in the rolling window', () => {
  const limiter = new LoginAttemptLimiter();
  for (let attempt = 0; attempt < 10; attempt += 1) {
    limiter.recordFailure('account', ' Person@Example.com ', attempt * 1_000);
  }
  assert.throws(
    () => limiter.assertAllowed('account', 'person@example.com', 10_000),
    error => error.getStatus() === 429 && error.getResponse().retryAfterSeconds > 0,
  );
});

test('expired failures no longer block and successful authentication clears the bucket', () => {
  const limiter = new LoginAttemptLimiter();
  for (let attempt = 0; attempt < 10; attempt += 1) limiter.recordFailure('vehicle', 'LEH-1234', 0);
  assert.doesNotThrow(() => limiter.assertAllowed('vehicle', 'leh 1234', WINDOW_MS));
  limiter.recordFailure('vehicle', 'LEH-1234', WINDOW_MS);
  limiter.recordSuccess('vehicle', 'leh-1234');
  assert.doesNotThrow(() => limiter.assertAllowed('vehicle', 'LEH1234', WINDOW_MS));
});

test('account and vehicle scopes do not share failed attempts', () => {
  const limiter = new LoginAttemptLimiter();
  for (let attempt = 0; attempt < 10; attempt += 1) limiter.recordFailure('account', 'same-id', 0);
  assert.doesNotThrow(() => limiter.assertAllowed('vehicle', 'same-id', 1));
});
