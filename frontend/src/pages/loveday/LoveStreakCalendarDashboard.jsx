import { useState, useMemo } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Heart,
  HeartCrack,
  RotateCcw,
  Trophy,
  Clock,
  CheckCircle2,
  CalendarDays,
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

  const isOwner = couple?.isOwner;
  const myProfile = isOwner ? couple?.owner : couple?.partner;
  const partnerProfile = isOwner ? couple?.partner : couple?.owner;
  const myId = myProfile?.customerId || 4;
  const partnerId = partnerProfile?.customerId || 5;

  const gridCells = useMemo(() => {
    return getCalendarGrid(currentYear, currentMonth, todayKey);
  }, [currentYear, currentMonth, todayKey]);

  const monthStats = useMemo(() => {
    if (!streak) return { totalCheckedDays: 0, brokenDays: 0, revivedDays: 0, perfectMonth: false };
    return getMonthStreakStats(currentYear, currentMonth, streak, myId, partnerId, todayKey);
  }, [currentYear, currentMonth, streak, myId, partnerId, todayKey]);

  const selectedDayDetail = useMemo(() => {
    if (!selectedDayKey || !streak) return null;
    return getDayStreakDetail(selectedDayKey, streak, myId, partnerId, todayKey);
  }, [selectedDayKey, streak, myId, partnerId, todayKey]);

  // Recent timeline events (past 30 days)
  const timelineEvents = useMemo(() => {
    if (!streak) return [];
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

  if (!couple || !streak) return null;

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

  return (
    <section
      className="bg-white rounded-3xl border border-rose-100 p-6 sm:p-7 shadow-xs space-y-6"
      aria-label="Lịch sử và hành trình chuỗi ngày yêu"
    >
      {/* Header and Switchers */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-rose-600 font-bold text-sm mb-1">
            <CalendarDays className="w-4 h-4" /> Nhật ký & Lịch sử giữ tim
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-gray-900">
            Hành trình tình yêu của hai bạn
          </h2>
          <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
            Xem lại lịch sử check-in, ngày rạn nứt hoặc được hồi sinh trong suốt các tháng.
          </p>
        </div>

        <div className="flex items-center gap-2 bg-rose-50/80 p-1 rounded-2xl border border-rose-100 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setViewMode('calendar')}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${
              viewMode === 'calendar'
                ? 'bg-rose-600 text-white shadow-sm'
                : 'text-gray-600 hover:text-rose-600'
            }`}
          >
            Lịch tháng
          </button>
          <button
            type="button"
            onClick={() => setViewMode('timeline')}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${
              viewMode === 'timeline'
                ? 'bg-rose-600 text-white shadow-sm'
                : 'text-gray-600 hover:text-rose-600'
            }`}
          >
            Dòng thời gian
          </button>
        </div>
      </div>

      {/* Monthly Statistics Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-4 rounded-2xl bg-rose-50/60 border border-rose-100">
          <div className="flex items-center gap-2 text-rose-600 text-xs font-bold mb-1">
            <CheckCircle2 className="w-4 h-4" /> Ngày hoàn thành đôi
          </div>
          <p className="text-2xl font-black text-gray-900">{monthStats.totalCheckedDays}</p>
          <p className="text-[11px] text-gray-500 mt-0.5">Tháng {currentMonth + 1}/{currentYear}</p>
        </div>

        <div className="p-4 rounded-2xl bg-amber-50/60 border border-amber-100">
          <div className="flex items-center gap-2 text-amber-600 text-xs font-bold mb-1">
            <HeartCrack className="w-4 h-4" /> Ngày đứt chuỗi
          </div>
          <p className="text-2xl font-black text-gray-900">{monthStats.brokenDays}</p>
          <p className="text-[11px] text-gray-500 mt-0.5">Cần chú ý bồi đắp</p>
        </div>

        <div className="p-4 rounded-2xl bg-purple-50/60 border border-purple-100">
          <div className="flex items-center gap-2 text-purple-600 text-xs font-bold mb-1">
            <RotateCcw className="w-4 h-4" /> Ngày được hồi sinh
          </div>
          <p className="text-2xl font-black text-gray-900">{monthStats.revivedDays}</p>
          <p className="text-[11px] text-gray-500 mt-0.5">Đã dùng tim cứu chuỗi</p>
        </div>

        <div className="p-4 rounded-2xl bg-emerald-50/60 border border-emerald-100">
          <div className="flex items-center gap-2 text-emerald-600 text-xs font-bold mb-1">
            <Trophy className="w-4 h-4" /> Tháng trọn vẹn
          </div>
          <p className="text-2xl font-black text-gray-900">{monthStats.perfectMonth ? 'Có 🌟' : 'Chưa'}</p>
          <p className="text-[11px] text-gray-500 mt-0.5">Duy trì 100%</p>
        </div>
      </div>

      {viewMode === 'calendar' ? (
        <div className="space-y-4">
          {/* Calendar Month Controls */}
          <div className="flex items-center justify-between px-2">
            <h3 className="text-base font-bold text-gray-800">
              Tháng {currentMonth + 1} năm {currentYear}
            </h3>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleGoToday}
                className="px-3 py-1.5 text-xs font-bold text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-xl transition-colors"
              >
                Hôm nay
              </button>
              <div className="flex items-center gap-1 border border-rose-200 rounded-xl p-0.5 bg-white">
                <button
                  type="button"
                  onClick={handlePrevMonth}
                  aria-label="Tháng trước"
                  className="p-1.5 hover:bg-rose-50 text-gray-600 rounded-lg transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleNextMonth}
                  aria-label="Tháng sau"
                  className="p-1.5 hover:bg-rose-50 text-gray-600 rounded-lg transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Grid Header */}
          <div className="grid grid-cols-7 gap-1 text-center font-bold text-xs text-gray-400 pb-1">
            {DAY_NAMES.map((d) => (
              <div key={d}>{d}</div>
            ))}
          </div>

          {/* Grid Cells */}
          <div className="grid grid-cols-7 gap-1.5">
            {gridCells.map((cell) => {
              if (!cell.isCurrentMonth) {
                return (
                  <div
                    key={cell.dayKey}
                    className="aspect-square rounded-2xl bg-gray-50/50 border border-gray-100 p-1 flex flex-col items-center justify-center text-gray-300 text-xs opacity-40 select-none"
                  >
                    <span>{cell.dayNumber}</span>
                  </div>
                );
              }

              const detail = getDayStreakDetail(cell.dayKey, streak, myId, partnerId, todayKey);

              let badgeBg = 'bg-white border-gray-200 hover:border-rose-300';
              let textColor = 'text-gray-700';
              let icon = null;

              if (detail.isToday) {
                badgeBg = 'bg-rose-50 border-rose-300 ring-2 ring-rose-400/30';
                textColor = 'text-rose-900 font-extrabold';
              }

              if (detail.bothChecked) {
                badgeBg = 'bg-gradient-to-tr from-rose-500 to-pink-500 border-rose-500 text-white shadow-xs';
                textColor = 'text-white font-black';
                icon = <Heart className="w-3 h-3 fill-white text-white" />;
              } else if (detail.oneChecked) {
                badgeBg = 'bg-rose-100 border-rose-300';
                textColor = 'text-rose-800 font-bold';
                icon = <Heart className="w-3 h-3 text-rose-500" />;
              } else if (detail.isBroken) {
                badgeBg = 'bg-amber-50 border-amber-200';
                textColor = 'text-amber-900';
                icon = <HeartCrack className="w-3 h-3 text-amber-500" />;
              } else if (detail.isRevived) {
                badgeBg = 'bg-purple-50 border-purple-200';
                textColor = 'text-purple-900';
                icon = <RotateCcw className="w-3 h-3 text-purple-500" />;
              }

              return (
                <button
                  key={cell.dayKey}
                  type="button"
                  onClick={() => setSelectedDayKey(cell.dayKey)}
                  className={`aspect-square rounded-2xl border p-1.5 flex flex-col items-center justify-between transition-all cursor-pointer group relative ${badgeBg}`}
                >
                  <span className={`text-xs ${textColor}`}>{cell.dayNumber}</span>
                  <div className="flex items-center justify-center my-auto">
                    {icon || <span className="w-1.5 h-1.5 rounded-full bg-gray-300 group-hover:bg-rose-400" />}
                  </div>
                  {detail.myNoteText || detail.partnerNoteText ? (
                    <span className="absolute bottom-1 right-1 w-1.5 h-1.5 rounded-full bg-rose-600 animate-pulse" title="Có lời nhắn" />
                  ) : null}
                </button>
              );
            })}
          </div>

          {/* Legend */}
          <div className="flex flex-wrap items-center justify-center gap-4 pt-3 border-t border-rose-100 text-xs text-gray-600">
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-rose-500" />
              <span>Cả hai check-in</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-rose-200" />
              <span>Một người check-in</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-amber-400" />
              <span>Đứt chuỗi</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-purple-400" />
              <span>Được hồi sinh</span>
            </div>
          </div>
        </div>
      ) : (
        /* Timeline View */
        <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
          {timelineEvents.length === 0 ? (
            <div className="text-center py-12 text-gray-400 text-sm">
              Chưa có sự kiện nổi bật nào trong 30 ngày qua.
            </div>
          ) : (
            timelineEvents.map((ev) => (
              <div
                key={ev.dayKey}
                className="flex items-start gap-3 p-4 rounded-2xl bg-rose-50/40 border border-rose-100/80"
              >
                <div className="p-2 rounded-xl bg-white shadow-xs border border-rose-100 text-rose-600 mt-0.5">
                  {ev.bothChecked ? (
                    <Heart className="w-5 h-5 fill-rose-500 text-rose-500" />
                  ) : ev.isBroken ? (
                    <HeartCrack className="w-5 h-5 text-amber-500" />
                  ) : ev.isRevived ? (
                    <RotateCcw className="w-5 h-5 text-purple-500" />
                  ) : (
                    <Clock className="w-5 h-5 text-rose-400" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-gray-900">{ev.formattedDate}</span>
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-white border border-rose-200 text-rose-700 font-semibold">
                      {ev.statusLabel}
                    </span>
                  </div>
                  <p className="text-xs text-gray-600 mt-1">
                    {ev.bothChecked
                      ? 'Cả hai bạn đã gửi trái tim yêu thương và duy trì chuỗi ngày ngọt ngào.'
                      : ev.isBroken
                      ? 'Chuỗi bị gián đoạn do bỏ lỡ check-in trong ngày.'
                      : ev.isRevived
                      ? 'Chuỗi ngày đã được cứu sống thành công bằng tim tích lũy.'
                      : 'Hoạt động trong ngày.'}
                  </p>
                  {(ev.myNoteText || ev.partnerNoteText) && (
                    <div className="mt-2 pt-2 border-t border-rose-100/60 text-[11px] text-gray-700 space-y-1">
                      {ev.myNoteText && (
                        <p>
                          <strong className="text-rose-700">Bạn:</strong> "{ev.myNoteText}"
                        </p>
                      )}
                      {ev.partnerNoteText && (
                        <p>
                          <strong className="text-purple-700">Người ấy:</strong> "{ev.partnerNoteText}"
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Day Detail Modal */}
      {selectedDayKey && selectedDayDetail && (
        <Modal
          isOpen={!!selectedDayKey}
          onClose={() => setSelectedDayKey(null)}
          title={`Chi tiết ngày ${selectedDayDetail.formattedDate}`}
        >
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-rose-50/70 border border-rose-100 flex items-center justify-between">
              <div>
                <p className="text-xs text-gray-500">Trạng thái ngày</p>
                <p className="text-base font-black text-rose-700 mt-0.5">{selectedDayDetail.statusLabel}</p>
              </div>
              <div className="p-3 bg-white rounded-2xl shadow-xs border border-rose-200">
                {selectedDayDetail.bothChecked ? (
                  <Heart className="w-6 h-6 fill-rose-500 text-rose-500" />
                ) : selectedDayDetail.isBroken ? (
                  <HeartCrack className="w-6 h-6 text-amber-500" />
                ) : (
                  <Calendar className="w-6 h-6 text-rose-400" />
                )}
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-bold text-gray-700 uppercase tracking-wider">Lời nhắn trong ngày</h4>
              <div className="p-3 rounded-2xl bg-gray-50 border border-gray-200 text-xs space-y-2">
                <p>
                  <strong className="text-rose-600">Bạn:</strong> {selectedDayDetail.myNoteText || '(Không có lời nhắn)'}
                </p>
                <p>
                  <strong className="text-purple-600">Người ấy:</strong> {selectedDayDetail.partnerNoteText || '(Không có lời nhắn)'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSelectedDayKey(null)}
              className="btn-primary w-full py-3 text-sm font-bold"
            >
              Đóng
            </button>
          </div>
        </Modal>
      )}
    </section>
  );
};

export default LoveStreakCalendarDashboard;
