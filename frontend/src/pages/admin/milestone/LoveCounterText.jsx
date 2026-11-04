import useLoveCounter from '../../../hooks/useLoveCounter';
import { formatClock } from '../../../utils/formatDate';

/** "1376 ngày 03:15:42", ticking every second (frozen at endedAt); "—" before pairing. */
const LoveCounterText = ({ startDate, serverNow, endedAt = null, className = '' }) => {
  const counter = useLoveCounter(startDate, serverNow, endedAt);
  if (!counter) return <span className={className}>—</span>;
  return (
    <span className={`tabular-nums ${className}`}>
      {counter.days} ngày {formatClock(counter.hours * 3600 + counter.minutes * 60 + counter.seconds)}
    </span>
  );
};

export default LoveCounterText;
