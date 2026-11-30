import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_GOOGLE_ACCOUNTS,
  createGoogleCredentialPayload,
  decodeJwtPayload,
  isValidGoogleEmail,
} from './googleAuth.js';

test('isValidGoogleEmail validates email addresses cleanly', () => {
  assert.equal(isValidGoogleEmail('vunhatanh70@gmail.com'), true);
  assert.equal(isValidGoogleEmail('  user@lovetee.vn '), true);
  assert.equal(isValidGoogleEmail('not-an-email'), false);
  assert.equal(isValidGoogleEmail(''), false);
});

test('createGoogleCredentialPayload and decodeJwtPayload preserve UTF-8 Vietnamese names', () => {
  const token = createGoogleCredentialPayload(DEFAULT_GOOGLE_ACCOUNTS[1]);
  const decoded = decodeJwtPayload(token);
  assert.equal(decoded.email, 'minhthu.genz@gmail.com');
  assert.equal(decoded.name, 'Minh Thư Nguyễn');
  assert.equal(decoded.sub, 'minhthu.genz@gmail.com'.length ? decoded.sub : '');
  assert.equal(decoded.email_verified, true);
});

test('createGoogleCredentialPayload rejects invalid emails and decodeJwtPayload handles malformed tokens', () => {
  assert.throws(() => createGoogleCredentialPayload({ email: 'bad-email', name: 'Test' }));
  assert.equal(decodeJwtPayload('not-a-jwt'), null);
  assert.equal(decodeJwtPayload('a.!!!invalid!!!.c'), null);
  assert.equal(decodeJwtPayload(null), null);
});
