export const STREAK_MILESTONES = [7, 30, 50, 100, 365, 500, 1000];

export function checkStreakMilestoneReached(newCount, prevCount = 0) {
  return STREAK_MILESTONES.find((m) => newCount >= m && prevCount < m) || null;
}
