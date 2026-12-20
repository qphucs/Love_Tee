import test from 'node:test';
import assert from 'node:assert/strict';
import { addMonths, monthGridDays, monthLabel, shortShift } from './week.js';

test('a month calendar covers whole weeks from Monday to Sunday', () => {
  const days = monthGridDays('2026-12-01'); // 1/12/2026 is a Tuesday, 31/12 a Thursday
  assert.equal(days[0], '2026-11-30');
  assert.equal(days[days.length - 1], '2027-01-03');
  assert.equal(days.length % 7, 0);
});

test('month moves and labels', () => {
  assert.equal(addMonths('2026-12-01', 1), '2027-01-01');
  assert.equal(addMonths('2026-01-01', -1), '2025-12-01');
  assert.equal(monthLabel('2026-12-01'), 'Tháng 12/2026');
  assert.equal(shortShift('Ca sáng'), 'Sáng');
});
