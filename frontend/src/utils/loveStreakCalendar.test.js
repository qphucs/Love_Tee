import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getCalendarGrid,
  getDayStreakDetail,
  getMonthStreakStats,
} from './loveStreakCalendar.js';

test('getCalendarGrid generates full Monday-aligned grid with correct current month days', () => {
  // November 2026: 30 days. Nov 1, 2026 is Sunday -> start index should be 6
  const grid = getCalendarGrid(2026, 10, '2026-11-28');
  assert.equal(grid.length % 7, 0, 'Grid must be a multiple of 7');
  
  const currentMonthCells = grid.filter((c) => c.isCurrentMonth);
  assert.equal(currentMonthCells.length, 30, 'November has 30 days');

  const todayCell = grid.find((c) => c.dayKey === '2026-11-28');
  assert.ok(todayCell, 'Today cell must exist');
  assert.equal(todayCell.isToday, true);
  assert.equal(todayCell.isFuture, false);

  const futureCell = grid.find((c) => c.dayKey === '2026-11-29');
  assert.equal(futureCell.isFuture, true);
});

test('getDayStreakDetail correctly identifies completed, partial, broken, and revived status', () => {
  const streak = {
    checkInsByDay: {
      '2026-11-25': [
        { customerId: 4, at: '2026-11-25T08:00:00Z', note: 'Yêu em' },
        { customerId: 5, at: '2026-11-25T09:00:00Z', note: 'Yêu anh' },
      ],
      '2026-11-26': [
        { customerId: 4, at: '2026-11-26T08:00:00Z', note: 'Chờ em gửi tim' },
      ],
    },
    brokenDays: ['2026-11-20'],
    revivedDays: ['2026-11-21'],
  };

  // Completed day
  const d25 = getDayStreakDetail('2026-11-25', streak, 4, 5, '2026-11-28');
  assert.equal(d25.status, 'completed');
  assert.equal(d25.bothChecked, true);
  assert.equal(d25.notes.length, 2);

  // Partial past day
  const d26 = getDayStreakDetail('2026-11-26', streak, 4, 5, '2026-11-28');
  assert.equal(d26.status, 'partial');
  assert.equal(d26.myEntry?.note, 'Chờ em gửi tim');
  assert.equal(d26.partnerEntry, null);

  // Broken day
  const d20 = getDayStreakDetail('2026-11-20', streak, 4, 5, '2026-11-28');
  assert.equal(d20.status, 'broken');
  assert.equal(d20.isBroken, true);

  // Revived day
  const d21 = getDayStreakDetail('2026-11-21', streak, 4, 5, '2026-11-28');
  assert.equal(d21.status, 'revived');
  assert.equal(d21.isRevived, true);

  // Future day
  const dFuture = getDayStreakDetail('2026-11-30', streak, 4, 5, '2026-11-28');
  assert.equal(dFuture.status, 'future');
  assert.equal(dFuture.isFuture, true);
});

test('getMonthStreakStats calculates accurate completion rate and aggregates', () => {
  const streak = {
    checkInsByDay: {
      '2026-11-01': [{ customerId: 4 }, { customerId: 5 }],
      '2026-11-02': [{ customerId: 4 }, { customerId: 5 }],
      '2026-11-03': [{ customerId: 4 }],
    },
    brokenDays: ['2026-11-04'],
  };

  const stats = getMonthStreakStats(2026, 10, streak, 4, 5, '2026-11-05');
  assert.equal(stats.completedDays, 2);
  assert.equal(stats.partialDays, 1);
  assert.equal(stats.brokenDays, 1);
  assert.ok(stats.completionRate > 0 && stats.completionRate <= 100);
});
