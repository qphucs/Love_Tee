import { useState, useEffect, useId } from 'react';
import { Calendar, Heart, Clock, Sparkles, Check, Edit3, Trash2, PartyPopper } from 'lucide-react';
import { splitLoveDuration } from '../../hooks/useLoveCounter';
import { ANNIVERSARY_MILESTONES, findAnniversaryMilestone } from '../../utils/milestoneChecker';

export const ANNIVERSARY_STORAGE_KEY = 'lovetee_anniversary_date';

/**
 * Retrieves the saved anniversary date string (YYYY-MM-DD) from localStorage
 */
export function getSavedAnniversaryDate() {
  try {
    return (
      localStorage.getItem(ANNIVERSARY_STORAGE_KEY) ||
      localStorage.getItem('anniversaryDate') ||
      ''
    );
  } catch {
    return '';
  }
}

/**
 * Saves anniversary date string to localStorage
 */
export function saveAnniversaryDate(dateStr) {
  try {
    if (dateStr) {
      localStorage.setItem(ANNIVERSARY_STORAGE_KEY, dateStr);
      localStorage.setItem('anniversaryDate', dateStr); // sync with legacy key
    } else {
      localStorage.removeItem(ANNIVERSARY_STORAGE_KEY);
      localStorage.removeItem('anniversaryDate');
    }
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

/**
 * LoveDayCounter Component
 * Calculates and displays the number of days since an anniversary date,
 * allowing users to choose, persist and update their anniversary date in localStorage.
 */
export function LoveDayCounter({
  initialDate,
  onDateChange,
  className = '',
  compact = false,
}) {
  const [anniversaryDate, setAnniversaryDate] = useState(() => {
    return initialDate || getSavedAnniversaryDate() || '';
  });
  const [tempDate, setTempDate] = useState(anniversaryDate);
  const [isEditing, setIsEditing] = useState(!anniversaryDate);
  const [currentTime, setCurrentTime] = useState(Date.now());
  const dateInputId = useId();

  // Ticking timer every second for real-time hours, minutes, seconds
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Update if initialDate changes externally
  useEffect(() => {
    if (initialDate && initialDate !== anniversaryDate) {
      setAnniversaryDate(initialDate);
      setTempDate(initialDate);
    }
  }, [initialDate, anniversaryDate]);

  const handleSave = (e) => {
    e?.preventDefault();
    if (!tempDate) return;

    saveAnniversaryDate(tempDate);
    setAnniversaryDate(tempDate);
    setIsEditing(false);
    onDateChange?.(tempDate);
  };

  const handleClear = () => {
    saveAnniversaryDate('');
    setAnniversaryDate('');
    setTempDate('');
    setIsEditing(true);
    onDateChange?.('');
  };

  // Calculations
  const hasValidDate = Boolean(anniversaryDate);
  const startDateMs = hasValidDate ? new Date(`${anniversaryDate}T00:00:00`).getTime() : null;
  const isFuture = startDateMs !== null && startDateMs > currentTime;

  const duration =
    hasValidDate && !isFuture && !isNaN(startDateMs)
      ? splitLoveDuration(startDateMs, currentTime)
      : null;

  // Next milestone calculation
  const daysCount = duration ? duration.days : 0;
  const nextMilestone = hasValidDate && !isFuture
    ? ANNIVERSARY_MILESTONES.find((m) => m.days > daysCount)
    : null;

  const prevMilestone = hasValidDate && !isFuture
    ? [...ANNIVERSARY_MILESTONES].reverse().find((m) => m.days <= daysCount)
    : null;

  const milestoneProgress = nextMilestone
    ? Math.min(
        100,
        Math.max(
          0,
          Math.round(
            ((daysCount - (prevMilestone?.days || 0)) /
              (nextMilestone.days - (prevMilestone?.days || 0))) *
              100
          )
        )
      )
    : 100;

  const milestoneStatus = hasValidDate ? findAnniversaryMilestone(anniversaryDate) : null;

  return (
    <div
      data-testid="loveday-counter"
      className={`relative overflow-hidden rounded-3xl bg-gradient-to-br from-pink-50 via-white to-rose-50/70 border border-pink-200/80 shadow-md p-6 sm:p-8 ${className}`}
    >
      {/* Decorative background glow */}
      <div className="absolute top-0 right-0 -mr-12 -mt-12 w-48 h-48 bg-pink-200/40 rounded-full blur-2xl pointer-events-none" />
      <div className="absolute bottom-0 left-0 -ml-12 -mb-12 w-40 h-40 bg-purple-200/30 rounded-full blur-2xl pointer-events-none" />

      {/* Header section */}
      <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-pink-100">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-primary-500 to-rose-400 text-white flex items-center justify-center shadow-md shadow-pink-200/60 animate-pulse">
            <Heart className="w-6 h-6 fill-white" />
          </div>
          <div>
            <h3 className="text-xl font-extrabold text-warm-900 flex items-center gap-2">
              Bộ đếm ngày yêu <Sparkles className="w-4 h-4 text-amber-500" />
            </h3>
            <p className="text-xs text-warm-600">
              {hasValidDate
                ? `Ngày bắt đầu: ${new Date(`${anniversaryDate}T00:00:00`).toLocaleDateString('vi-VN', {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })}`
                : 'Lưu ngày kỷ niệm yêu nhau và theo dõi từng giây phút bên nhau'}
            </p>
          </div>
        </div>

        {hasValidDate && !isEditing && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsEditing(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-warm-200 text-xs font-semibold text-warm-700 hover:text-primary-600 hover:bg-pink-50/60 transition shadow-xs"
              title="Chỉnh sửa ngày kỷ niệm"
            >
              <Edit3 className="w-3.5 h-3.5 text-primary-500" /> Đổi ngày
            </button>
            <button
              type="button"
              onClick={handleClear}
              className="p-1.5 rounded-xl border border-warm-200 bg-white text-warm-400 hover:text-rose-600 hover:bg-rose-50 transition shadow-xs"
              title="Xoá ngày kỷ niệm"
              aria-label="Xoá ngày kỷ niệm"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Date input form modal or expanded state */}
      {isEditing && (
        <form onSubmit={handleSave} className="relative mt-6 p-4 sm:p-5 rounded-2xl bg-white/90 border border-pink-200/80 shadow-sm space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-warm-900">
            <Calendar className="w-4 h-4 text-primary-500" />
            <span>Chọn ngày kỷ niệm bắt đầu yêu nhau:</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label htmlFor={dateInputId} className="block text-xs font-medium text-warm-600 mb-1">
                Ngày, tháng, năm kỷ niệm:
              </label>
              <input
                id={dateInputId}
                type="date"
                data-testid="anniversary-date-input"
                max={new Date().toISOString().slice(0, 10)}
                value={tempDate}
                onChange={(e) => setTempDate(e.target.value)}
                required
                className="w-full px-4 py-2.5 rounded-xl border border-warm-300 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-primary-400 bg-white"
              />
            </div>

            <div className="flex sm:flex-col justify-end gap-2">
              <button
                type="submit"
                data-testid="save-anniversary-btn"
                disabled={!tempDate}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-primary-600 text-white font-bold text-xs hover:bg-primary-700 transition disabled:opacity-50 shadow-sm"
              >
                <Check className="w-4 h-4" /> Lưu ngày yêu
              </button>
              {anniversaryDate && (
                <button
                  type="button"
                  onClick={() => {
                    setTempDate(anniversaryDate);
                    setIsEditing(false);
                  }}
                  className="px-3 py-2 rounded-xl text-xs font-semibold text-warm-600 hover:bg-warm-100"
                >
                  Huỷ
                </button>
              )}
            </div>
          </div>

          {/* Quick preset chips */}
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-warm-100">
            <span className="text-[11px] font-medium text-warm-500">Gợi ý nhanh:</span>
            {[
              { label: '100 ngày trước', days: 100 },
              { label: '200 ngày trước', days: 200 },
              { label: '1 năm trước', days: 365 },
              { label: '2 năm trước', days: 730 },
            ].map((preset) => {
              const d = new Date(Date.now() - preset.days * 24 * 60 * 60 * 1000);
              const iso = d.toISOString().slice(0, 10);
              return (
                <button
                  key={preset.days}
                  type="button"
                  onClick={() => setTempDate(iso)}
                  className="text-[11px] px-2.5 py-1 rounded-lg bg-pink-50 border border-pink-200 text-primary-700 hover:bg-pink-100 font-medium transition"
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </form>
      )}

      {/* Main Counter Display */}
      {hasValidDate && !isFuture && duration && (
        <div className="relative mt-6 space-y-6">
          {/* Milestone celebratory badge if today is milestone */}
          {milestoneStatus?.isMilestone && (
            <div className="flex items-center gap-3 p-4 rounded-2xl bg-gradient-to-r from-amber-500 to-rose-500 text-white shadow-md animate-bounce">
              <PartyPopper className="w-6 h-6 shrink-0" />
              <div>
                <p className="font-extrabold text-sm sm:text-base">
                  Hôm nay là mốc kỷ niệm đặc biệt: {milestoneStatus.milestone.title}!
                </p>
                <p className="text-xs opacity-90">{milestoneStatus.milestone.celebration}</p>
              </div>
            </div>
          )}

          {/* Large Hero Days display */}
          <div className="text-center py-4 bg-white/70 backdrop-blur-xs rounded-2xl border border-pink-100/90 shadow-xs">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary-600 mb-1 flex items-center justify-center gap-1.5">
              <Heart className="w-3.5 h-3.5 fill-primary-600" /> Thời gian bên nhau
            </p>
            <div className="flex items-baseline justify-center gap-2">
              <span
                data-testid="elapsed-days-count"
                className="text-5xl sm:text-6xl font-black text-warm-900 tracking-tight tabular-nums"
              >
                {duration.days}
              </span>
              <span className="text-xl sm:text-2xl font-bold text-primary-600">ngày</span>
            </div>
            <p className="text-xs text-warm-500 mt-1">và hành trình yêu thương vẫn đang tiếp tục...</p>
          </div>

          {/* Live Clock units breakdown */}
          <div className="grid grid-cols-4 gap-2 sm:gap-4">
            {[
              { label: 'Ngày', value: duration.days },
              { label: 'Giờ', value: String(duration.hours).padStart(2, '0') },
              { label: 'Phút', value: String(duration.minutes).padStart(2, '0') },
              { label: 'Giây', value: String(duration.seconds).padStart(2, '0') },
            ].map((unit) => (
              <div
                key={unit.label}
                className="rounded-2xl bg-white border border-warm-200/90 p-3 sm:p-4 text-center shadow-xs"
              >
                <span className="block text-xl sm:text-2xl font-black text-warm-900 font-mono tabular-nums">
                  {unit.value}
                </span>
                <span className="block text-[11px] sm:text-xs font-semibold text-warm-500 mt-0.5">
                  {unit.label}
                </span>
              </div>
            ))}
          </div>

          {/* Next Milestone tracker bar */}
          {nextMilestone && (
            <div className="p-4 rounded-2xl bg-white/80 border border-warm-200/80 shadow-xs space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-warm-800 flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-primary-500" /> Cột mốc tiếp theo: {nextMilestone.title} ({nextMilestone.days} ngày)
                </span>
                <span className="font-bold text-primary-600">
                  Còn {nextMilestone.days - duration.days} ngày
                </span>
              </div>
              <div className="h-2.5 w-full bg-warm-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-primary-500 to-rose-400 rounded-full transition-all duration-500"
                  style={{ width: `${milestoneProgress}%` }}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Future date warning */}
      {isFuture && (
        <div className="mt-4 p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs text-center">
          Ngày kỷ niệm đã chọn ở trong tương lai ({anniversaryDate}). Vui lòng chọn một ngày trong quá khứ hoặc hôm nay.
        </div>
      )}

      {/* Empty state when no date is configured */}
      {!hasValidDate && !isEditing && (
        <div className="text-center py-8 space-y-3">
          <p className="text-sm text-warm-600">Bạn chưa thiết lập ngày kỷ niệm.</p>
          <button
            type="button"
            onClick={() => setIsEditing(true)}
            className="btn-primary px-5 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-2"
          >
            <Calendar className="w-4 h-4" /> Bắt đầu đếm ngày yêu
          </button>
        </div>
      )}
    </div>
  );
}

export default LoveDayCounter;
