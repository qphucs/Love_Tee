import { useEffect, useState } from 'react';
import { CalendarDays, Clock } from 'lucide-react';
import { myScheduleApi } from '../../services/storeApi';
import MonthCalendar, { LegendDot } from '../../components/schedule/MonthCalendar';
import {
  addDays, hhmm, isoDate, longDayLabel, monthGridDays, monthOf, shortShift, timeMinutes,
} from '../../utils/week';

/**
 * /staff/schedule — "Lịch làm của tôi" as a wall calendar of the month: the shifts the admin placed. Staff members do
 * not register shifts; only the admin plans them. A sales shift ("Mở ca") opens only within a planned shift, from 15
 * minutes before it starts.
 */
const MySchedule = () => {
  const today = isoDate(new Date());
  const [month, setMonth] = useState(monthOf());
  const [selected, setSelected] = useState(today);
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    const days = monthGridDays(month);
    myScheduleApi.mine(days[0], days[days.length - 1])
      .then((loaded) => { if (alive) { setRows(loaded.filter((row) => row.status === 'approved')); setError(''); } })
      .catch((err) => { if (alive) setError(err.message); });
    return () => { alive = false; };
  }, [month]);

  const ofDay = (day) => rows.filter((row) => row.workDate === day)
    .sort((a, b) => timeMinutes(a.startTime) - timeMinutes(b.startTime));
  const inMonth = rows.filter((row) => row.workDate.slice(0, 7) === month.slice(0, 7));
  const monthHours = Math.round(inMonth.reduce((sum, row) => sum + timeMinutes(row.endTime) - timeMinutes(row.startTime), 0) / 6) / 10;
  const weekEnd = addDays(today, 6);
  const nextSeven = rows.filter((row) => row.workDate >= today && row.workDate <= weekEnd);
  const upcoming = [...nextSeven].sort((a, b) => (a.workDate + a.startTime).localeCompare(b.workDate + b.startTime))[0];
  const dayRows = ofDay(selected);

  return (
    <div className="list-page space-y-4">
      <div>
        <h2 className="text-xl font-bold text-gray-900 inline-flex items-center gap-2"><CalendarDays className="w-5 h-5 text-primary-500" /> Lịch làm của tôi</h2>
        <p className="text-sm text-gray-500 mt-1">Quản lý xếp ca cho bạn. Bấm vào một ngày để xem ca. Bạn chỉ mở ca bán hàng trong ca đã xếp, từ 15 phút trước giờ bắt đầu.</p>
      </div>

      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="bg-white rounded-2xl border border-gray-100 p-3">
          <p className="text-lg font-bold text-emerald-700">{inMonth.length}</p>
          <p className="text-[11px] text-gray-500">ca trong tháng</p>
        </div>
        <div className="bg-white rounded-2xl border border-gray-100 p-3">
          <p className="text-lg font-bold text-gray-900">{monthHours}h</p>
          <p className="text-[11px] text-gray-500">giờ làm trong tháng</p>
        </div>
        <div className="bg-white rounded-2xl border border-gray-100 p-3">
          <p className="text-lg font-bold text-gray-900">{nextSeven.length}</p>
          <p className="text-[11px] text-gray-500">ca 7 ngày tới</p>
        </div>
      </div>

      {upcoming && (
        <p className="bg-primary-50 border border-primary-100 rounded-2xl px-4 py-2.5 text-sm text-primary-800 inline-flex items-center gap-2">
          <Clock className="w-4 h-4 shrink-0" />
          Ca gần nhất: <strong>{upcoming.shiftName}</strong> {hhmm(upcoming.startTime)}–{hhmm(upcoming.endTime)}, {upcoming.workDate === today ? 'hôm nay' : longDayLabel(upcoming.workDate)}
        </p>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_22rem] items-start">
        <MonthCalendar month={month} onMonth={setMonth} selected={selected} onSelect={setSelected}
          renderDay={(day) => ofDay(day).map((row) => (
            <span key={row.scheduleId} className="block truncate rounded px-1 py-0.5 text-[10px] sm:text-[11px] font-semibold bg-emerald-100 text-emerald-800">
              {shortShift(row.shiftName)}<span className="hidden md:inline font-normal"> {hhmm(row.startTime)}–{hhmm(row.endTime)}</span>
            </span>
          ))}
          legend={<LegendDot className="bg-emerald-300">Ca làm</LegendDot>} />

        <section className="bg-white rounded-2xl border border-gray-100 p-4 space-y-3 text-sm xl:sticky xl:top-4">
          <h3 className="font-bold text-gray-900">{longDayLabel(selected)}{selected === today ? ' · hôm nay' : ''}</h3>
          {dayRows.length === 0 && <p className="text-gray-500">Không có ca nào ngày này.</p>}
          {dayRows.map((row) => (
            <div key={row.scheduleId} className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2">
              <p className="font-semibold text-gray-900">{row.shiftName} · {hhmm(row.startTime)}–{hhmm(row.endTime)}</p>
              {row.note && <p className="text-xs text-gray-600">Ghi chú: {row.note}</p>}
            </div>
          ))}
        </section>
      </div>
    </div>
  );
};

export default MySchedule;
