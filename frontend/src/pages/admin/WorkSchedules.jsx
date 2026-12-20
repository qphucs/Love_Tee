import { useEffect, useState } from 'react';
import { CalendarDays, Check, Copy, Plus, Save, UserPlus, X } from 'lucide-react';
import { scheduleAdminApi } from '../../services/storeApi';
import { staffApi } from '../../services/staffApi';
import useConfirm from '../../hooks/useConfirm';
import useToast from '../../hooks/useToast';
import MonthCalendar, { LegendDot } from '../../components/schedule/MonthCalendar';
import {
  addDays, dayLabel, hhmm, isoDate, longDayLabel, mondayOf, monthGridDays, monthOf, shortShift, timeMinutes,
} from '../../utils/week';

const firstName = (name) => String(name || '').trim().split(/\s+/).pop();

/**
 * /admin/schedules — "Lịch làm" as a wall calendar of the month. Each day shows how many people work each shift
 * (and who, when one person is picked); clicking a day opens it beside the calendar to place shifts (approved at
 * once), remove them and decide what staff asked for. Also: copy last week, and the shift templates
 * (default Ca sáng 08:00–16:00, Ca chiều 14:00–22:00). A person never has two overlapping shifts.
 */
const WorkSchedules = () => {
  const confirm = useConfirm();
  const toast = useToast();
  const today = isoDate(new Date());
  const [month, setMonth] = useState(monthOf());
  const [selected, setSelected] = useState(today);
  const [staffFilter, setStaffFilter] = useState('');
  const [staff, setStaff] = useState([]);
  const [rows, setRows] = useState([]);
  const [requests, setRequests] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);
  const load = () => setVersion((value) => value + 1);

  useEffect(() => {
    let alive = true;
    const days = monthGridDays(month);
    Promise.all([scheduleAdminApi.schedules({ from: days[0], to: days[days.length - 1] }), scheduleAdminApi.requests()])
      .then(([loaded, pending]) => {
        if (!alive) return;
        setRows(loaded.filter((row) => row.status === 'approved' || row.status === 'pending'));
        setRequests(pending);
      })
      .catch((err) => { if (alive) setError(err.message); });
    return () => { alive = false; };
  }, [month, version]);

  const loadTemplates = () => scheduleAdminApi.templates().then(setTemplates).catch(() => {});
  useEffect(() => {
    loadTemplates();
    staffApi.getStaffList({ status: true, page: 0, size: 100 })
      .then((response) => setStaff(response.data?.items || []))
      .catch(() => {});
  }, []);

  const run = async (action, message) => {
    try {
      setError('');
      await action();
      if (message) toast.success(message);
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const remove = (row) => confirm({
    title: `Bỏ ${row.shiftName} ${dayLabel(row.workDate)} của ${row.staffName}?`,
    message: 'Nhân viên được thông báo. Ca đã mở bán hàng thì không bỏ được.',
    confirmText: 'Bỏ ca',
    tone: 'danger',
    onConfirm: async () => { await scheduleAdminApi.remove(row.scheduleId); toast.success('Đã bỏ ca'); load(); },
  });

  const reject = (row) => confirm({
    title: `Từ chối ${row.staffName} đăng ký ${row.shiftName} ${dayLabel(row.workDate)}?`,
    input: { label: 'Lý do (nhân viên sẽ đọc)', required: true, requiredMessage: 'Vui lòng ghi lý do' },
    confirmText: 'Từ chối',
    tone: 'danger',
    onConfirm: async (note) => { await scheduleAdminApi.reject(row.scheduleId, note.trim()); toast.success('Đã từ chối'); load(); },
  });

  const week = mondayOf(selected);
  const copyWeek = () => confirm({
    title: `Chép lịch tuần ${dayLabel(addDays(week, -7))} sang tuần ${dayLabel(week)} – ${dayLabel(addDays(week, 6))}?`,
    message: 'Chỉ chép các ca đã duyệt. Bỏ qua ca trùng giờ, ngày đã qua và nhân viên đã nghỉ.',
    confirmText: 'Sao chép',
    onConfirm: async () => {
      const result = await scheduleAdminApi.copyWeek(addDays(week, -7), week);
      toast.success(`Đã chép ${result.created} ca${result.skipped ? `, bỏ qua ${result.skipped}` : ''}`);
      if (result.skippedReasons?.length) setError(`Bỏ qua: ${result.skippedReasons.join('; ')}`);
      load();
    },
  });

  const shown = staffFilter ? rows.filter((row) => String(row.staffId) === staffFilter) : rows;
  const ofDay = (day) => shown.filter((row) => row.workDate === day);
  const activeTemplates = templates.filter((item) => item.active);
  const order = (name) => {
    const index = templates.findIndex((item) => item.name === name);
    return index < 0 ? 99 : index;
  };

  const renderDay = (day) => {
    const dayRows = ofDay(day);
    const groups = {};
    dayRows.filter((row) => row.status === 'approved').forEach((row) => { (groups[row.shiftName] ||= []).push(row); });
    const pending = dayRows.filter((row) => row.status === 'pending').length;
    return (
      <>
        {Object.keys(groups).sort((a, b) => order(a) - order(b)).map((name) => (
          <span key={name} className={`block truncate rounded px-1 py-0.5 text-[10px] sm:text-[11px] font-semibold ${order(name) % 2 ? 'bg-sky-100 text-sky-800' : 'bg-emerald-100 text-emerald-800'}`}>
            {shortShift(name)}{staffFilter ? '' : ` · ${groups[name].length}`}
            <span className="hidden lg:inline font-normal"> {groups[name].map((row) => firstName(row.staffName)).join(', ')}</span>
          </span>
        ))}
        {pending > 0 && <span className="block truncate rounded px-1 py-0.5 text-[10px] sm:text-[11px] font-semibold bg-amber-100 text-amber-800">{pending} chờ duyệt</span>}
      </>
    );
  };

  const dayRows = rows.filter((row) => row.workDate === selected);
  const pick = (day) => { setSelected(day); if (day.slice(0, 7) !== month.slice(0, 7)) setMonth(monthOf(day)); };

  return (
    <div className="list-page space-y-4">
      <div>
        <h2 className="text-xl font-bold text-gray-900 inline-flex items-center gap-2"><CalendarDays className="w-5 h-5 text-primary-500" /> Lịch làm</h2>
        <p className="text-sm text-gray-500 mt-1">Bấm vào một ngày để xếp ca, bỏ ca hoặc duyệt ca nhân viên đăng ký. Nhân viên chỉ mở ca bán hàng trong ca đã duyệt (từ 15 phút trước giờ bắt đầu).</p>
      </div>

      {requests.length > 0 && (
        <section className="bg-white rounded-2xl border border-amber-200 p-4 space-y-2 text-sm">
          <h3 className="font-semibold text-amber-800">Nhân viên đăng ký chờ duyệt ({requests.length})</h3>
          {requests.map((row) => (
            <div key={row.scheduleId} className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-50 pt-2">
              <button type="button" onClick={() => pick(row.workDate)} className="text-left hover:underline">
                <strong>{row.staffName}</strong> · {row.shiftName} {dayLabel(row.workDate)} ({hhmm(row.startTime)}–{hhmm(row.endTime)}){row.note ? ` · "${row.note}"` : ''}
              </button>
              <span className="flex gap-2">
                <button type="button" onClick={() => run(() => scheduleAdminApi.approve(row.scheduleId), 'Đã duyệt')}
                  className="px-3 py-1.5 rounded-lg bg-primary-600 text-white text-xs font-semibold inline-flex items-center gap-1"><Check className="w-3.5 h-3.5" /> Duyệt</button>
                <button type="button" onClick={() => reject(row)} className="px-3 py-1.5 rounded-lg border border-red-200 text-red-600 text-xs font-semibold">Từ chối</button>
              </span>
            </div>
          ))}
        </section>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_24rem] items-start">
        <MonthCalendar month={month} onMonth={setMonth} selected={selected} onSelect={pick} renderDay={renderDay}
          toolbar={(
            <select value={staffFilter} onChange={(event) => setStaffFilter(event.target.value)} aria-label="Lọc nhân viên"
              className="px-3 py-1.5 border border-gray-200 rounded-lg bg-white text-xs">
              <option value="">Tất cả nhân viên</option>
              {staff.map((member) => <option key={member.staffId} value={member.staffId}>{member.fullName}</option>)}
            </select>
          )}
          legend={<>
            <LegendDot className="bg-emerald-300">{templates[0]?.name || 'Ca 1'}</LegendDot>
            {templates[1] && <LegendDot className="bg-sky-300">{templates[1].name}</LegendDot>}
            <LegendDot className="bg-amber-300">Chờ duyệt</LegendDot>
            <span className="text-gray-400">Số sau tên ca = số người làm</span>
          </>} />

        <DayPanel day={selected} today={today} rows={dayRows} templates={activeTemplates} staff={staff}
          onAssign={(staffId, templateId) => run(() => scheduleAdminApi.assign({ staffId, workDate: selected, templateId }), 'Đã xếp ca')}
          onApprove={(row) => run(() => scheduleAdminApi.approve(row.scheduleId), 'Đã duyệt')}
          onReject={reject} onRemove={remove} onCopyWeek={copyWeek} week={week} />
      </div>

      <TemplateEditor templates={templates} onSaved={loadTemplates} />
    </div>
  );
};

/** One day: who works each shift, with the actions of that day. */
const DayPanel = ({ day, today, rows, templates, staff, onAssign, onApprove, onReject, onRemove, onCopyWeek, week }) => {
  const [adding, setAdding] = useState({}); // templateId → staffId picked
  const editable = day >= today;
  const byStart = (a, b) => timeMinutes(a.startTime) - timeMinutes(b.startTime);
  const names = [...new Set([...templates.map((item) => item.name), ...rows.map((row) => row.shiftName)])];
  return (
    <section className="bg-white rounded-2xl border border-gray-100 p-4 space-y-3 text-sm xl:sticky xl:top-4">
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-bold text-gray-900">{longDayLabel(day)}{day === today ? ' · hôm nay' : ''}</h3>
        <button type="button" onClick={onCopyWeek} title={`Chép lịch tuần trước sang tuần ${dayLabel(week)}`}
          className="shrink-0 px-2 py-1 rounded-lg border border-gray-200 text-[11px] inline-flex items-center gap-1"><Copy className="w-3 h-3" /> Chép tuần trước</button>
      </div>
      {names.map((name) => {
        const template = templates.find((item) => item.name === name);
        const inShift = rows.filter((row) => row.shiftName === name).sort(byStart);
        const busy = new Set(rows.map((row) => row.staffId));
        const free = staff.filter((member) => !busy.has(member.staffId));
        const picked = adding[template?.templateId] || '';
        return (
          <div key={name} className="rounded-xl border border-gray-100 p-3 space-y-2">
            <p className="font-semibold text-gray-900 flex justify-between">
              <span>{name}</span>
              <span className="text-xs font-normal text-gray-500">
                {template ? `${hhmm(template.startTime)}–${hhmm(template.endTime)}` : inShift[0] ? `${hhmm(inShift[0].startTime)}–${hhmm(inShift[0].endTime)}` : ''}
                {' · '}{inShift.filter((row) => row.status === 'approved').length} người
              </span>
            </p>
            {inShift.length === 0 && <p className="text-xs text-gray-400">Chưa xếp ai.</p>}
            {inShift.map((row) => (
              <div key={row.scheduleId} className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 ${row.status === 'pending' ? 'bg-amber-50' : 'bg-gray-50'}`}>
                <span className="min-w-0 truncate">
                  {row.staffName}
                  {row.status === 'pending' && <span className="ml-1 text-[11px] font-semibold text-amber-700">chờ duyệt</span>}
                </span>
                {row.status === 'pending' ? (
                  <span className="flex gap-1 shrink-0">
                    <button type="button" onClick={() => onApprove(row)} className="px-2 py-1 rounded-md bg-primary-600 text-white text-[11px] font-semibold">Duyệt</button>
                    <button type="button" onClick={() => onReject(row)} className="px-2 py-1 rounded-md border border-red-200 text-red-600 text-[11px] font-semibold">Từ chối</button>
                  </span>
                ) : editable && (
                  <button type="button" aria-label={`Bỏ ca của ${row.staffName}`} onClick={() => onRemove(row)}
                    className="p-1 rounded-md text-gray-400 hover:text-red-600 hover:bg-red-50"><X className="w-3.5 h-3.5" /></button>
                )}
              </div>
            ))}
            {editable && template && (
              <div className="flex gap-2">
                <select value={picked} aria-label={`Thêm nhân viên vào ${name}`}
                  onChange={(event) => setAdding((current) => ({ ...current, [template.templateId]: event.target.value }))}
                  className="flex-1 min-w-0 border border-gray-200 rounded-lg px-2 py-1.5 text-xs bg-white">
                  <option value="">{free.length ? 'Chọn nhân viên…' : 'Ai cũng đã có ca ngày này'}</option>
                  {free.map((member) => <option key={member.staffId} value={member.staffId}>{member.fullName}</option>)}
                </select>
                <button type="button" disabled={!picked}
                  onClick={() => { onAssign(Number(picked), template.templateId); setAdding((current) => ({ ...current, [template.templateId]: '' })); }}
                  className="px-3 py-1.5 rounded-lg bg-gray-900 text-white text-xs inline-flex items-center gap-1 disabled:opacity-40">
                  <UserPlus className="w-3.5 h-3.5" /> Xếp
                </button>
              </div>
            )}
          </div>
        );
      })}
      {!editable && <p className="text-xs text-gray-400">Ngày đã qua: chỉ xem.</p>}
    </section>
  );
};

/** Shift templates: a staff member is placed on one of these; editing one never moves shifts already planned. */
const TemplateEditor = ({ templates, onSaved }) => {
  const toast = useToast();
  const [drafts, setDrafts] = useState({});
  const [error, setError] = useState('');
  const rows = [...templates, { templateId: null, name: '', startTime: '', endTime: '', active: true }];

  const draftOf = (row) => drafts[row.templateId ?? 'new'] || { name: row.name, startTime: hhmm(row.startTime), endTime: hhmm(row.endTime), active: row.active };
  const change = (row, patch) => setDrafts((current) => ({ ...current, [row.templateId ?? 'new']: { ...draftOf(row), ...patch } }));

  const save = async (row) => {
    const draft = draftOf(row);
    try {
      setError('');
      await scheduleAdminApi.saveTemplate(row.templateId, { ...draft, name: draft.name.trim() });
      toast.success(row.templateId ? 'Đã lưu ca' : 'Đã thêm ca');
      setDrafts((current) => ({ ...current, [row.templateId ?? 'new']: undefined }));
      onSaved();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <section className="bg-white rounded-2xl border border-gray-100 p-4 space-y-3 text-sm">
      <div>
        <h3 className="font-semibold text-gray-900">Ca trong ngày</h3>
        <p className="text-xs text-gray-500">Mỗi ca khoảng 8 tiếng; hai ca chồng nhau để bàn giao giờ cao điểm. Sửa giờ chỉ áp dụng cho lịch xếp sau đó.</p>
      </div>
      {rows.map((row) => {
        const draft = draftOf(row);
        return (
          <div key={row.templateId ?? 'new'} className="grid grid-cols-2 sm:grid-cols-[11rem_8rem_0.75rem_8rem_6rem_auto] items-center gap-2 max-w-3xl">
            <input value={draft.name} onChange={(event) => change(row, { name: event.target.value })} placeholder="Tên ca mới"
              aria-label="Tên ca" maxLength={50} className="input-field py-1.5" />
            <input type="time" value={draft.startTime} onChange={(event) => change(row, { startTime: event.target.value })} aria-label="Bắt đầu" className="input-field py-1.5" />
            <span className="hidden sm:block text-center">–</span>
            <input type="time" value={draft.endTime} onChange={(event) => change(row, { endTime: event.target.value })} aria-label="Kết thúc" className="input-field py-1.5" />
            {row.templateId ? (
              <label className="text-xs inline-flex items-center gap-1">
                <input type="checkbox" checked={draft.active} onChange={(event) => change(row, { active: event.target.checked })} /> Đang dùng
              </label>
            ) : <span />}
            <button type="button" onClick={() => save(row)} disabled={!draft.name.trim() || !draft.startTime || !draft.endTime}
              className="justify-self-start px-3 py-1.5 rounded-lg bg-gray-900 text-white text-xs inline-flex items-center justify-center gap-1 disabled:opacity-40 whitespace-nowrap">
              {row.templateId ? <><Save className="w-3.5 h-3.5" /> Lưu</> : <><Plus className="w-3.5 h-3.5" /> Thêm ca</>}
            </button>
          </div>
        );
      })}
      {error && <p className="text-red-600">{error}</p>}
    </section>
  );
};

export default WorkSchedules;
