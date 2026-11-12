import toast from '../components/feedback/toastStore';

/**
 * Common anniversary milestones in days and yearly intervals.
 */
export const ANNIVERSARY_MILESTONES = [
  { days: 30, title: '1 tháng yêu nhau', emoji: '💌', celebration: 'Chúc mừng kỷ niệm 1 tháng ngọt ngào!' },
  { days: 50, title: '50 ngày bên nhau', emoji: '🌸', celebration: 'Chúc mừng hai bạn đã đồng hành 50 ngày đáng nhớ!' },
  { days: 100, title: '100 ngày yêu nhau', emoji: '💖', celebration: 'Chúc mừng cột mốc 100 ngày tình yêu rực rỡ!' },
  { days: 200, title: '200 ngày bên nhau', emoji: '✨', celebration: 'Chúc mừng kỷ niệm 200 ngày ngập tràn yêu thương!' },
  { days: 300, title: '300 ngày gắn bó', emoji: '🎀', celebration: '300 ngày bên nhau thật tuyệt vời! Chúc mừng hai bạn!' },
  { days: 365, title: '1 năm yêu nhau', emoji: '🎉', celebration: 'Chúc mừng kỷ niệm 1 năm (365 ngày) hạnh phúc tròn đầy!' },
  { days: 500, title: '500 ngày yêu nhau', emoji: '💫', celebration: 'Cột mốc nửa ngàn ngày! Chúc mừng 500 ngày bên nhau!' },
  { days: 730, title: '2 năm yêu nhau', emoji: '🥂', celebration: 'Chúc mừng kỷ niệm 2 năm gắn bó bền chặt!' },
  { days: 1000, title: '1.000 ngày bên nhau', emoji: '👑', celebration: 'Thiên niên kỷ tình yêu! Chúc mừng cột mốc 1.000 ngày phi thường!' },
  { days: 1095, title: '3 năm yêu nhau', emoji: '💐', celebration: 'Chúc mừng kỷ niệm 3 năm cùng chung lối!' },
  { days: 1460, title: '4 năm yêu nhau', emoji: '🌟', celebration: 'Chúc mừng kỷ niệm 4 năm tình yêu thắm thiết!' },
  { days: 1825, title: '5 năm yêu nhau', emoji: '💍', celebration: 'Chúc mừng nửa thập kỷ yêu thương tròn vẹn (5 năm)!' },
  { days: 3650, title: '10 năm yêu nhau', emoji: '🏆', celebration: 'Một thập kỷ bền chặt! Chúc mừng kỷ niệm 10 năm tuyệt vời!' },
];

/**
 * Calculates full days between an anniversary date and a target date (defaults to today).
 * Normalizes to local calendar date boundaries so time of day does not skew the day count.
 */
export function calculateElapsedDays(anniversaryDate, targetDate = new Date()) {
  if (anniversaryDate === null || anniversaryDate === undefined || anniversaryDate === '') return null;
  if (typeof anniversaryDate === 'number' && !isNaN(anniversaryDate)) {
    return Math.floor(anniversaryDate);
  }
  const start = new Date(anniversaryDate);
  if (isNaN(start.getTime())) return null;

  const target = new Date(targetDate);
  if (isNaN(target.getTime())) return null;

  // Normalize both dates to midnight local time to count full calendar days
  const startMidnight = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  const targetMidnight = new Date(target.getFullYear(), target.getMonth(), target.getDate());

  const diffMs = targetMidnight.getTime() - startMidnight.getTime();
  return Math.floor(diffMs / (1000 * 60 * 60 * 24));
}

/**
 * Checks if the elapsed days matches an anniversary milestone.
 *
 * @param {string|Date|number} anniversaryDate - The anniversary start date
 * @param {Date} [targetDate] - Optional comparison date (defaults to current date)
 * @returns {{ isMilestone: boolean, milestone: object|null, daysElapsed: number|null }}
 */
export function findAnniversaryMilestone(anniversaryDate, targetDate = new Date()) {
  const daysElapsed = calculateElapsedDays(anniversaryDate, targetDate);
  if (daysElapsed === null || daysElapsed < 0) {
    return { isMilestone: false, milestone: null, daysElapsed };
  }

  // Exact match against milestone days
  const milestone = ANNIVERSARY_MILESTONES.find((m) => m.days === daysElapsed);

  if (milestone) {
    return { isMilestone: true, milestone, daysElapsed };
  }

  // Check yearly anniversary milestone if beyond 5 years
  if (daysElapsed > 1825 && daysElapsed % 365 === 0) {
    const years = Math.floor(daysElapsed / 365);
    return {
      isMilestone: true,
      milestone: {
        days: daysElapsed,
        title: `${years} năm yêu nhau`,
        emoji: '💐',
        celebration: `Chúc mừng kỷ niệm ${years} năm bên nhau hạnh phúc!`,
      },
      daysElapsed,
    };
  }

  return { isMilestone: false, milestone: null, daysElapsed };
}

/**
 * Checks milestone and triggers toast notification if current date is an anniversary milestone.
 * Uses sessionStorage to prevent duplicate toasts on repeated route changes in the same session.
 *
 * @param {string|Date|number} anniversaryDate
 * @param {object} [options]
 * @param {boolean} [options.forceToast=false] - Ignore session storage debounce
 * @param {object} [options.customToast=toast] - Toast provider instance
 * @returns {{ isMilestone: boolean, milestone: object|null, daysElapsed: number|null, toasted: boolean }}
 */
export function checkAnniversaryMilestone(anniversaryDate, options = {}) {
  const { forceToast = false, customToast = toast } = options;
  const result = findAnniversaryMilestone(anniversaryDate);

  if (!result.isMilestone || !result.milestone) {
    return { ...result, toasted: false };
  }

  const todayStr = new Date().toISOString().slice(0, 10);
  const sessionKey = `lovetee_milestone_notified_${result.milestone.days}_${todayStr}`;

  let alreadyNotified = false;
  try {
    alreadyNotified = sessionStorage.getItem(sessionKey) === 'true';
  } catch {
    alreadyNotified = false;
  }

  if (!alreadyNotified || forceToast) {
    try {
      sessionStorage.setItem(sessionKey, 'true');
    } catch {
      // Ignore sessionStorage exceptions
    }

    const { title, celebration, emoji } = result.milestone;
    customToast.success(`${emoji} ${title}: ${celebration}`, { duration: 8000 });

    return { ...result, toasted: true };
  }

  return { ...result, toasted: false };
}

export default checkAnniversaryMilestone;
