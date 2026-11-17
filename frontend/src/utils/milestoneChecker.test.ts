import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateElapsedDays, findAnniversaryMilestone, ANNIVERSARY_MILESTONES } from './milestoneChecker.js';

test('calculateElapsedDays returns null for invalid or empty inputs', () => {
  assert.equal(calculateElapsedDays(null), null);
  assert.equal(calculateElapsedDays(''), null);
  assert.equal(calculateElapsedDays('invalid-date'), null);
});

test('calculateElapsedDays calculates correct days difference', () => {
  const start = new Date(2025, 0, 1); // 2025-01-01
  const end = new Date(2025, 0, 11); // 2025-01-11
  assert.equal(calculateElapsedDays(start, end), 10);
});

test('calculateElapsedDays accepts numeric days count directly', () => {
  assert.equal(calculateElapsedDays(365), 365);
  assert.equal(calculateElapsedDays(100), 100);
});

test('findAnniversaryMilestone detects milestone when passed numeric days', () => {
  const result = findAnniversaryMilestone(365);
  assert.equal(result.isMilestone, true);
  assert.equal(result.daysElapsed, 365);
  assert.equal(result.milestone?.title, '1 năm yêu nhau');
});

test('findAnniversaryMilestone detects 100 days milestone', () => {
  const today = new Date(2025, 5, 10);
  const start = new Date(today.getTime() - 100 * 24 * 60 * 60 * 1000);
  const result = findAnniversaryMilestone(start, today);

  assert.equal(result.isMilestone, true);
  assert.equal(result.daysElapsed, 100);
  assert.equal(result.milestone?.days, 100);
  assert.equal(result.milestone?.title, '100 ngày yêu nhau');
});

test('findAnniversaryMilestone detects 1 year (365 days) milestone', () => {
  const today = new Date(2025, 5, 10);
  const start = new Date(today.getTime() - 365 * 24 * 60 * 60 * 1000);
  const result = findAnniversaryMilestone(start, today);

  assert.equal(result.isMilestone, true);
  assert.equal(result.daysElapsed, 365);
  assert.equal(result.milestone?.days, 365);
  assert.equal(result.milestone?.title, '1 năm yêu nhau');
});

test('findAnniversaryMilestone returns false for non-milestone day', () => {
  const today = new Date(2025, 5, 10);
  const start = new Date(today.getTime() - 47 * 24 * 60 * 60 * 1000);
  const result = findAnniversaryMilestone(start, today);

  assert.equal(result.isMilestone, false);
  assert.equal(result.milestone, null);
  assert.equal(result.daysElapsed, 47);
});

test('findAnniversaryMilestone returns false for future dates', () => {
  const today = new Date(2025, 5, 10);
  const future = new Date(today.getTime() + 10 * 24 * 60 * 60 * 1000);
  const result = findAnniversaryMilestone(future, today);

  assert.equal(result.isMilestone, false);
  assert.equal(result.milestone, null);
});

test('ANNIVERSARY_MILESTONES contains essential milestones', () => {
  const daysList = ANNIVERSARY_MILESTONES.map((m) => m.days);
  assert.ok(daysList.includes(100), 'includes 100 days');
  assert.ok(daysList.includes(365), 'includes 1 year (365 days)');
  assert.ok(daysList.includes(730), 'includes 2 years (730 days)');
});
