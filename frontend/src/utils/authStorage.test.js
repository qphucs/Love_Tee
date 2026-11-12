import test from 'node:test';
import assert from 'node:assert/strict';

// authStorage reads localStorage at call time, so a plain in-memory stand-in is enough under Node.
const memory = new Map();
globalThis.localStorage = {
  getItem: (key) => (memory.has(key) ? memory.get(key) : null),
  setItem: (key, value) => memory.set(key, String(value)),
  removeItem: (key) => memory.delete(key),
};

const { authStorage, INACTIVITY_TIMEOUT_MS } = await import('./authStorage.js');

const realNow = Date.now;
const at = (time) => { Date.now = () => time; };

test.afterEach(() => {
  Date.now = realNow;
  memory.clear();
});

test('nobody signed in: never expired', () => {
  assert.equal(authStorage.isSessionExpired(), false);
});

test('a session is kept while the user stays active', () => {
  at(1_000_000);
  authStorage.saveSession({ accessToken: 'a', refreshToken: 'r', user: { email: 'x@y.z' } });
  at(1_000_000 + INACTIVITY_TIMEOUT_MS - 1);
  assert.equal(authStorage.isSessionExpired(), false);
});

test('20 minutes without a touch expires the session', () => {
  at(1_000_000);
  authStorage.saveSession({ accessToken: 'a', refreshToken: 'r', user: { email: 'x@y.z' } });
  at(1_000_000 + INACTIVITY_TIMEOUT_MS + 1);
  assert.equal(authStorage.isSessionExpired(), true);
});

test('touching again restarts the 20 minutes', () => {
  at(1_000_000);
  authStorage.saveSession({ accessToken: 'a', refreshToken: 'r', user: { email: 'x@y.z' } });
  at(1_000_000 + INACTIVITY_TIMEOUT_MS - 5_000);
  authStorage.touchActivity();
  at(1_000_000 + INACTIVITY_TIMEOUT_MS + 60_000);
  assert.equal(authStorage.isSessionExpired(), false);
});

test('the token lifetime is not limited here: a day later a refreshed session is fine while active', () => {
  at(1_000_000);
  authStorage.saveSession({ accessToken: 'a', refreshToken: 'r', user: { email: 'x@y.z' } });
  const dayLater = 1_000_000 + 24 * 60 * 60 * 1000;
  at(dayLater - 1_000);
  authStorage.touchActivity();
  at(dayLater);
  assert.equal(authStorage.isSessionExpired(), false);
});

test('clear removes the session and its activity time', () => {
  at(1_000_000);
  authStorage.saveSession({ accessToken: 'a', refreshToken: 'r', user: { email: 'x@y.z' } });
  authStorage.clear();
  assert.equal(authStorage.getAccessToken(), null);
  assert.equal(authStorage.getLastActivity(), null);
  assert.equal(authStorage.isSessionExpired(), false);
});
