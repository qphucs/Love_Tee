import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_LOVE_REVIVES,
  applyHeartCheckIn,
  applyLoveRevive,
  createInitialStreak,
  evaluateStreakState,
  getDayKey,
  shiftDayKey,
} from './loveStreak.js';

const NOW = new Date('2026-11-28T03:00:00Z'); // 10:00 VN (UTC+7) -> 2026-11-28
const TODAY = getDayKey(NOW);
const YESTERDAY = shiftDayKey(TODAY, -1);
const TWO_DAYS_AGO = shiftDayKey(TODAY, -2);

test('day key uses UTC+7 cleanly', () => {
  assert.equal(TODAY, '2026-11-28');
  assert.equal(YESTERDAY, '2026-11-27');
  assert.equal(TWO_DAYS_AGO, '2026-11-26');
});

test('both partners must send a heart in the same day to grow the streak', () => {
  let streak = createInitialStreak();
  const first = applyHeartCheckIn(streak, 4, 5, NOW);
  assert.equal(first.alreadyCheckedToday, false);
  assert.equal(first.justCompletedToday, false);
  assert.equal(first.state.myCheckedToday, true);
  assert.equal(first.state.partnerCheckedToday, false);
  assert.equal(first.state.count, 0);

  // Repeat click by same partner is idempotent
  const repeat = applyHeartCheckIn(first.nextStreak, 4, 5, NOW);
  assert.equal(repeat.alreadyCheckedToday, true);
  assert.equal(repeat.state.count, 0);

  // Second partner clicks -> mutual complete, streak becomes 1
  const second = applyHeartCheckIn(first.nextStreak, 5, 4, NOW);
  assert.equal(second.justCompletedToday, true);
  assert.equal(second.state.bothCheckedToday, true);
  assert.equal(second.state.status, 'completed_today');
  assert.equal(second.state.count, 1);

  // Next day increment from 1 -> 2
  const tomorrow = new Date('2026-11-29T04:00:00Z');
  const d2a = applyHeartCheckIn(second.nextStreak, 4, 5, tomorrow);
  const d2b = applyHeartCheckIn(d2a.nextStreak, 5, 4, tomorrow);
  assert.equal(d2b.state.count, 2);
});

test('missing 1 full day breaks the streak until revived', () => {
  const brokenSeed = createInitialStreak({
    count: 18,
    bestCount: 18,
    lastCompletedDay: TWO_DAYS_AGO,
    revivesUsed: 0,
  });
  const state = evaluateStreakState(brokenSeed, 4, 5, NOW);
  assert.equal(state.status, 'broken');
  assert.equal(state.count, 0);
  assert.equal(state.lostCount, 18);
  assert.equal(state.canRevive, true);
  assert.equal(state.revivesRemaining, MAX_LOVE_REVIVES);

  const revived = applyLoveRevive(brokenSeed, 4, 5, NOW);
  assert.equal(revived.ok, true);
  assert.equal(revived.restoredCount, 18);
  assert.equal(revived.revivesRemaining, 4);
  assert.equal(revived.state.status, 'active');
  assert.equal(revived.state.count, 18);

  // Completing today after revive bumps 18 -> 19
  const p1 = applyHeartCheckIn(revived.nextStreak, 4, 5, NOW);
  const p2 = applyHeartCheckIn(p1.nextStreak, 5, 4, NOW);
  assert.equal(p2.state.count, 19);
});

test('cannot revive once all 5 love revives are exhausted', () => {
  const exhaustedSeed = createInitialStreak({
    count: 25,
    bestCount: 25,
    lastCompletedDay: TWO_DAYS_AGO,
    revivesUsed: 5,
  });
  const state = evaluateStreakState(exhaustedSeed, 4, 5, NOW);
  assert.equal(state.status, 'broken');
  assert.equal(state.revivesRemaining, 0);
  assert.equal(state.canRevive, false);
  assert.equal(state.revivesExhausted, true);

  const attempt = applyLoveRevive(exhaustedSeed, 4, 5, NOW);
  assert.equal(attempt.ok, false);
  assert.match(attempt.error, /hết 5 lượt/);

  // New mutual check-in restarts at 1 instead of restoring 25
  const p1 = applyHeartCheckIn(exhaustedSeed, 4, 5, NOW);
  const p2 = applyHeartCheckIn(p1.nextStreak, 5, 4, NOW);
  assert.equal(p2.state.count, 1);
  assert.equal(p2.state.lostCount, 0);
});

test('daily love notes are recorded and evaluated correctly', () => {
  let streak = createInitialStreak();
  const res1 = applyHeartCheckIn(streak, 4, 5, NOW, 'Nhớ cậu nhiều lắm ❤️');
  assert.equal(res1.state.myNote, 'Nhớ cậu nhiều lắm ❤️');
  assert.equal(res1.state.partnerNote, '');

  const res2 = applyHeartCheckIn(res1.nextStreak, 5, 4, NOW, 'Hôm nay vui quá!');
  const state4 = evaluateStreakState(res2.nextStreak, 4, 5, NOW);
  assert.equal(state4.myNote, 'Nhớ cậu nhiều lắm ❤️');
  assert.equal(state4.partnerNote, 'Hôm nay vui quá!');
});

