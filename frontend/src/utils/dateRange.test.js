import test from 'node:test';
import assert from 'node:assert/strict';
import { dateRangeError, dateRangeParams, isIsoDay, todayIso, countDateFilters } from './dateRange.js';

test('isIsoDay accepts only real yyyy-MM-dd days', () => {
  assert.equal(isIsoDay('2026-11-22'), true);
  assert.equal(isIsoDay('2026-02-30'), false);
  assert.equal(isIsoDay('22/11/2026'), false);
  assert.equal(isIsoDay(''), false);
  assert.equal(isIsoDay(undefined), false);
});

test('todayIso formats the local date', () => {
  assert.equal(todayIso(new Date(2026, 10, 5, 23, 59)), '2026-11-05');
});

test('dateRangeError: from after to is rejected, open ends are fine', () => {
  assert.equal(dateRangeError('2026-01-01', '2026-01-31'), null);
  assert.equal(dateRangeError('2026-01-01', '2026-01-01'), null);
  assert.equal(dateRangeError('', '2026-01-31'), null);
  assert.equal(dateRangeError('2026-01-01', ''), null);
  assert.match(dateRangeError('2026-02-01', '2026-01-31'), /không được sau/);
  assert.match(dateRangeError('abc', ''), /bắt đầu/);
});

test('dateRangeParams sends only valid ends under the given names', () => {
  assert.deepEqual(dateRangeParams('2026-01-01', '2026-01-31'), { fromDate: '2026-01-01', toDate: '2026-01-31' });
  assert.deepEqual(dateRangeParams('', '2026-01-31', { from: 'from', to: 'to' }), { from: undefined, to: '2026-01-31' });
  assert.deepEqual(dateRangeParams('garbage', ''), { fromDate: undefined, toDate: undefined });
});

test('countDateFilters counts the ends in use', () => {
  assert.equal(countDateFilters('', ''), 0);
  assert.equal(countDateFilters('2026-01-01', ''), 1);
  assert.equal(countDateFilters('2026-01-01', '2026-01-31'), 2);
});
