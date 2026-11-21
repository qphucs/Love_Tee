import test from 'node:test';
import assert from 'node:assert/strict';

// Mock localStorage and BroadcastChannel for Node environment testing
const storage = new Map();
globalThis.localStorage = {
  getItem: (key) => storage.get(key) || null,
  setItem: (key, val) => storage.set(key, String(val)),
  removeItem: (key) => storage.delete(key),
  clear: () => storage.clear(),
};

globalThis.BroadcastChannel = class {
  constructor(name) { this.name = name; }
  postMessage() {}
  addEventListener() {}
  removeEventListener() {}
};

globalThis.document = {
  cookie: '',
};

const { authStorage, INACTIVITY_TIMEOUT_MS } = await import('./authStorage.js');

test('INACTIVITY_TIMEOUT_MS is 30 minutes', () => {
  assert.equal(INACTIVITY_TIMEOUT_MS, 30 * 60 * 1000);
});

test('authStorage tracks single active account and session', () => {
  authStorage.clear();
  assert.equal(authStorage.getUser(), null);
  assert.equal(authStorage.getActiveAccount(), null);

  const mockUser = {
    accountId: 4,
    email: 'cus1@gmail.com',
    fullName: 'Nguyễn Trọng Anh',
    role: 'customer',
  };

  authStorage.saveSession({
    accessToken: 'lt_sess_test_123',
    refreshToken: 'rt_test_123',
    user: mockUser,
    expiresIn: 1800000,
  });

  assert.equal(authStorage.getAccessToken(), 'lt_sess_test_123');
  assert.equal(authStorage.getActiveAccount(), 'cus1@gmail.com');
  assert.deepEqual(authStorage.getUser(), mockUser);
  assert.equal(authStorage.isSessionExpired(), false);
});

test('authStorage detects session expiration on 30m inactivity', () => {
  const mockUser = { accountId: 1, email: 'admin@lovetee.com', role: 'admin' };
  authStorage.saveSession({
    accessToken: 'lt_sess_admin',
    user: mockUser,
  });

  assert.equal(authStorage.isSessionExpired(), false);

  // Simulate 31 minutes in the past
  globalThis.localStorage.setItem('lovetee_last_activity', String(Date.now() - (31 * 60 * 1000)));
  assert.equal(authStorage.isSessionExpired(), true);

  // Touch activity resets inactivity
  authStorage.touchActivity();
  assert.equal(authStorage.isSessionExpired(), false);
});

test('authStorage clear wipes all account keys', () => {
  authStorage.clear();
  assert.equal(authStorage.getAccessToken(), null);
  assert.equal(authStorage.getUser(), null);
  assert.equal(authStorage.getActiveAccount(), null);
});
