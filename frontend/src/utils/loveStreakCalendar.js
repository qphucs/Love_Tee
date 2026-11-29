import { getDayKey, shiftDayKey } from './loveStreak.js';

/**
 * Returns days for a monthly calendar grid (Monday-Sunday aligned).
 * Month is 0-indexed (0 = Jan, 11 = Dec) to match JavaScript Date convention.
 */
export function getCalendarGrid(year, month, todayKey = getDayKey()) {
  const firstDayOfMonth = new Date(Date.UTC(year, month, 1));
  const lastDayOfMonth = new Date(Date.UTC(year, month + 1, 0));
  
  // Day of week: 0 = Sun, 1 = Mon, ..., 6 = Sat -> Convert to Monday = 0, ..., Sunday = 6
  const startDayOfWeek = (firstDayOfMonth.getUTCDay() + 6) % 7;
  const daysInMonth = lastDayOfMonth.getUTCDate();
  
  const cells = [];

  // Previous month trailing days
  const prevMonthLastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  for (let i = startDayOfWeek - 1; i >= 0; i--) {
    const dayNum = prevMonthLastDay - i;
    const prevDate = new Date(Date.UTC(year, month - 1, dayNum));
    const dayKey = prevDate.toISOString().slice(0, 10);
    cells.push({
      year: prevDate.getUTCFullYear(),
      month: prevDate.getUTCMonth(),
      dayNumber: dayNum,
      dayKey,
      isCurrentMonth: false,
      isToday: dayKey === todayKey,
      isFuture: dayKey > todayKey,
    });
  }

  // Current month days
  for (let dayNum = 1; dayNum <= daysInMonth; dayNum++) {
    const currDate = new Date(Date.UTC(year, month, dayNum));
    const dayKey = currDate.toISOString().slice(0, 10);
    cells.push({
      year,
      month,
      dayNumber: dayNum,
      dayKey,
      isCurrentMonth: true,
      isToday: dayKey === todayKey,
      isFuture: dayKey > todayKey,
    });
  }

  // Next month leading days to complete the 7-column grid
  const remainingCells = (7 - (cells.length % 7)) % 7;
  for (let dayNum = 1; dayNum <= remainingCells; dayNum++) {
    const nextDate = new Date(Date.UTC(year, month + 1, dayNum));
    const dayKey = nextDate.toISOString().slice(0, 10);
    cells.push({
      year: nextDate.getUTCFullYear(),
      month: nextDate.getUTCMonth(),
      dayNumber: dayNum,
      dayKey,
      isCurrentMonth: false,
      isToday: dayKey === todayKey,
      isFuture: dayKey > todayKey,
    });
  }

  return cells;
}

/**
 * Evaluates the check-in and streak status for a specific day.
 */
export function getDayStreakDetail(dayKey, streak, myCustomerId, partnerCustomerId, todayKey = getDayKey()) {
  if (!dayKey || !streak) {
    return {
      status: 'empty',
      label: 'Chưa có dữ liệu',
      myEntry: null,
      partnerEntry: null,
      bothChecked: false,
      isBroken: false,
      isRevived: false,
      notes: [],
    };
  }

  const isFuture = dayKey > todayKey;
  const isToday = dayKey === todayKey;

  const dayEntries = Array.isArray(streak?.checkInsByDay?.[dayKey]) ? streak.checkInsByDay[dayKey] : [];
  const myEntry = dayEntries.find((e) => Number(e.customerId) === Number(myCustomerId)) || null;
  const partnerEntry = dayEntries.find((e) => Number(e.customerId) === Number(partnerCustomerId)) || null;

  const bothChecked = Boolean(myEntry && partnerEntry);
  const oneChecked = Boolean((myEntry && !partnerEntry) || (!myEntry && partnerEntry));
  
  // Check if day was marked as revived or broken in streak history
  const brokenDays = Array.isArray(streak?.brokenDays) ? streak.brokenDays : [];
  const revivedDays = Array.isArray(streak?.revivedDays) ? streak.revivedDays : [];

  const isBroken = brokenDays.includes(dayKey);
  const isRevived = revivedDays.includes(dayKey) || (streak?.revivedAt && streak.revivedAt.slice(0, 10) === dayKey);

  let status = 'none';
  let label = 'Chưa hoạt động';

  if (isFuture) {
    status = 'future';
    label = 'Chưa tới ngày';
  } else if (isRevived) {
    status = 'revived';
    label = 'Đã hồi sinh chuỗi';
  } else if (bothChecked) {
    status = 'completed';
    label = 'Chuỗi hoàn hảo';
  } else if (oneChecked) {
    if (isToday) {
      status = 'partial';
      label = myEntry ? 'Đang chờ người ấy' : 'Người ấy đang chờ bạn';
    } else {
      status = isBroken ? 'broken' : 'partial';
      label = isBroken ? 'Đứt chuỗi yêu' : 'Chỉ 1 người gửi tim';
    }
  } else if (isBroken) {
    status = 'broken';
    label = 'Đứt chuỗi yêu';
  } else if (!isToday) {
    status = 'missed';
    label = 'Không gửi tim';
  } else {
    status = 'pending';
    label = 'Chờ gửi tim hôm nay';
  }

  const notes = [];
  if (myEntry?.note) notes.push({ author: 'me', text: myEntry.note, at: myEntry.at });
  if (partnerEntry?.note) notes.push({ author: 'partner', text: partnerEntry.note, at: partnerEntry.at });

  return {
    dayKey,
    status,
    label,
    isToday,
    isFuture,
    myEntry,
    partnerEntry,
    bothChecked,
    oneChecked,
    isBroken,
    isRevived,
    notes,
  };
}

/**
 * Calculates aggregate stats for a specific month.
 */
export function getMonthStreakStats(year, month, streak, myCustomerId, partnerCustomerId, todayKey = getDayKey()) {
  const grid = getCalendarGrid(year, month, todayKey).filter((c) => c.isCurrentMonth);
  let completedDays = 0;
  let partialDays = 0;
  let brokenDays = 0;
  let revivedDays = 0;
  let pastDays = 0;

  grid.forEach((cell) => {
    if (!cell.isFuture) {
      pastDays++;
      const detail = getDayStreakDetail(cell.dayKey, streak, myCustomerId, partnerCustomerId, todayKey);
      if (detail.status === 'completed') completedDays++;
      else if (detail.status === 'revived') { completedDays++; revivedDays++; }
      else if (detail.status === 'partial') partialDays++;
      else if (detail.status === 'broken') brokenDays++;
    }
  });

  const completionRate = pastDays > 0 ? Math.round((completedDays / pastDays) * 100) : 0;

  return {
    pastDays,
    completedDays,
    partialDays,
    brokenDays,
    revivedDays,
    completionRate,
  };
}
