import test from 'node:test';
import assert from 'node:assert/strict';

import { buildAuthProfile, resolveAuthStatus } from './authProfile.js';

test('buildAuthProfile returns null when neither user nor googleProfile is provided', () => {
  assert.equal(buildAuthProfile(null, null), null);
});

test('buildAuthProfile normalizes LoveTee user and merges missing Google OAuth photo/sub', () => {
  const user = {
    accountId: 4,
    email: 'vunhatanh70@gmail.com',
    fullName: 'Nhật Anh',
    role: 'customer',
    totalPoints: 150,
    loveId: 'LT-ANH123',
  };
  const googleProfile = {
    sub: '108013301949',
    name: 'Nhật Anh Google',
    email: 'vunhatanh70@gmail.com',
    picture: 'https://lh3.googleusercontent.com/avatar.jpg',
  };

  const profile = buildAuthProfile(user, googleProfile);
  assert.ok(profile);
  assert.equal(profile.name, 'Nhật Anh');
  assert.equal(profile.email, 'vunhatanh70@gmail.com');
  assert.equal(profile.photo, 'https://lh3.googleusercontent.com/avatar.jpg');
  assert.equal(profile.avatarUrl, 'https://lh3.googleusercontent.com/avatar.jpg');
  assert.equal(profile.googleSub, '108013301949');
  assert.equal(profile.provider, 'google');
  assert.equal(profile.loveId, 'LT-ANH123');
  assert.equal(profile.totalPoints, 150);
});

test('resolveAuthStatus accurately maps loading, authenticated, expired, and unauthenticated', () => {
  assert.equal(resolveAuthStatus({ user: null, initializing: true }), 'loading');
  assert.equal(resolveAuthStatus({ user: null, initializing: false }), 'unauthenticated');
  assert.equal(resolveAuthStatus({ user: { email: 'a@b.com' }, initializing: false, isExpired: true }), 'expired');
  assert.equal(resolveAuthStatus({ user: { email: 'a@b.com' }, initializing: false, isExpired: false }), 'authenticated');
});
