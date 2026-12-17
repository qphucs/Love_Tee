import { useEffect, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Plus, X } from 'lucide-react';
import { myScheduleApi } from '../../services/storeApi';
import useToast from '../../hooks/useToast';
import { addDays, dayLabel, hhmm, isoDate, mondayOf, timeMinutes, weekDays } from '../../utils/week';

const STATUS_STYLE = {
  pending: 'bg-amber-50 text-amber-800 border-amber-200',
  approved: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  rejected: 'bg-red-50 text-red-700 border-red-200 line-through',
  cancelled: 'bg-gray-50 text-gray-400 border-gray-200 line-through',
};

/**
 * /staff/schedule — "Lịch làm của tôi": the week of the signed-in seller (shifts the admin placed and the ones they
 * asked for), and asking for a shift of a day (pending until the admin approves). A sales shift ("Mở ca") can be
 * opened only within an approved shift, from 15 minutes before it starts.
 */
const MySchedule = () => {
  const toast = useToast();
  const [monday, setMonday] = useState(mondayOf());
  const [rows, setRows] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [asking, setAsking] = useState(null); // day being asked for
  const [templateId, setTemplateId] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const today = isoDate(new Date());

  const [version, setVersion] = useState(0);
  const load = () => setVersion((value) => value + 1);

  useEffect(() => {
    let alive = true;
    myScheduleApi.mine(monday, addDays(monday, 6))
      .then((loaded) => { if (alive) setRows(loaded); })
      .catch((err) => { if (alive) setError(err.message); });
    return () => { alive = false; };
  }, [monday, version]);
  useEffect(() => { myScheduleApi.templates().then(setTemplates).catch(() => {}); }, []);

  const register = async () => {
    if (!templateId) { setError('Chọn ca muốn đăng ký.'); return; }
    try {
      await myScheduleApi.register({ workDate: asking, templateId: Number(templateId), note: note.trim() || undefined });
      toast.success('Đã gửi đăng ký, chờ quản lý duyệt');
      setAsking(null);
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

  const approvedMinutes = rows.filter((row) => row.status === 'approved')
    .reduce((sum, row) => sum + timeMinutes(row.endTime) - timeMinutes(row.startTime), 0);

  return (
    <div className="list-page space-y-5">
      <div>
        <h2 className="text-xl font-bold text-gray-900 inline-flex items-center gap-2"><CalendarDays className="w-5 h-5 text-primary-500" /> Lịch làm của tôi</h2>
        <p className="text-sm text-gray-500 mt-1">
          Ca quản lý xếp và ca bạn đăng ký. Bạn chỉ mở ca bán hàng trong ca đã duyệt (từ 15 phút trước giờ bắt đầu).
          {templates.length > 0 && ` Ca trong ngày: ${templates.map((item) => `${item.name} ${hhmm(item.startTime)}–${hhmm(item.endTime)}`).join(', ')}.`}
        </p>
      </div>
      <div className="bg-white rounded-2xl border border-gray-100 p-4 flex flex-wrap items-center gap-3 text-sm">
        <button type="button" aria-label="Tuần trước" onClick={() => setMonday(addDays(monday, -7))} className="p-2 rounded-lg border border-gray-200"><ChevronLeft className="w-4 h-4" /></button>
        <span className="font-semibold">{dayLabel(monday)} – {dayLabel(addDays(monday, 6))}</span>
        <button type="button" aria-label="Tuần sau" onClick={() => setMonday(addDays(monday, 7))} className="p-2 rounded-lg border border-gray-200"><ChevronRight className="w-4 h-4" /></button>
        <button type="button" onClick={() => setMonday(mondayOf())} className="px-3 py-1.5 rounded-lg border border-gray-200 text-xs">Tuần này</button>
        <span className="ml-auto text-gray-600">Đã duyệt tuần này: <strong>{Math.round(approvedMinutes / 6) / 10} giờ</strong></span>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="grid grid-cols-1 sm:grid-cols-7 gap-2">
        {weekDays(monday).map((day) => {
          const ofDay = rows.filter((row) => row.workDate === day);
          return (
            <div key={day} className={`bg-white rounded-2xl border p-3 space-y-2 min-h-32 ${day === today ? 'border-primary-300 ring-1 ring-primary-200' : 'border-gray-100'}`}>
              <p className="text-xs font-semibold text-gray-700">{dayLabel(day)}{day === today ? ' · hôm nay' : ''}</p>
              {ofDay.map((row) => (
                <div key={row.scheduleId} className={`rounded-lg border px-2 py-1.5 text-xs ${STATUS_STYLE[row.status] || ''}`}>
                  <p className="font-semibold">{row.shiftName}</p>
                  <p>{hhmm(row.startTime)}–{hhmm(row.endTime)}</p>
                  <p className="text-[11px] opacity-80">{row.statusLabel}{row.source === 'staff' ? ' · tự đăng ký' : ''}</p>
                  {row.status === 'rejected' && row.note && <p className="text-[11px] no-underline">Lý do: {row.note}</p>}
                  {row.status === 'pending' && (
                    <button type="button" onClick={() => cancel(row)} className="mt-1 text-[11px] underline inline-flex items-center gap-0.5"><X className="w-3 h-3" /> Huỷ</button>
                  )}
                </div>
              ))}
              {day >= today && (
                <button type="button" onClick={() => { setAsking(day); setTemplateId(''); setError(''); }}
                  className="w-full text-xs text-primary-700 border border-dashed border-primary-200 rounded-lg py-1 inline-flex items-center justify-center gap-1">
                  <Plus className="w-3 h-3" /> Đăng ký ca
                </button>
              )}
            </div>
          );
        })}
      </div>
      {asking && (
        <div className="bg-white rounded-2xl border border-primary-100 p-4 space-y-3 text-sm max-w-md">
          <p className="font-semibold">Đăng ký ca {dayLabel(asking)}</p>
          <select value={templateId} onChange={(event) => setTemplateId(event.target.value)} aria-label="Ca" className="w-full input-field">
            <option value="">Chọn ca…</option>
            {templates.map((item) => <option key={item.templateId} value={item.templateId}>{item.name} {hhmm(item.startTime)}–{hhmm(item.endTime)}</option>)}
          </select>
          <input value={note} onChange={(event) => setNote(event.target.value)} maxLength={255} placeholder="Ghi chú cho quản lý (không bắt buộc)" className="w-full input-field" />
          <div className="flex gap-2 justify-end">
            <button type="button" onClick={() => setAsking(null)} className="px-3 py-2 rounded-xl border border-gray-200">Đóng</button>
            <button type="button" onClick={register} className="px-3 py-2 rounded-xl bg-primary-600 text-white font-semibold">Gửi đăng ký</button>
          </div>
        </div>
      )}
    </div>
  );
};

export default MySchedule;
