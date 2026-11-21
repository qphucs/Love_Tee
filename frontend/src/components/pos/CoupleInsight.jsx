import { Heart, PartyPopper, Ruler } from 'lucide-react';
import { formatNumber } from '../../utils/numberFormat';

/** A Love Milestone this close (days) is announced to the seller as "sắp kỷ niệm". */
export const SOON_DAYS = 7;

/** "L (3)" chips of the sizes a customer buys most. */
const sizesText = (sizes) => (sizes || []).map((item) => `${item.size} (${item.quantity})`).join(' · ');

/**
 * Under the chosen customer at the counter: who they love and for how long, the next Love Milestone (highlighted
 * when it is within SOON_DAYS, so the seller can congratulate them and suggest a couple set) and the sizes both of
 * them buy. customer: the list row (partner and love days at once); insight: the customer detail, loaded after.
 */
const CoupleInsight = ({ customer, insight }) => {
  const couple = insight?.couple?.status === 'active' ? insight.couple : null;
  const partnerName = couple?.partnerName ?? customer.partnerName;
  const loveDays = couple?.loveDays ?? customer.loveDays;
  const soon = couple?.daysToNextMilestone != null && couple.daysToNextMilestone <= SOON_DAYS;
  const ownSizes = sizesText(insight?.usualSizes);
  const partnerSizes = sizesText(couple?.partnerSizes);

  if (!partnerName && !ownSizes) return null;
  return (
    <div className="mt-2 space-y-1.5 text-xs">
      {partnerName && (
        <div className="rounded-xl bg-rose-50 border border-rose-100 px-3 py-2">
          <p className="font-semibold text-rose-700 inline-flex items-center gap-1.5">
            <Heart className="w-3.5 h-3.5 fill-rose-500 text-rose-500" />
            Đang yêu {partnerName} · {formatNumber(loveDays ?? 0)} ngày
          </p>
          {couple?.nextMilestoneName && (
            soon ? (
              <p className="mt-1 text-amber-800 bg-amber-100 rounded-lg px-2 py-1 inline-flex items-start gap-1.5">
                <PartyPopper className="w-3.5 h-3.5 shrink-0 mt-px" />
                <span>
                  {couple.daysToNextMilestone === 0 ? 'Hôm nay' : `Còn ${couple.daysToNextMilestone} ngày nữa`} là mốc
                  {' '}<strong>{couple.nextMilestoneName}</strong>: chúc mừng khách và gợi ý set áo đôi làm quà.
                </span>
              </p>
            ) : (
              <p className="mt-0.5 text-gray-500">Mốc tiếp theo: {couple.nextMilestoneName} (còn {formatNumber(couple.daysToNextMilestone)} ngày)</p>
            )
          )}
        </div>
      )}
      {(ownSizes || partnerSizes) && (
        <p className="text-gray-600 inline-flex items-start gap-1.5">
          <Ruler className="w-3.5 h-3.5 shrink-0 mt-px text-gray-400" />
          <span>
            {ownSizes && <>Khách hay mua size <strong>{ownSizes}</strong></>}
            {ownSizes && partnerSizes && ' · '}
            {partnerSizes && <>Người ấy: <strong>{partnerSizes}</strong></>}
          </span>
        </p>
      )}
    </div>
  );
};

export default CoupleInsight;
