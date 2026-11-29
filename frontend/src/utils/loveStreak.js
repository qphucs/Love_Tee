export const MAX_LOVE_REVIVES = 5;

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Deterministic YYYY-MM-DD key in UTC+7 (Asia/Ho_Chi_Minh).
 */
export function getDayKey(dateInput = new Date()) {
  const ms = dateInput instanceof Date ? dateInput.getTime() : new Date(dateInput).getTime();
  const safeMs = Number.isFinite(ms) ? ms : Date.now();
  return new Date(safeMs + VN_OFFSET_MS).toISOString().slice(0, 10);
}

/**
 * Shifts a YYYY-MM-DD day key by an integer number of days.
 */
export function shiftDayKey(dayKey, deltaDays) {
  const [y, m, d] = String(dayKey || '').split('-').map(Number);
  if (!y || !m || !d) return getDayKey();
  const utcMs = Date.UTC(y, m - 1, d) + deltaDays * DAY_MS;
  return new Date(utcMs).toISOString().slice(0, 10);
}

/**
 * Milliseconds remaining until midnight UTC+7 for the current day.
 */
export function getMsUntilDayEnd(now = new Date()) {
  const ms = now instanceof Date ? now.getTime() : new Date(now).getTime();
  const vnMs = ms + VN_OFFSET_MS;
  const remainder = vnMs % DAY_MS;
  return Math.max(0, DAY_MS - remainder);
}

export function createInitialStreak(overrides = {}) {
  return {
    count: 0,
    bestCount: 0,
    lastCompletedDay: null,
    lostCount: 0,
    revivesUsed: 0,
    maxRevives: MAX_LOVE_REVIVES,
    checkInsByDay: {},
    brokenDays: [],
    revivedDays: [],
    revivedAt: null,
    ...overrides,
  };
}

/**
 * Evaluates live streak status for a signed-in member and their partner.
 * Rule: if neither completed yesterday nor today while a streak > 0 existed,
 * the streak breaks ("broken") and can be restored using 1 of 5 love revives.
 */
export function evaluateStreakState(rawStreak, myCustomerId, partnerCustomerId, now = new Date()) {
  const base = createInitialStreak(rawStreak);
  const todayKey = getDayKey(now);
  const yesterdayKey = shiftDayKey(todayKey, -1);

  const todayEntries = Array.isArray(base.checkInsByDay?.[todayKey]) ? base.checkInsByDay[todayKey] : [];
  const myEntry = todayEntries.find((e) => Number(e.customerId) === Number(myCustomerId)) || null;
  const partnerEntry = todayEntries.find((e) => Number(e.customerId) === Number(partnerCustomerId)) || null;

  const myCheckedToday = Boolean(myEntry);
  const partnerCheckedToday = Boolean(partnerEntry);
  const bothCheckedToday = myCheckedToday && partnerCheckedToday;

  const maxRevives = Number.isFinite(base.maxRevives) ? Math.max(1, Number(base.maxRevives)) : MAX_LOVE_REVIVES;
  const revivesUsed = Math.min(maxRevives, Math.max(0, Number(base.revivesUsed) || 0));
  const revivesRemaining = Math.max(0, maxRevives - revivesUsed);

  let status = 'new';
  let currentCount = 0;
  let lostCount = Math.max(0, Number(base.lostCount) || 0);

  if (base.count > 0) {
    const alive = base.lastCompletedDay === todayKey || base.lastCompletedDay === yesterdayKey;
    if (alive) {
      status = bothCheckedToday || base.lastCompletedDay === todayKey ? 'completed_today' : 'active';
      currentCount = Number(base.count);
      lostCount = 0;
    } else {
      status = 'broken';
      currentCount = 0;
      lostCount = Math.max(lostCount, Number(base.count));
    }
  } else if (lostCount > 0) {
    status = 'broken';
    currentCount = 0;
  }

  const canRevive = status === 'broken' && lostCount > 0 && revivesRemaining > 0;
  const revivesExhausted = status === 'broken' && revivesRemaining === 0;

  const myNote = myEntry?.note || '';
  const partnerNote = partnerEntry?.note || '';

  return {
    count: currentCount,
    bestCount: Math.max(Number(base.bestCount) || 0, currentCount, lostCount),
    lostCount,
    status,
    todayKey,
    yesterdayKey,
    lastCompletedDay: base.lastCompletedDay || null,
    myCheckedToday,
    myCheckedAt: myEntry?.at || null,
    myNote,
    partnerCheckedToday,
    partnerCheckedAt: partnerEntry?.at || null,
    partnerNote,
    bothCheckedToday,
    revivesUsed,
    maxRevives,
    revivesRemaining,
    canRevive,
    revivesExhausted,
    revivedAt: base.revivedAt || null,
    msUntilDayEnd: getMsUntilDayEnd(now),
    checkInsByDay: base.checkInsByDay || {},
    brokenDays: base.brokenDays || [],
    revivedDays: base.revivedDays || [],
  };
}

/**
 * Records a heart check-in and optional daily love note for today. If both partners have clicked today, increments the streak.
 */
export function applyHeartCheckIn(rawStreak, actorCustomerId, partnerCustomerId, now = new Date(), note = '') {
  const base = createInitialStreak(rawStreak);
  const currentState = evaluateStreakState(base, actorCustomerId, partnerCustomerId, now);
  const { todayKey, yesterdayKey } = currentState;

  const trimmedNote = String(note || '').trim();
  const prevDayEntries = Array.isArray(base.checkInsByDay?.[todayKey]) ? [...base.checkInsByDay[todayKey]] : [];

  if (currentState.myCheckedToday) {
    const existingIndex = prevDayEntries.findIndex((e) => Number(e.customerId) === Number(actorCustomerId));
    let nextEntries = prevDayEntries;
    if (existingIndex >= 0 && trimmedNote) {
      nextEntries = [...prevDayEntries];
      nextEntries[existingIndex] = {
        ...nextEntries[existingIndex],
        note: trimmedNote,
      };
    }
    const nextCheckInsByDay = { ...base.checkInsByDay, [todayKey]: nextEntries };
    const nextStreak = { ...base, checkInsByDay: nextCheckInsByDay };
    return {
      nextStreak,
      alreadyCheckedToday: true,
      justCompletedToday: false,
      state: evaluateStreakState(nextStreak, actorCustomerId, partnerCustomerId, now),
    };
  }

  const nextEntries = [
    ...prevDayEntries,
    {
      customerId: Number(actorCustomerId),
      at: new Date(now).toISOString(),
      note: trimmedNote,
    },
  ];
  const nextCheckInsByDay = { ...base.checkInsByDay, [todayKey]: nextEntries };

  const partnerChecked = nextEntries.some((e) => Number(e.customerId) === Number(partnerCustomerId));
  let nextCount = base.count;
  let nextLostCount = currentState.status === 'broken' ? currentState.lostCount : 0;
  let nextLastCompletedDay = base.lastCompletedDay;
  let justCompletedToday = false;

  if (partnerChecked) {
    justCompletedToday = base.lastCompletedDay !== todayKey;
    if (base.lastCompletedDay === yesterdayKey && base.count > 0) {
      nextCount = Number(base.count) + 1;
      nextLostCount = 0;
    } else if (base.lastCompletedDay === todayKey && base.count > 0) {
      nextCount = Number(base.count);
      nextLostCount = 0;
    } else {
      nextCount = 1;
      nextLostCount = 0;
    }
    nextLastCompletedDay = todayKey;
  } else if (currentState.status === 'broken') {
    nextCount = 0;
    nextLostCount = currentState.lostCount;
  }

  const nextStreak = {
    ...base,
    count: nextCount,
    bestCount: Math.max(Number(base.bestCount) || 0, nextCount, nextLostCount),
    lastCompletedDay: nextLastCompletedDay,
    lostCount: nextLostCount,
    checkInsByDay: nextCheckInsByDay,
  };

  return {
    nextStreak,
    alreadyCheckedToday: false,
    justCompletedToday,
    state: evaluateStreakState(nextStreak, actorCustomerId, partnerCustomerId, now),
  };
}

/**
 * Consumes 1 love revive (out of 5 max) to restore a broken streak.
 */
export function applyLoveRevive(rawStreak, myCustomerId, partnerCustomerId, now = new Date()) {
  const base = createInitialStreak(rawStreak);
  const currentState = evaluateStreakState(base, myCustomerId, partnerCustomerId, now);

  if (currentState.status !== 'broken' || currentState.lostCount <= 0) {
    return {
      ok: false,
      error: 'Chuỗi ngày yêu đang hoạt động, chưa cần hồi sinh.',
      nextStreak: base,
      state: currentState,
    };
  }

  if (currentState.revivesRemaining <= 0) {
    return {
      ok: false,
      error: `Hai bạn đã dùng hết ${currentState.maxRevives} lượt hồi sinh tình yêu, không thể khôi phục chuỗi cũ nữa.`,
      nextStreak: base,
      state: currentState,
    };
  }

  const restoredBase = currentState.lostCount;
  const bothDoneToday = currentState.bothCheckedToday;
  const nextCount = bothDoneToday ? restoredBase + 1 : restoredBase;
  const nextLastCompletedDay = bothDoneToday ? currentState.todayKey : currentState.yesterdayKey;
  const nextRevivesUsed = currentState.revivesUsed + 1;

  const nextStreak = {
    ...base,
    count: nextCount,
    bestCount: Math.max(Number(base.bestCount) || 0, nextCount),
    lastCompletedDay: nextLastCompletedDay,
    lostCount: 0,
    revivesUsed: nextRevivesUsed,
    revivedAt: new Date(now).toISOString(),
    revivedDays: Array.from(new Set([...(base.revivedDays || []), currentState.todayKey])),
    brokenDays: Array.from(new Set([...(base.brokenDays || []), currentState.yesterdayKey])),
  };

  return {
    ok: true,
    restoredCount: nextCount,
    revivesRemaining: currentState.maxRevives - nextRevivesUsed,
    nextStreak,
    state: evaluateStreakState(nextStreak, myCustomerId, partnerCustomerId, now),
  };
}

export function formatCountdownHoursMinutes(ms) {
  const totalMinutes = Math.max(0, Math.floor((Number(ms) || 0) / 60000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${hours} giờ ${String(minutes).padStart(2, '0')} phút`;
}
