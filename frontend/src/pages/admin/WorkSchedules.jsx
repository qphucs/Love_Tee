import { useEffect, useState } from 'react';
import { CalendarDays, Check, ChevronLeft, ChevronRight, Copy, Plus, Save, X } from 'lucide-react';
import { scheduleAdminApi } from '../../services/storeApi';
import { staffApi } from '../../services/staffApi';
import useConfirm from '../../hooks/useConfirm';
import useToast from '../../hooks/useToast';
import { addDays, dayLabel, hhmm, isoDate, mondayOf, weekDays } from '../../utils/week';

const CELL_STYLE = {
  approved: 'bg-emerald-50 border-emerald-200 text-emerald-800',
  pending: 'bg-amber-50 border-amber-200 text-amber-800',
};

/**
 * /admin/schedules — "Lịch làm": the week of every active staff member (staff × day). The admin places shifts
 * (approved at once), removes them, copies the previous week, decides the shifts staff asked for, and edits the
 * shift templates (default: Ca sáng 08:00–16:00, Ca chiều 14:00–22:00). A person never has two overlapping shifts.
 */
const WorkSchedules = () => {
  const confirm = useConfirm();
  const toast = useToast();
  const [monday, setMonday] = useState(mondayOf());
  const [staff, setStaff] = useState([]);
  const [rows, setRows] = useState([]);
  const [requests, setRequests] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [adding, setAdding] = useState(null); // { staffId, day }
  const [error, setError] = useState('');
  const today = isoDate(new Date());

  const [version, setVersion] = useState(0);
  const load = () => setVersion((value) => value + 1);

  useEffect(() => {
    let alive = true;
    Promise.all([scheduleAdminApi.schedules({ from: monday, to: addDays(monday, 6) }), scheduleAdminApi.requests()])
      .then(([week, pending]) => {
        if (!alive) return;
        setRows(week.filter((row) => row.status === 'approved' || row.status === 'pending'));
        setRequests(pending);
      })
      .catch((err) => { if (alive) setError(err.message); });
    return () => { alive = false; };
  }, [monday, version]);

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

  const assign = (staffId, day, templateId) => run(async () => {
    await scheduleAdminApi.assign({ staffId, workDate: day, templateId });
    setAdding(null);
  }, 'Đã xếp ca');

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

  const copyWeek = () => confirm({
    title: `Sao chép lịch tuần ${dayLabel(addDays(monday, -7))} sang tuần ${dayLabel(monday)}?`,
    message: 'Chỉ chép các ca đã duyệt. Bỏ qua ca trùng giờ, ngày đã qua và nhân viên đã nghỉ.',
    confirmText: 'Sao chép',
    onConfirm: async () => {
      const result = await scheduleAdminApi.copyWeek(addDays(monday, -7), monday);
      toast.success(`Đã chép ${result.created} ca${result.skipped ? `, bỏ qua ${result.skipped}` : ''}`);
      if (result.skippedReasons?.length) setError(`Bỏ qua: ${result.skippedReasons.join('; ')}`);
      load();
    },
  });

  return (
    <div className="list-page space-y-5">
      <div>
        <h2 className="text-xl font-bold text-gray-900 inline-flex items-center gap-2"><CalendarDays className="w-5 h-5 text-primary-500" /> Lịch làm</h2>
        <p className="text-sm text-gray-500 mt-1">Xếp ca theo tuần, duyệt ca nhân viên đăng ký. Nhân viên chỉ mở ca bán hàng trong ca đã duyệt (từ 15 phút trước giờ bắt đầu).</p>
      </div>

      {requests.length > 0 && (
        <section className="bg-white rounded-2xl border border-amber-200 p-4 space-y-2 text-sm">
          <h3 className="font-semibold text-amber-800">Nhân viên đăng ký chờ duyệt ({requests.length})</h3>
          {requests.map((row) => (
            <div key={row.scheduleId} className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-50 pt-2">
              <span><strong>{row.staffName}</strong> · {row.shiftName} {dayLabel(row.workDate)} ({hhmm(row.startTime)}–{hhmm(row.endTime)}){row.note ? ` · "${row.note}"` : ''}</span>
              <span className="flex gap-2">
                <button type="button" onClick={() => run(() => scheduleAdminApi.approve(row.scheduleId), 'Đã duyệt')}
                  className="px-3 py-1.5 rounded-lg bg-primary-600 text-white text-xs font-semibold inline-flex items-center gap-1"><Check className="w-3.5 h-3.5" /> Duyệt</button>
                <button type="button" onClick={() => reject(row)} className="px-3 py-1.5 rounded-lg border border-red-200 text-red-600 text-xs font-semibold">Từ chối</button>
              </span>
            </div>
          ))}
        </section>
      )}

      <div className="bg-white rounded-2xl border border-gray-100 p-4 flex flex-wrap items-center gap-3 text-sm">
        <button type="button" aria-label="Tuần trước" onClick={() => setMonday(addDays(monday, -7))} className="p-2 rounded-lg border border-gray-200"><ChevronLeft className="w-4 h-4" /></button>
        <span className="font-semibold">{dayLabel(monday)} – {dayLabel(addDays(monday, 6))}</span>
        <button type="button" aria-label="Tuần sau" onClick={() => setMonday(addDays(monday, 7))} className="p-2 rounded-lg border border-gray-200"><ChevronRight className="w-4 h-4" /></button>
        <button type="button" onClick={() => setMonday(mondayOf())} className="px-3 py-1.5 rounded-lg border border-gray-200 text-xs">Tuần này</button>
        <button type="button" onClick={copyWeek} className="ml-auto px-3 py-1.5 rounded-lg border border-gray-200 text-xs inline-flex items-center gap-1"><Copy className="w-3.5 h-3.5" /> Chép lịch tuần trước</button>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="bg-white rounded-2xl border border-gray-100 overflow-x-auto">
        <table className="min-w-full text-xs">
          <thead className="bg-gray-50 text-gray-600">
            <tr>
              <th className="px-3 py-2 text-left w-40">Nhân viên</th>
              {weekDays(monday).map((day) => (
                <th key={day} className={`px-2 py-2 text-left ${day === today ? 'text-primary-700' : ''}`}>{dayLabel(day)}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {staff.map((member) => (
              <tr key={member.staffId}>
                <td className="px-3 py-2 align-top">
                  <p className="font-semibold text-gray-900">{member.fullName}</p>
                  <p className="text-gray-400">{member.staffCode}</p>
                </td>
                {weekDays(monday).map((day) => {
                  const cell = rows.filter((row) => row.staffId === member.staffId && row.workDate === day);
                  const open = adding?.staffId === member.staffId && adding?.day === day;
                  return (
                    <td key={day} className={`px-2 py-2 align-top min-w-28 ${day === today ? 'bg-primary-50/30' : ''}`}>
                      <div className="space-y-1">
                        {cell.map((row) => (
                          <div key={row.scheduleId} className={`rounded-md border px-1.5 py-1 ${CELL_STYLE[row.status] || ''}`}>
                            <p className="font-semibold flex items-center justify-between gap-1">
                              {row.shiftName}
                              {row.status === 'approved' && (
                                <button type="button" aria-label={`Bỏ ${row.shiftName}`} onClick={() => remove(row)} className="opacity-60 hover:opacity-100"><X className="w-3 h-3" /></button>
                              )}
                            </p>
                            <p>{hhmm(row.startTime)}–{hhmm(row.endTime)}{row.status === 'pending' ? ' · chờ duyệt' : ''}</p>
                          </div>
                        ))}
                        {day >= today && (open ? (
                          <select autoFocus aria-label="Chọn ca" defaultValue="" onBlur={() => setAdding(null)}
                            onChange={(event) => event.target.value && assign(member.staffId, day, Number(event.target.value))}
                            className="w-full border border-gray-200 rounded-md py-1 text-xs">
                            <option value="">Chọn ca…</option>
                            {templates.filter((item) => item.active).map((item) => (
                              <option key={item.templateId} value={item.templateId}>{item.name} {hhmm(item.startTime)}–{hhmm(item.endTime)}</option>
                            ))}
                          </select>
                        ) : (
                          <button type="button" aria-label={`Xếp ca ${member.fullName} ${dayLabel(day)}`} onClick={() => setAdding({ staffId: member.staffId, day })}
                            className="w-full text-gray-400 hover:text-primary-700 border border-dashed border-gray-200 rounded-md py-0.5 inline-flex justify-center">
                            <Plus className="w-3 h-3" />
                          </button>
                        ))}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
            {staff.length === 0 && <tr><td colSpan={8} className="px-3 py-6 text-center text-gray-400">Chưa có nhân viên đang làm.</td></tr>}
          </tbody>
        </table>
      </div>

      <TemplateEditor templates={templates} onSaved={loadTemplates} />
    </div>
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
