import { useState, useMemo } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Heart,
  HeartCrack,
  RotateCcw,
  Sparkles,
  Flame,
  Trophy,
  MessageCircleHeart,
  Clock,
  CheckCircle2,
  ListFilter,
  CalendarDays,
  X,
} from 'lucide-react';
import Modal from '../../components/ui/Modal';
import { formatDateTime } from '../../utils/formatDate';
import {
  getCalendarGrid,
  getDayStreakDetail,
  getMonthStreakStats,
} from '../../utils/loveStreakCalendar';
import { getDayKey, shiftDayKey } from '../../utils/loveStreak';

const DAY_NAMES = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

const LoveStreakCalendarDashboard = ({ couple, streak }) => {
  const todayKey = useMemo(() => getDayKey(), []);
  const [currentYear, setCurrentYear] = useState(() => new Date().getUTCFullYear());
  const [currentMonth, setCurrentMonth] = useState(() => new Date().getUTCMonth());
  const [viewMode, setViewMode] = useState('calendar'); // 'calendar' | 'timeline'
  const [selectedDayKey, setSelectedDayKey] = useState(null);

  if (!couple || !streak) return null;

  const isOwner = couple?.isOwner;
  const myProfile = isOwner ? couple?.owner : couple?.partner;
  const partnerProfile = isOwner ? couple?.partner : couple?.owner;
  const myId = myProfile?.customerId || 4;
  const partnerId = partnerProfile?.customerId || 5;

  const gridCells = useMemo(() => {
    return getCalendarGrid(currentYear, currentMonth, todayKey);
  }, [currentYear, currentMonth, todayKey]);

  const monthStats = useMemo(() => {
    return getMonthStreakStats(currentYear, currentMonth, streak, myId, partnerId, todayKey);
  }, [currentYear, currentMonth, streak, myId, partnerId, todayKey]);

  const selectedDayDetail = useMemo(() => {
    if (!selectedDayKey) return null;
    return getDayStreakDetail(selectedDayKey, streak, myId, partnerId, todayKey);
  }, [selectedDayKey, streak, myId, partnerId, todayKey]);

  const handlePrevMonth = () => {
    if (currentMonth === 0) {
      setCurrentMonth(11);
      setCurrentYear((y) => y - 1);
    } else {
      setCurrentMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (currentMonth === 11) {
      setCurrentMonth(0);
      setCurrentYear((y) => y + 1);
    } else {
      setCurrentMonth((m) => m + 1);
    }
  };

  const handleGoToday = () => {
    const now = new Date();
    setCurrentYear(now.getUTCFullYear());
    setCurrentMonth(now.getUTCMonth());
  };

  // Recent timeline events (past 30 days)
  const timelineEvents = useMemo(() => {
    const events = [];
    for (let i = 0; i <= 30; i++) {
      const dayKey = shiftDayKey(todayKey, -i);
      const detail = getDayStreakDetail(dayKey, streak, myId, partnerId, todayKey);
      if (detail.bothChecked || detail.oneChecked || detail.isBroken || detail.isRevived || detail.isToday) {
        events.push(detail);
      }
    }
    return events;
  }, [todayKey, streak, myId, partnerId]);

  return (
    <section
      className="bg-white rounded-3xl border border-rose-100 p-6 sm:p-7 shadow-xs space-y-6"
      aria-label="Lịch sử và hành trình chuỗi ngày yêu"
    >
      {/* Header and Switchers */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-rose-50">
        <div>
          <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
            <Calendar className="w-5 h-5 text-rose-500" />
            Hành trình & Lịch sử chuỗi yêu
          </h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Theo dõi nhật ký thả tim mỗi ngày, những cột mốc đã giữ và các lần hồi sinh tình yêu.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          {/* Calendar / Timeline segmented buttons */}
          <div className="inline-flex rounded-xl bg-rose-50/70 p-1 border border-rose-100">
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                viewMode === 'calendar'
                  ? 'bg-white text-rose-600 shadow-xs'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" /> Lịch tháng
            </button>
            <button
              type="button"
              onClick={() => setViewMode('timeline')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                viewMode === 'timeline'
                  ? 'bg-white text-rose-600 shadow-xs'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <ListFilter className="w-3.5 h-3.5" /> Dòng thời gian
            </button>
          </div>
        </div>
      </div>

      {/* KPI Metrics Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-rose-50/50 border border-rose-100 rounded-2xl p-3.5">
          <p className="text-xs text-gray-500 flex items-center gap-1.5">
            <Flame className="w-3.5 h-3.5 text-rose-500" /> Chuỗi hiện tại
          </p>
          <p className="text-xl font-bold text-gray-900 mt-1">
            {streak.count} <span className="text-xs font-medium text-gray-500">ngày</span>
          </p>
        </div>

        <div className="bg-amber-50/50 border border-amber-100 rounded-2xl p-3.5">
          <p className="text-xs text-gray-500 flex items-center gap-1.5">
            <Trophy className="w-3.5 h-3.5 text-amber-500" /> Kỷ lục dài nhất
          </p>
          <p className="text-xl font-bold text-gray-900 mt-1">
            {streak.bestCount} <span className="text-xs font-medium text-gray-500">ngày</span>
          </p>
        </div>

        <div className="bg-emerald-50/50 border border-emerald-100 rounded-2xl p-3.5">
          <p className="text-xs text-gray-500 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> Giữ chuỗi tháng này
          </p>
          <p className="text-xl font-bold text-emerald-700 mt-1">
            {monthStats.completedDays}/{monthStats.pastDays}{' '}
            <span className="text-xs font-medium text-gray-500">({monthStats.completionRate}%)</span>
          </p>
        </div>

        <div className="bg-purple-50/50 border border-purple-100 rounded-2xl p-3.5">
          <p className="text-xs text-gray-500 flex items-center gap-1.5">
            <RotateCcw className="w-3.5 h-3.5 text-purple-500" /> Đã hồi sinh
          </p>
          <p className="text-xl font-bold text-purple-700 mt-1">
            {streak.revivesUsed}/{streak.maxRevives || 5}{' '}
            <span className="text-xs font-medium text-gray-500">lần</span>
          </p>
        </div>
      </div>

      {viewMode === 'calendar' ? (
        <div className="space-y-4">
          {/* Calendar Month Navigation */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold text-gray-900">
                Tháng {currentMonth + 1} / {currentYear}
              </h3>
              <button
                type="button"
                onClick={handleGoToday}
                className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 hover:underline px-2 py-0.5 rounded-md"
              >
                Về hôm nay
              </button>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handlePrevMonth}
                aria-label="Tháng trước"
                className="p-1.5 rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-50 transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleNextMonth}
                aria-label="Tháng sau"
                className="p-1.5 rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-50 transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Calendar Grid */}
          <div className="rounded-2xl border border-gray-100 overflow-hidden shadow-2xs">
            {/* Days of week header */}
            <div className="grid grid-cols-7 bg-rose-50/60 border-b border-rose-100 text-center py-2">
              {DAY_NAMES.map((name) => (
                <span key={name} className="text-xs font-bold text-rose-800">
                  {name}
                </span>
              ))}
            </div>

            {/* Calendar Days */}
            <div className="grid grid-cols-7 divide-x divide-y divide-gray-100 bg-white">
              {gridCells.map((cell) => {
                const detail = getDayStreakDetail(
                  cell.dayKey,
                  streak,
                  myId,
                  partnerId,
                  todayKey
                );

                let cellBg = 'hover:bg-rose-50/30';
                let indicator = null;

                if (!cell.isCurrentMonth) {
                  cellBg = 'bg-gray-50/40 text-gray-300';
                } else if (cell.isFuture) {
                  cellBg = 'text-gray-300';
                } else if (detail.status === 'completed') {
                  cellBg = 'bg-rose-50/50 hover:bg-rose-100/60';
                  indicator = <Heart className="w-3.5 h-3.5 fill-rose-500 text-rose-500" />;
                } else if (detail.status === 'revived') {
                  cellBg = 'bg-emerald-50/60 hover:bg-emerald-100/60';
                  indicator = <RotateCcw className="w-3.5 h-3.5 text-emerald-600" />;
                } else if (detail.status === 'partial') {
                  cellBg = 'bg-amber-50/50 hover:bg-amber-100/60';
                  indicator = <Heart className="w-3.5 h-3.5 text-amber-500" />;
                } else if (detail.status === 'broken') {
                  cellBg = 'bg-red-50/70 hover:bg-red-100/70';
                  indicator = <HeartCrack className="w-3.5 h-3.5 text-red-500" />;
                }

                return (
                  <button
                    key={cell.dayKey}
                    type="button"
                    disabled={!cell.isCurrentMonth}
                    onClick={() => setSelectedDayKey(cell.dayKey)}
                    className={`relative p-2.5 sm:p-3 min-h-[64px] sm:min-h-[74px] flex flex-col justify-between items-start transition-all text-left group ${cellBg} ${
                      cell.isToday ? 'ring-2 ring-inset ring-rose-500' : ''
                    }`}
                  >
                    <div className="w-full flex items-center justify-between">
                      <span
                        className={`text-xs font-semibold ${
                          cell.isToday
                            ? 'w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center font-bold'
                            : cell.isCurrentMonth
                            ? 'text-gray-700'
                            : 'text-gray-300'
                        }`}
                      >
                        {cell.dayNumber}
                      </span>
                      {cell.isToday && (
                        <span className="text-[10px] font-bold text-rose-600 uppercase tracking-tighter">
                          Hôm nay
                        </span>
                      )}
                    </div>

                    <div className="w-full flex items-center justify-between mt-1">
                      <span className="inline-flex items-center">{indicator}</span>
                      {detail.notes?.length > 0 && (
                        <span
                          title={`Có ${detail.notes.length} lời nhắn yêu thương`}
                          className="w-1.5 h-1.5 rounded-full bg-rose-400"
                        />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Legend */}
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-4 pt-2 text-xs text-gray-600">
            <span className="inline-flex items-center gap-1.5">
              <Heart className="w-3.5 h-3.5 fill-rose-500 text-rose-500" /> Cả hai cùng gửi
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Heart className="w-3.5 h-3.5 text-amber-500" /> Chỉ 1 người gửi
            </span>
            <span className="inline-flex items-center gap-1.5">
              <HeartCrack className="w-3.5 h-3.5 text-red-500" /> Đứt chuỗi
            </span>
            <span className="inline-flex items-center gap-1.5">
              <RotateCcw className="w-3.5 h-3.5 text-emerald-600" /> Đã hồi sinh
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-rose-400" /> Có lời nhắn
            </span>
          </div>
        </div>
      ) : (
        /* Timeline View */
        <div className="space-y-3">
          <p className="text-xs text-gray-500">
            Nhật ký thả tim và lời nhắn trong 30 ngày gần đây nhất:
          </p>

          <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
            {timelineEvents.map((event) => {
              const isToday = event.dayKey === todayKey;

              return (
                <div
                  key={event.dayKey}
                  onClick={() => setSelectedDayKey(event.dayKey)}
                  className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    event.status === 'completed'
                      ? 'bg-rose-50/40 border-rose-100 hover:border-rose-300'
                      : event.status === 'revived'
                      ? 'bg-emerald-50/40 border-emerald-100 hover:border-emerald-300'
                      : event.status === 'broken'
                      ? 'bg-red-50/40 border-red-100 hover:border-red-300'
                      : 'bg-white border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-white border border-rose-100 flex items-center justify-center shrink-0 shadow-2xs">
                      {event.status === 'completed' ? (
                        <Heart className="w-4 h-4 fill-rose-500 text-rose-500" />
                      ) : event.status === 'revived' ? (
                        <RotateCcw className="w-4 h-4 text-emerald-600" />
                      ) : event.status === 'broken' ? (
                        <HeartCrack className="w-4 h-4 text-red-500" />
                      ) : (
                        <Heart className="w-4 h-4 text-amber-500" />
                      )}
                    </div>

                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-gray-900">{event.dayKey}</span>
                        {isToday && (
                          <span className="text-[10px] font-bold text-white bg-rose-600 px-1.5 py-0.5 rounded-full">
                            Hôm nay
                          </span>
                        )}
                        <span className="text-xs font-semibold text-gray-700">· {event.label}</span>
                      </div>

                      <div className="text-xs text-gray-500 flex flex-wrap gap-x-3 gap-y-1 mt-0.5">
                        <span>
                          {myProfile?.fullName || 'Bạn'}:{' '}
                          {event.myEntry ? 'Đã gửi tim' : 'Chưa gửi'}
                        </span>
                        <span>·</span>
                        <span>
                          {partnerProfile?.fullName || 'Người ấy'}:{' '}
                          {event.partnerEntry ? 'Đã gửi tim' : 'Chưa gửi'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {event.notes?.length > 0 && (
                    <div className="sm:text-right max-w-sm">
                      <p className="text-xs italic text-rose-700 truncate">
                        “{event.notes[0]?.text}”
                      </p>
                      {event.notes.length > 1 && (
                        <p className="text-[11px] text-gray-400">+{event.notes.length - 1} lời nhắn khác</p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Day Detail Modal */}
      {selectedDayDetail && (
        <Modal
          open={Boolean(selectedDayKey)}
          size="md"
          title={`Chi tiết ngày ${selectedDayKey}`}
          onClose={() => setSelectedDayKey(null)}
        >
          <div className="space-y-4">
            {/* Status overview banner */}
            <div
              className={`p-4 rounded-2xl border flex items-center justify-between ${
                selectedDayDetail.status === 'completed'
                  ? 'bg-rose-50/70 border-rose-200 text-rose-900'
                  : selectedDayDetail.status === 'revived'
                  ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                  : selectedDayDetail.status === 'broken'
                  ? 'bg-red-50/70 border-red-200 text-red-900'
                  : 'bg-gray-50 border-gray-200 text-gray-800'
              }`}
            >
              <div className="flex items-center gap-3">
                {selectedDayDetail.status === 'completed' ? (
                  <Heart className="w-6 h-6 fill-rose-500 text-rose-500 shrink-0" />
                ) : selectedDayDetail.status === 'revived' ? (
                  <RotateCcw className="w-6 h-6 text-emerald-600 shrink-0" />
                ) : selectedDayDetail.status === 'broken' ? (
                  <HeartCrack className="w-6 h-6 text-red-500 shrink-0" />
                ) : (
                  <Heart className="w-6 h-6 text-amber-500 shrink-0" />
                )}
                <div>
                  <p className="font-bold text-sm">{selectedDayDetail.label}</p>
                  <p className="text-xs opacity-80">
                    {selectedDayDetail.status === 'completed'
                      ? 'Cả hai bạn đã cùng gửi tim thành công và nối dài chuỗi ngày yêu!'
                      : selectedDayDetail.status === 'revived'
                      ? 'Chuỗi ngày yêu đã được khôi phục thành công bằng 1 lượt hồi sinh tình yêu.'
                      : selectedDayDetail.status === 'broken'
                      ? 'Chuỗi bị ngắt quãng vì hai bạn chưa hoàn thành gửi tim trong ngày.'
                      : 'Hoạt động gửi tim trong ngày.'}
                  </p>
                </div>
              </div>
            </div>

            {/* Partner 1 & Partner 2 breakdown */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div className="p-3.5 rounded-2xl bg-gray-50/70 border border-gray-200/70 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-gray-700">
                    {myProfile?.fullName || 'Bạn'}
                  </span>
                  <span
                    className={`text-xs font-semibold ${
                      selectedDayDetail.myEntry ? 'text-rose-600' : 'text-gray-400'
                    }`}
                  >
                    {selectedDayDetail.myEntry ? 'Đã gửi tim' : 'Chưa gửi'}
                  </span>
                </div>
                {selectedDayDetail.myEntry?.at && (
                  <p className="text-xs text-gray-500 flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {formatDateTime(selectedDayDetail.myEntry.at, { seconds: false })}
                  </p>
                )}
                {selectedDayDetail.myEntry?.note ? (
                  <div className="p-2.5 rounded-xl bg-white border border-rose-100 text-xs italic text-gray-800">
                    “{selectedDayDetail.myEntry.note}”
                  </div>
                ) : (
                  <p className="text-xs text-gray-400 italic">Không có lời nhắn.</p>
                )}
              </div>

              <div className="p-3.5 rounded-2xl bg-gray-50/70 border border-gray-200/70 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-gray-700">
                    {partnerProfile?.fullName || 'Người ấy'}
                  </span>
                  <span
                    className={`text-xs font-semibold ${
                      selectedDayDetail.partnerEntry ? 'text-rose-600' : 'text-gray-400'
                    }`}
                  >
                    {selectedDayDetail.partnerEntry ? 'Đã gửi tim' : 'Chưa gửi'}
                  </span>
                </div>
                {selectedDayDetail.partnerEntry?.at && (
                  <p className="text-xs text-gray-500 flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {formatDateTime(selectedDayDetail.partnerEntry.at, { seconds: false })}
                  </p>
                )}
                {selectedDayDetail.partnerEntry?.note ? (
                  <div className="p-2.5 rounded-xl bg-white border border-rose-100 text-xs italic text-gray-800">
                    “{selectedDayDetail.partnerEntry.note}”
                  </div>
                ) : (
                  <p className="text-xs text-gray-400 italic">Không có lời nhắn.</p>
                )}
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setSelectedDayKey(null)}
                className="px-4 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-sm font-semibold text-gray-800 transition-colors"
              >
                Đóng
              </button>
            </div>
          </div>
        </Modal>
      )}
    </section>
  );
};

export default LoveStreakCalendarDashboard;
