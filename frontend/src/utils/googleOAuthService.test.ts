import test from 'node:test';
import assert from 'node:assert/strict';

import {
  isTokenExpired,
  saveStoredTokens,
  getStoredTokens,
  clearStoredTokens,
  decodeGoogleJwt,
  getAuthUrl,
} from '../services/googleOAuthService.js';

// Setup Mock localStorage for Node test runner
const mockStore = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (key: string) => mockStore.get(key) || null,
  setItem: (key: string, value: string) => mockStore.set(key, value),
  removeItem: (key: string) => mockStore.delete(key),
  clear: () => mockStore.clear(),
};
(globalThis as any).window = { location: { origin: 'http://localhost:3000' } };

test('getAuthUrl generates valid Google OAuth 2.0 URL with response_type=code', () => {
  const url = getAuthUrl({
    clientId: 'test-client-id.apps.googleusercontent.com',
    redirectUri: 'http://localhost:3000/callback',
    scope: 'openid email profile',
  });

  assert.ok(url.startsWith('https://accounts.google.com/o/oauth2/auth?'));
  assert.ok(url.includes('client_id=test-client-id.apps.googleusercontent.com'));
  assert.ok(url.includes('response_type=code'));
  assert.ok(url.includes('access_type=offline'));
});

test('saveStoredTokens calculates expires_at timestamp accurately from expires_in', () => {
  clearStoredTokens();
  const tokenPayload = {
    access_token: 'ya29.test_access_token',
    refresh_token: '1//test_refresh_token',
    token_type: 'Bearer',
    expires_in: 3600, // 1 hour
  };

  const beforeTime = Date.now();
  const saved = saveStoredTokens(tokenPayload);
  const afterTime = Date.now();

  assert.ok(saved);
  assert.equal(saved.access_token, 'ya29.test_access_token');
  assert.equal(saved.refresh_token, '1//test_refresh_token');
  assert.ok(saved.expires_at >= beforeTime + 3600 * 1000);
  assert.ok(saved.expires_at <= afterTime + 3600 * 1000);

  const stored = getStoredTokens();
  assert.equal(stored?.access_token, 'ya29.test_access_token');
});

test('isTokenExpired correctly detects expired and active tokens', () => {
  clearStoredTokens();

  // 1. No tokens -> expired
  assert.equal(isTokenExpired(), true);

  // 2. Active token (expires in 1 hour) -> not expired
  saveStoredTokens({
    access_token: 'valid_token',
    expires_in: 3600,
  });
  assert.equal(isTokenExpired(60), false);

  // 3. Token expiring in 10 seconds with 60 second buffer -> counts as expired
  saveStoredTokens({
    access_token: 'almost_expired_token',
    expires_in: 10,
  });
  assert.equal(isTokenExpired(60), true);

  // 4. Token expired in the past -> expired
  saveStoredTokens({
    access_token: 'expired_token',
    expires_in: -100,
  });
  assert.equal(isTokenExpired(), true);
});

test('decodeGoogleJwt properly parses UTF-8 encoded payloads and Vietnamese characters', () => {
  const payload = {
    email: 'vunhatanh70@gmail.com',
    name: 'Nhật Anh TH 0 3 2 8 0',
    picture: 'https://lh3.googleusercontent.com/avatar.jpg',
  };

  // Base64url encoded header and payload
  const b64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const dummyJwt = `eyJhbGciOiJSUzI1NiJ9.${b64}.dummySignature`;

  const decoded = decodeGoogleJwt(dummyJwt);
  assert.ok(decoded);
  assert.equal(decoded.email, 'vunhatanh70@gmail.com');
  assert.equal(decoded.name, 'Nhật Anh TH 0 3 2 8 0');
  assert.equal(decoded.picture, 'https://lh3.googleusercontent.com/avatar.jpg');
});

test('fetchUserProfile extracts user name, email, and photo from token', async () => {
  const payload = {
    email: 'vunhatanh70@gmail.com',
    name: 'Nhật Anh TH 0 3 2 8 0',
    picture: 'https://lh3.googleusercontent.com/avatar.jpg',
    sub: '108013301949',
  };
  const b64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const token = `header.${b64}.sig`;

  const { fetchUserProfile } = await import('../services/googleOAuthService.js');
  const user = await fetchUserProfile(token);

  assert.ok(user);
  assert.equal(user.email, 'vunhatanh70@gmail.com');
  assert.equal(user.name, 'Nhật Anh TH 0 3 2 8 0');
  assert.equal(user.picture, 'https://lh3.googleusercontent.com/avatar.jpg');
});

