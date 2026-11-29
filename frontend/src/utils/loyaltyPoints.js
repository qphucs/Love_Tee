import { getDayKey } from './loveStreak.js';

export const POINTS_PER_UNIT_VND = 10000;
export const DAILY_CHECKIN_POINTS = 10;

export const LOYALTY_TIERS = [
  { key: 'new', name: 'Thành viên Mới', minPoints: 0, benefitText: 'Tích 1 điểm cho mỗi 10.000₫ giá trị đơn hàng' },
  { key: 'silver', name: 'Thành viên Bạc', minPoints: 100, benefitText: 'Ưu tiên mở khóa nhiệm vụ thưởng định kỳ' },
  { key: 'gold', name: 'Thành viên Vàng', minPoints: 300, benefitText: 'Tặng kèm ưu đãi đặc biệt dịp kỷ niệm Couple' },
  { key: 'diamond', name: 'Thành viên Kim Cương', minPoints: 800, benefitText: 'Đặc quyền thành viên thân thiết nhất LoveTee' },
];

export const LOYALTY_MISSIONS = [
  {
    id: 'daily_checkin',
    group: 'daily',
    frequency: 'daily',
    title: 'Điểm danh mỗi ngày',
    description: 'Mở khóa điểm danh hàng ngày để duy trì thói quen tích điểm.',
    rewardPoints: DAILY_CHECKIN_POINTS,
    target: 1,
    actionLabel: 'Điểm danh ngay',
    actionTo: null,
  },
  {
    id: 'daily_love_heart',
    group: 'daily',
    frequency: 'daily',
    title: 'Thả tim Love Day hôm nay',
    description: 'Gửi một nhịp tim cho người ấy tại trang Love Day trong ngày.',
    rewardPoints: 15,
    target: 1,
    actionLabel: 'Đến Love Day',
    actionTo: '/loveday',
  },
  {
    id: 'first_paid_order',
    group: 'shopping',
    frequency: 'once',
    title: 'Đơn hàng đầu tiên',
    description: 'Hoàn tất thanh toán ít nhất 1 đơn hàng LoveTee online hoặc tại quầy.',
    rewardPoints: 30,
    target: 1,
    actionLabel: 'Mua sắm ngay',
    actionTo: '/products',
  },
  {
    id: 'three_paid_orders',
    group: 'shopping',
    frequency: 'once',
    title: 'Tín đồ áo đôi (3 đơn)',
    description: 'Sở hữu tổng cộng 3 đơn hàng đã thanh toán thành công.',
    rewardPoints: 80,
    target: 3,
    actionLabel: 'Xem sản phẩm',
    actionTo: '/products',
  },
  {
    id: 'spend_1m',
    group: 'shopping',
    frequency: 'once',
    title: 'Chi tiêu đạt 1.000.000₫',
    description: 'Tổng chi tiêu từ các đơn hàng đã thanh toán đạt 1.000.000₫.',
    rewardPoints: 100,
    target: 1000000,
    actionLabel: 'Mua sắm ngay',
    actionTo: '/products',
  },
  {
    id: 'profile_complete',
    group: 'engagement',
    frequency: 'once',
    title: 'Hoàn thiện hồ sơ cá nhân',
    description: 'Cập nhật đầy đủ họ tên và số điện thoại trong hồ sơ thành viên.',
    rewardPoints: 20,
    target: 1,
    actionLabel: 'Cập nhật hồ sơ',
    actionTo: '/me/profile',
  },
  {
    id: 'couple_linked',
    group: 'engagement',
    frequency: 'once',
    title: 'Kết nối hồ sơ Couple',
    description: 'Ghép đôi cùng người ấy bằng ID LoveTee để lưu giữ ngày yêu.',
    rewardPoints: 40,
    target: 1,
    actionLabel: 'Ghép đôi ngay',
    actionTo: '/me/couple',
  },
];

/**
 * Calculates loyalty points earned for an order (merchandise spend after discounts, excluding shipping).
 */
export function calculateOrderPoints(order = {}) {
  const subtotal = Number(order.subtotalAmount ?? order.subtotal ?? 0);
  const discount = Number(order.discountAmount ?? order.discount ?? 0);
  const customFee = Number(order.customizationFee ?? 0);
  const shippingFee = Number(order.shippingFee ?? 0);
  const grandTotal = Number(order.grandTotal ?? order.totalAmount ?? 0);

  let eligibleAmount = 0;
  if (subtotal > 0) {
    eligibleAmount = Math.max(0, subtotal + customFee - discount);
  } else {
    eligibleAmount = Math.max(0, grandTotal - shippingFee);
  }

  const points = Math.floor(eligibleAmount / POINTS_PER_UNIT_VND);
  return {
    points: Math.max(0, points),
    eligibleAmount,
    unitVnd: POINTS_PER_UNIT_VND,
  };
}

/**
 * Resolves membership tier and progress toward the next tier from total points.
 */
export function getLoyaltyTier(totalPoints = 0) {
  const points = Math.max(0, Math.floor(Number(totalPoints) || 0));
  let currentIndex = 0;
  for (let i = 0; i < LOYALTY_TIERS.length; i += 1) {
    if (points >= LOYALTY_TIERS[i].minPoints) {
      currentIndex = i;
    }
  }
  const current = LOYALTY_TIERS[currentIndex];
  const next = LOYALTY_TIERS[currentIndex + 1] || null;
  if (!next) {
    return {
      ...current,
      currentPoints: points,
      nextTierKey: null,
      nextTierName: null,
      nextThreshold: null,
      pointsToNext: 0,
      progressPercent: 100,
    };
  }
  const span = Math.max(1, next.minPoints - current.minPoints);
  const gainedInTier = Math.max(0, points - current.minPoints);
  return {
    ...current,
    currentPoints: points,
    nextTierKey: next.key,
    nextTierName: next.name,
    nextThreshold: next.minPoints,
    pointsToNext: Math.max(0, next.minPoints - points),
    progressPercent: Math.min(100, Math.round((gainedInTier / span) * 100)),
  };
}

export function getMissionClaimKey(mission, dayKey) {
  return mission.frequency === 'daily' ? `${mission.id}:${dayKey}` : mission.id;
}

function resolveMissionProgress(missionId, stats = {}, dayKey) {
  switch (missionId) {
    case 'daily_checkin':
      return stats.lastCheckInDay === dayKey ? 1 : 0;
    case 'daily_love_heart':
      return (Number(stats.todayLoveHeartCount) || 0) >= 1 ? 1 : 0;
    case 'first_paid_order':
    case 'three_paid_orders':
      return Math.max(0, Number(stats.paidOrdersCount) || 0);
    case 'spend_1m':
      return Math.max(0, Number(stats.totalPaidSpend) || 0);
    case 'profile_complete':
      return stats.hasCompleteProfile ? 1 : 0;
    case 'couple_linked':
      return stats.hasActiveCouple ? 1 : 0;
    default:
      return 0;
  }
}

/**
 * Evaluates all loyalty missions against live user stats and claimed keys.
 */
export function evaluateMissions(stats = {}, claimedKeys = [], now = new Date()) {
  const dayKey = getDayKey(now);
  const claimedSet = claimedKeys instanceof Set ? claimedKeys : new Set(claimedKeys || []);

  const missions = LOYALTY_MISSIONS.map((mission) => {
    const rawProgress = resolveMissionProgress(mission.id, stats, dayKey);
    const progress = Math.min(mission.target, rawProgress);
    const progressPercent = Math.min(100, Math.round((progress / Math.max(1, mission.target)) * 100));
    const claimKey = getMissionClaimKey(mission, dayKey);
    const completed = progress >= mission.target;
    const claimed = claimedSet.has(claimKey);
    const claimable = mission.id !== 'daily_checkin' && completed && !claimed;
    return {
      ...mission,
      progress,
      progressPercent,
      completed,
      claimed,
      claimable,
      claimKey,
    };
  });

  const claimableCount = missions.filter((m) => m.claimable).length;
  return {
    dayKey,
    missions,
    claimableCount,
  };
}

/**
 * Idempotently credits purchase points for a paid invoice.
 */
export function applyOrderPointsAward({
  currentPoints = 0,
  transactions = [],
  awardedInvoiceIds = [],
  invoice = {},
  now = new Date(),
}) {
  const invoiceId = Number(invoice.invoiceId);
  const awardedSet = new Set((awardedInvoiceIds || []).map(Number));
  const status = String(invoice.invoiceStatus || invoice.status || '').toLowerCase();
  const paymentStatus = String(invoice.paymentStatus || '').toLowerCase();

  if (!invoiceId || awardedSet.has(invoiceId)) {
    return { awarded: false, reason: 'already_awarded', points: 0, nextPoints: Number(currentPoints) || 0, transactions, awardedInvoiceIds: [...awardedSet] };
  }
  if (paymentStatus !== 'paid' || status === 'cancelled' || status === 'refunded') {
    return { awarded: false, reason: 'not_eligible', points: 0, nextPoints: Number(currentPoints) || 0, transactions, awardedInvoiceIds: [...awardedSet] };
  }

  const { points } = calculateOrderPoints(invoice);
  if (points <= 0) {
    awardedSet.add(invoiceId);
    return { awarded: false, reason: 'zero_points', points: 0, nextPoints: Number(currentPoints) || 0, transactions, awardedInvoiceIds: [...awardedSet] };
  }

  const nextPoints = (Number(currentPoints) || 0) + points;
  const nowIso = now instanceof Date ? now.toISOString() : new Date(now).toISOString();
  const channelLabel = invoice.invoiceChannel === 'pos' ? 'tại quầy' : 'online';
  const tx = {
    transactionId: `pts_ord_${invoiceId}_${Date.now()}`,
    type: 'purchase_earn',
    typeLabel: 'Tích điểm mua hàng',
    points,
    balanceAfter: nextPoints,
    referenceCode: invoice.invoiceCode || `HD${invoiceId}`,
    note: `Đơn ${channelLabel} ${invoice.invoiceCode || `#${invoiceId}`} đã thanh toán`,
    createdAt: nowIso,
  };
  awardedSet.add(invoiceId);

  return {
    awarded: true,
    reason: null,
    points,
    nextPoints,
    transaction: tx,
    transactions: [tx, ...(transactions || [])],
    awardedInvoiceIds: [...awardedSet],
  };
}

/**
 * Records daily attendance check-in once per UTC+7 day and credits DAILY_CHECKIN_POINTS.
 */
export function applyDailyCheckIn({
  lastCheckInDay = null,
  claimedKeys = [],
  currentPoints = 0,
  transactions = [],
  now = new Date(),
}) {
  const dayKey = getDayKey(now);
  const claimedSet = new Set(claimedKeys || []);
  const mission = LOYALTY_MISSIONS.find((m) => m.id === 'daily_checkin');
  const claimKey = getMissionClaimKey(mission, dayKey);

  if (lastCheckInDay === dayKey || claimedSet.has(claimKey)) {
    return {
      ok: true,
      alreadyCheckedIn: true,
      awardedPoints: 0,
      nextCheckInDay: dayKey,
      nextPoints: Number(currentPoints) || 0,
      claimedKeys: [...claimedSet],
      transactions,
    };
  }

  const nextPoints = (Number(currentPoints) || 0) + DAILY_CHECKIN_POINTS;
  const nowIso = now instanceof Date ? now.toISOString() : new Date(now).toISOString();
  const tx = {
    transactionId: `pts_chk_${dayKey}_${Date.now()}`,
    type: 'daily_checkin',
    typeLabel: 'Điểm danh hằng ngày',
    points: DAILY_CHECKIN_POINTS,
    balanceAfter: nextPoints,
    referenceCode: dayKey,
    note: `Điểm danh ngày ${dayKey}`,
    createdAt: nowIso,
  };
  claimedSet.add(claimKey);

  return {
    ok: true,
    alreadyCheckedIn: false,
    awardedPoints: DAILY_CHECKIN_POINTS,
    nextCheckInDay: dayKey,
    nextPoints,
    claimedKeys: [...claimedSet],
    transaction: tx,
    transactions: [tx, ...(transactions || [])],
  };
}

/**
 * Claims reward points for a completed mission once (or once per day for daily missions).
 */
export function applyMissionClaim({
  missionId,
  stats = {},
  claimedKeys = [],
  currentPoints = 0,
  transactions = [],
  now = new Date(),
}) {
  if (missionId === 'daily_checkin') {
    return applyDailyCheckIn({
      lastCheckInDay: stats.lastCheckInDay,
      claimedKeys,
      currentPoints,
      transactions,
      now,
    });
  }

  const evaluation = evaluateMissions(stats, claimedKeys, now);
  const targetMission = evaluation.missions.find((m) => m.id === missionId);
  if (!targetMission) {
    return { ok: false, error: 'Không tìm thấy nhiệm vụ này.' };
  }
  if (!targetMission.completed) {
    return { ok: false, error: 'Nhiệm vụ chưa hoàn thành để nhận thưởng.' };
  }
  if (targetMission.claimed) {
    return { ok: false, error: 'Bạn đã nhận thưởng cho nhiệm vụ này rồi.' };
  }

  const nextPoints = (Number(currentPoints) || 0) + targetMission.rewardPoints;
  const nowIso = now instanceof Date ? now.toISOString() : new Date(now).toISOString();
  const tx = {
    transactionId: `pts_msn_${missionId}_${Date.now()}`,
    type: 'mission_reward',
    typeLabel: 'Thưởng nhiệm vụ',
    points: targetMission.rewardPoints,
    balanceAfter: nextPoints,
    referenceCode: missionId,
    note: `Hoàn thành nhiệm vụ: ${targetMission.title}`,
    createdAt: nowIso,
  };
  const nextClaimed = [...new Set([...(claimedKeys || []), targetMission.claimKey])];

  return {
    ok: true,
    awardedPoints: targetMission.rewardPoints,
    missionTitle: targetMission.title,
    nextPoints,
    claimedKeys: nextClaimed,
    transaction: tx,
    transactions: [tx, ...(transactions || [])],
  };
}
