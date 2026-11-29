import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DAILY_CHECKIN_POINTS,
  applyDailyCheckIn,
  applyMissionClaim,
  applyOrderPointsAward,
  calculateOrderPoints,
  evaluateMissions,
  getLoyaltyTier,
} from './loyaltyPoints.js';

const NOW = new Date('2026-11-29T04:00:00Z'); // 11:00 UTC+7 (2026-11-29)

test('calculateOrderPoints awards 1 point per 10,000 VND excluding shipping', () => {
  const res = calculateOrderPoints({
    subtotalAmount: 998000,
    discountAmount: 50000,
    shippingFee: 30000,
    grandTotal: 978000,
  });
  assert.equal(res.eligibleAmount, 948000);
  assert.equal(res.points, 94);

  const small = calculateOrderPoints({ subtotalAmount: 9000, discountAmount: 0, shippingFee: 30000, grandTotal: 39000 });
  assert.equal(small.points, 0);
});

test('getLoyaltyTier computes current tier and remaining points to next tier', () => {
  assert.equal(getLoyaltyTier(0).key, 'new');
  const silver = getLoyaltyTier(150);
  assert.equal(silver.key, 'silver');
  assert.equal(silver.nextTierKey, 'gold');
  assert.equal(silver.pointsToNext, 150);
  assert.equal(silver.progressPercent, 25);

  const diamond = getLoyaltyTier(1200);
  assert.equal(diamond.key, 'diamond');
  assert.equal(diamond.nextTierKey, null);
  assert.equal(diamond.progressPercent, 100);
});

test('applyOrderPointsAward credits paid orders once and skips unpaid or cancelled', () => {
  const unpaid = applyOrderPointsAward({
    currentPoints: 100,
    transactions: [],
    awardedInvoiceIds: [],
    invoice: { invoiceId: 10, invoiceCode: 'HD10', invoiceStatus: 'pending', paymentStatus: 'unpaid', subtotalAmount: 500000 },
    now: NOW,
  });
  assert.equal(unpaid.awarded, false);
  assert.equal(unpaid.nextPoints, 100);

  const paid = applyOrderPointsAward({
    currentPoints: 100,
    transactions: [],
    awardedInvoiceIds: [],
    invoice: { invoiceId: 10, invoiceCode: 'HD10', invoiceStatus: 'pending', paymentStatus: 'paid', subtotalAmount: 500000 },
    now: NOW,
  });
  assert.equal(paid.awarded, true);
  assert.equal(paid.points, 50);
  assert.equal(paid.nextPoints, 150);
  assert.equal(paid.transactions.length, 1);

  const duplicate = applyOrderPointsAward({
    currentPoints: paid.nextPoints,
    transactions: paid.transactions,
    awardedInvoiceIds: paid.awardedInvoiceIds,
    invoice: { invoiceId: 10, invoiceCode: 'HD10', invoiceStatus: 'completed', paymentStatus: 'paid', subtotalAmount: 500000 },
    now: NOW,
  });
  assert.equal(duplicate.awarded, false);
  assert.equal(duplicate.nextPoints, 150);
});

test('daily check-in awards once per day and resets on the next day', () => {
  const first = applyDailyCheckIn({
    lastCheckInDay: null,
    claimedKeys: [],
    currentPoints: 50,
    transactions: [],
    now: NOW,
  });
  assert.equal(first.alreadyCheckedIn, false);
  assert.equal(first.awardedPoints, DAILY_CHECKIN_POINTS);
  assert.equal(first.nextPoints, 60);

  const repeat = applyDailyCheckIn({
    lastCheckInDay: first.nextCheckInDay,
    claimedKeys: first.claimedKeys,
    currentPoints: first.nextPoints,
    transactions: first.transactions,
    now: NOW,
  });
  assert.equal(repeat.alreadyCheckedIn, true);
  assert.equal(repeat.nextPoints, 60);

  const tomorrow = new Date('2026-11-30T04:00:00Z');
  const nextDay = applyDailyCheckIn({
    lastCheckInDay: first.nextCheckInDay,
    claimedKeys: first.claimedKeys,
    currentPoints: first.nextPoints,
    transactions: first.transactions,
    now: tomorrow,
  });
  assert.equal(nextDay.alreadyCheckedIn, false);
  assert.equal(nextDay.nextPoints, 70);
});

test('evaluateMissions and applyMissionClaim enforce completion and single-claim', () => {
  const stats = {
    lastCheckInDay: null,
    todayLoveHeartCount: 1,
    paidOrdersCount: 2,
    totalPaidSpend: 950000,
    hasCompleteProfile: true,
    hasActiveCouple: true,
  };
  const evaluated = evaluateMissions(stats, [], NOW);
  const heart = evaluated.missions.find((m) => m.id === 'daily_love_heart');
  const threeOrders = evaluated.missions.find((m) => m.id === 'three_paid_orders');
  assert.equal(heart.claimable, true);
  assert.equal(threeOrders.completed, false);
  assert.equal(threeOrders.progress, 2);

  const failClaim = applyMissionClaim({
    missionId: 'three_paid_orders',
    stats,
    claimedKeys: [],
    currentPoints: 100,
    transactions: [],
    now: NOW,
  });
  assert.equal(failClaim.ok, false);

  const okClaim = applyMissionClaim({
    missionId: 'daily_love_heart',
    stats,
    claimedKeys: [],
    currentPoints: 100,
    transactions: [],
    now: NOW,
  });
  assert.equal(okClaim.ok, true);
  assert.equal(okClaim.awardedPoints, 15);
  assert.equal(okClaim.nextPoints, 115);

  const repeatClaim = applyMissionClaim({
    missionId: 'daily_love_heart',
    stats,
    claimedKeys: okClaim.claimedKeys,
    currentPoints: okClaim.nextPoints,
    transactions: okClaim.transactions,
    now: NOW,
  });
  assert.equal(repeatClaim.ok, false);
});
