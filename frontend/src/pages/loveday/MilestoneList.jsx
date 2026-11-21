import { CalendarHeart, Gift } from 'lucide-react';
import { REWARD_ICONS } from '../../utils/loveRewardOptions';

/** Public milestones (GET /milestones): what couples receive after N days together. */
const MilestoneList = ({ milestones, title = 'Quà tặng theo cột mốc ngày yêu', columns = 'sm:grid-cols-2' }) => {
  if (!milestones?.length) return null;
  return (
    <section className="bg-white rounded-3xl border border-pink-100 p-6 shadow-sm">
      <h2 className="flex items-center gap-2 text-lg font-bold text-gray-900 mb-4">
        <CalendarHeart className="w-5 h-5 text-primary-500" /> {title}
      </h2>
      <ol className={`grid grid-cols-1 ${columns} gap-3`}>
        {milestones.map((milestone) => {
          const Icon = REWARD_ICONS[milestone.rewardType] || Gift;
          return (
            <li key={milestone.milestoneId} className="flex gap-3 p-3 rounded-2xl bg-pinky-50/60">
              <span className="w-12 h-12 shrink-0 rounded-2xl bg-white text-primary-600 flex flex-col items-center justify-center shadow-sm">
                <span className="text-sm font-bold leading-none">{milestone.requiredDays}</span>
                <span className="text-[10px] text-gray-500">ngày</span>
              </span>
              <span className="min-w-0">
                <span className="block font-semibold text-gray-900">{milestone.milestoneName}</span>
                <span className="flex items-start gap-1 text-sm text-gray-600"><Icon className="w-3.5 h-3.5 mt-0.5 text-primary-500 shrink-0" /> {milestone.rewardSummary}</span>
                {milestone.description && <span className="block text-xs text-gray-400">{milestone.description}</span>}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
};

export default MilestoneList;
