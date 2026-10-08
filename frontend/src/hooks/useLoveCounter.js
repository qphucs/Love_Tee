import { useEffect, useState } from 'react';
import { toDate } from '../utils/formatDate';

const DAY_SECONDS = 86400;

/** Days and HH:MM:SS between two moments (ms); a love day is a full 24 hours, like LoveDayCalculator. */
export const splitLoveDuration = (fromMs, toMs) => {
  const totalSeconds = Math.max(0, Math.floor((toMs - fromMs) / 1000));
  const rest = totalSeconds % DAY_SECONDS;
  return {
    totalSeconds,
    days: Math.floor(totalSeconds / DAY_SECONDS),
    hours: Math.floor(rest / 3600),
    minutes: Math.floor((rest % 3600) / 60),
    seconds: rest % 60,
  };
};

/**
 * The one love-day counter of the app (customer card, admin drawer and couples table).
 * offset = serverNow - Date.now() when the data arrived, so a wrong computer clock does not matter; every second the
 * time is computed again from pairedAt (never accumulated). With endedAt (a member left) the counter is frozen.
 * Returns null without pairedAt, else { days, hours, minutes, seconds, totalSeconds, nowMs, running }.
 */
const useLoveCounter = (pairedAt, serverNow, endedAt = null) => {
  const start = toDate(pairedAt)?.getTime() ?? null;
  const end = toDate(endedAt)?.getTime() ?? null;
  const server = toDate(serverNow)?.getTime() ?? null;
  const [ticked, setTicked] = useState(null);

  useEffect(() => {
    if (start === null || end !== null) return undefined;
    const offset = server === null ? 0 : server - Date.now();
    const timer = setInterval(() => setTicked({ server, nowMs: Date.now() + offset }), 1000);
    return () => clearInterval(timer);
  }, [start, end, server]);

  if (start === null) return null;
  // until the first tick after (re)loading, the server time of the response is the current time
  const nowMs = end ?? (ticked && ticked.server === server ? ticked.nowMs : server);
  if (nowMs === null) return null;
  return { ...splitLoveDuration(start, nowMs), nowMs, running: end === null };
};

export default useLoveCounter;
