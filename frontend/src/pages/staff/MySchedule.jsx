import { useEffect, useState } from 'react';
import { CalendarDays, Clock, Plus, X } from 'lucide-react';
import { myScheduleApi } from '../../services/storeApi';
import useToast from '../../hooks/useToast';
import MonthCalendar, { LegendDot } from '../../components/schedule/MonthCalendar';
import {
  addDays, hhmm, isoDate, longDayLabel, monthGridDays, monthOf, shortShift, timeMinutes,
} from '../../utils/week';

const CHIP = {
  approved: 'bg-emerald-100 text-emerald-800',
  pending: 'bg-amber-100 text-amber-800',
  rejected: 'bg-red-50 text-red-600 line-through',
  cancelled: 'bg-gray-100 text-gray-400 line-through',
};
const CARD = {
  approved: 'border-emerald-200 bg-emerald-50',
  pending: 'border-amber-200 bg-amber-50',
  rejected: 'border-red-200 bg-red-50',
  cancelled: 'border-gray-200 bg-gray-50',
};

/**
 * /staff/schedule — "Lịch làm của tôi" as a wall calendar of the month: shifts the admin placed and the ones the
 * seller asked for. Clicking a day shows its shifts and lets the seller ask for one (pending until the admin
 * approves). A sales shift ("Mở ca") opens only within an approved shift, from 15 minutes before it starts.
 */
const MySchedule = () => {
  const toast = useToast();
  const today = isoDate(new Date());
  const [month, setMonth] = useState(monthOf());
  const [selected, setSelected] = useState(today);
  const [rows, setRows] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [templateId, setTemplateId] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);
  const load = () => setVersion((value) => value + 1);

  useEffect(() => {
    let alive = true;
    const days = monthGridDays(month);
    myScheduleApi.mine(days[0], days[days.length - 1])
      .then((loaded) => { if (alive) setRows(loaded); })
      .catch((err) => { if (alive) setError(err.message); });
    return () => { alive = false; };
  }, [month, version]);
  useEffect(() => { myScheduleApi.templates().then(setTemplates).catch(() => {}); }, []);

  const ofDay = (day) => rows.filter((row) => row.workDate === day)
    .sort((a, b) => timeMinutes(a.startTime) - timeMinutes(b.startTime));
  const inMonth = rows.filter((row) => row.workDate.slice(0, 7) === month.slice(0, 7));
  const approvedHours = Math.round(inMonth.filter((row) => row.status === 'approved')
    .reduce((sum, row) => sum + timeMinutes(row.endTime) - timeMinutes(row.startTime), 0) / 6) / 10;
  const approvedCount = inMonth.filter((row) => row.status === 'approved').length;
  const pendingCount = inMonth.filter((row) => row.status === 'pending').length;
  const upcoming = rows.filter((row) => row.status === 'approved' && row.workDate >= today && row.workDate <= addDays(today, 6))
    .sort((a, b) => (a.workDate + a.startTime).localeCompare(b.workDate + b.startTime))[0];

  const pick = (day) => { setSelected(day); setTemplateId(''); setNote(''); setError(''); };

  const register = async () => {
    if (!templateId) { setError('Chọn ca muốn đăng ký.'); return; }
    try {
      await myScheduleApi.register({ workDate: selected, templateId: Number(templateId), note: note.trim() || undefined });
      toast.success('Đã gửi đăng ký, chờ quản lý duyệt');
      setTemplateId('');
      setNote('');
      setError('');
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const cancel = async (schedule) => {
    try {
      await myScheduleApi.cancel(schedule.scheduleId);
      toast.success('Đã huỷ đăng ký');
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const dayRows = ofDay(selected);
  const taken = new Set(dayRows.filter((row) => row.status === 'approved' || row.status === 'pending').map((row) => row.shiftName));

  return (
    <div className="list-page space-y-4">
      <div>
        <h2 className="text-xl font-bold text-gray-900 inline-flex items-center gap-2"><CalendarDays className="w-5 h-5 text-primary-500" /> Lịch làm của tôi</h2>
        <p className="text-sm text-gray-500 mt-1">Bấm vào một ngày để xem ca hoặc đăng ký ca. Bạn chỉ mở ca bán hàng trong ca đã duyệt, từ 15 phút trước giờ bắt đầu.</p>
      </div>

      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="bg-white rounded-2xl border border-gray-100 p-3">
          <p className="text-lg font-bold text-emerald-700">{approvedCount}</p>
          <p className="text-[11px] text-gray-500">ca đã duyệt</p>
        </div>
        <div className="bg-white rounded-2xl border border-gray-100 p-3">
          <p className="text-lg font-bold text-gray-900">{approvedHours}h</p>
          <p className="text-[11px] text-gray-500">giờ làm trong tháng</p>
        </div>
        <div className="bg-white rounded-2xl border border-gray-100 p-3">
          <p className={`text-lg font-bold ${pendingCount ? 'text-amber-600' : 'text-gray-400'}`}>{pendingCount}</p>
          <p className="text-[11px] text-gray-500">chờ duyệt</p>
        </div>
      </div>

      {upcoming && (
        <p className="bg-primary-50 border border-primary-100 rounded-2xl px-4 py-2.5 text-sm text-primary-800 inline-flex items-center gap-2">
          <Clock className="w-4 h-4 shrink-0" />
          Ca gần nhất: <strong>{upcoming.shiftName}</strong> {hhmm(upcoming.startTime)}–{hhmm(upcoming.endTime)}, {upcoming.workDate === today ? 'hôm nay' : longDayLabel(upcoming.workDate)}
        </p>
      )}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_22rem] items-start">
        <MonthCalendar month={month} onMonth={setMonth} selected={selected} onSelect={pick}
          renderDay={(day) => ofDay(day).filter((row) => row.status !== 'cancelled').map((row) => (
            <span key={row.scheduleId} className={`block truncate rounded px-1 py-0.5 text-[10px] sm:text-[11px] font-semibold ${CHIP[row.status] || ''}`}>
              {shortShift(row.shiftName)}<span className="hidden md:inline font-normal"> {hhmm(row.startTime)}–{hhmm(row.endTime)}</span>
            </span>
          ))}
          legend={<>
            <LegendDot className="bg-emerald-300">Đã duyệt</LegendDot>
            <LegendDot className="bg-amber-300">Chờ duyệt</LegendDot>
            <LegendDot className="bg-red-200">Bị từ chối</LegendDot>
            {templates.length > 0 && <span className="text-gray-400">Ca: {templates.map((item) => `${item.name} ${hhmm(item.startTime)}–${hhmm(item.endTime)}`).join(' · ')}</span>}
          </>} />

        <section className="bg-white rounded-2xl border border-gray-100 p-4 space-y-3 text-sm xl:sticky xl:top-4">
          <h3 className="font-bold text-gray-900">{longDayLabel(selected)}{selected === today ? ' · hôm nay' : ''}</h3>
          {dayRows.length === 0 && <p className="text-gray-500">Chưa có ca nào ngày này.</p>}
          {dayRows.map((row) => (
            <div key={row.scheduleId} className={`rounded-xl border px-3 py-2 ${CARD[row.status] || ''}`}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-gray-900">{row.shiftName} · {hhmm(row.startTime)}–{hhmm(row.endTime)}</p>
                  <p className="text-xs text-gray-600">{row.statusLabel}{row.source === 'staff' ? ' · bạn tự đăng ký' : ' · quản lý xếp'}</p>
                  {row.status === 'rejected' && row.note && <p className="text-xs text-red-600">Lý do: {row.note}</p>}
                </div>
                {row.status === 'pending' && (
                  <button type="button" onClick={() => cancel(row)}
                    className="shrink-0 px-2 py-1 rounded-lg border border-gray-200 bg-white text-xs inline-flex items-center gap-1"><X className="w-3 h-3" /> Huỷ</button>
                )}
              </div>
            </div>
          ))}

          {selected >= today ? (
            <div className="border-t border-gray-100 pt-3 space-y-2">
              <p className="font-semibold text-gray-900 inline-flex items-center gap-1"><Plus className="w-4 h-4" /> Đăng ký ca</p>
              <div className="flex flex-wrap gap-2">
                {templates.filter((item) => item.active !== false).map((item) => {
                  const disabled = taken.has(item.name);
                  const active = String(item.templateId) === templateId;
                  return (
                    <button key={item.templateId} type="button" disabled={disabled} onClick={() => setTemplateId(String(item.templateId))}
                      className={`px-3 py-2 rounded-xl border text-left text-xs disabled:opacity-40 ${active ? 'border-primary-500 bg-primary-50 text-primary-800' : 'border-gray-200'}`}>
                      <span className="block font-semibold">{item.name}</span>{hhmm(item.startTime)}–{hhmm(item.endTime)}
                    </button>
                  );
                })}
              </div>
              <input value={note} onChange={(event) => setNote(event.target.value)} maxLength={255}
                placeholder="Ghi chú cho quản lý (không bắt buộc)" className="w-full input-field" />
              <button type="button" onClick={register} disabled={!templateId}
                className="w-full px-3 py-2 rounded-xl bg-primary-600 text-white font-semibold disabled:opacity-50">Gửi đăng ký</button>
            </div>
          ) : <p className="text-xs text-gray-400">Ngày đã qua, không đăng ký thêm.</p>}
          {error && <p className="text-red-600">{error}</p>}
        </section>
      </div>
    </div>
  );
};

export default MySchedule;
