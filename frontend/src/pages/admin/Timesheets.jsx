import { Fragment, useEffect, useState } from 'react';
import { AlertTriangle, ClipboardList, Download, Trash2 } from 'lucide-react';
import { scheduleAdminApi } from '../../services/storeApi';
import useToast from '../../hooks/useToast';
import useConfirm from '../../hooks/useConfirm';
import RowActions from '../../components/shared/RowActions';
import Modal from '../../components/ui/Modal';
import NumberInput, { MoneyInput } from '../../components/ui/NumberInput';
import { formatCurrency } from '../../utils/formatCurrency';
import { addDays, dayLabel, hhmm, isoDate, minutesLabel, mondayOf } from '../../utils/week';

const STATE_STYLE = {
  ok: 'bg-emerald-50 text-emerald-700',
  working: 'bg-sky-50 text-sky-700',
  upcoming: 'bg-gray-100 text-gray-500',
  late: 'bg-amber-50 text-amber-700',
  early: 'bg-amber-50 text-amber-700',
  late_early: 'bg-amber-50 text-amber-700',
  absent: 'bg-red-50 text-red-600',
};

const monthRange = () => {
  const now = new Date();
  return { from: isoDate(new Date(now.getFullYear(), now.getMonth(), 1)), to: isoDate(new Date(now.getFullYear(), now.getMonth() + 1, 0)) };
};

const previousMonthRange = () => {
  const now = new Date();
  return { from: isoDate(new Date(now.getFullYear(), now.getMonth() - 1, 1)), to: isoDate(new Date(now.getFullYear(), now.getMonth(), 0)) };
};

const todayRange = () => {
  const today = isoDate(new Date());
  return { from: today, to: today };
};

const QUICK_BUTTON = 'px-3 py-1.5 rounded-lg border border-gray-200 text-xs';

/** 21 → "21 phút", 743 → "12 giờ 23 phút". */
const duration = (minutes) => {
  const value = Math.abs(minutes || 0);
  const hours = Math.floor(value / 60);
  const rest = value % 60;
  if (!hours) return `${rest} phút`;
  return rest ? `${hours} giờ ${rest} phút` : `${hours} giờ`;
};

/** 0.94 → "0,94" (ngày công). */
const units = (value) => Number(value || 0).toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** "07:47", or "21/12 01:30" when it is not the day of the shift. */
const clock = (dateTime, workDate) => {
  if (!dateTime) return '';
  const [date, time] = dateTime.split('T');
  const hm = time.slice(0, 5);
  return date === workDate ? hm : `${date.slice(8, 10)}/${date.slice(5, 7)} ${hm}`;
};

/** Shifts and adjustments of one staff member grouped by day, oldest first. */
const daysOf = (row) => {
  const byDate = new Map();
  const entry = (date) => {
    if (!byDate.has(date)) byDate.set(date, { date, shifts: [], adjustments: [] });
    return byDate.get(date);
  };
  row.days.forEach((day) => entry(day.workDate).shifts.push(day));
  row.adjustments.forEach((item) => entry(item.workDate).adjustments.push(item));
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
};

const Detail = ({ row, onDeleteAdjustment }) => (
  <div className="space-y-2">
    <table className="w-full text-xs whitespace-nowrap">
      <thead className="text-gray-500">
        <tr>
          <th className="text-left py-1.5 pl-2">Ngày</th>
          <th className="text-left">Ca được xếp</th>
          <th className="text-left">Vào – Ra</th>
          <th className="text-right">Giờ công</th>
          <th className="text-right">Đi muộn</th>
          <th className="text-right">Về sớm</th>
          <th className="text-right">Công</th>
          <th className="text-left pl-4">Tình trạng</th>
        </tr>
      </thead>
      <tbody>
        {daysOf(row).map((group) => (
          <Fragment key={group.date}>
            {group.shifts.map((day, index) => (
              <tr key={day.scheduleId} className={index === 0 ? 'border-t border-gray-200' : ''}>
                <td className="py-1.5 pl-2 font-medium text-gray-800">{index === 0 ? dayLabel(day.workDate) : ''}</td>
                <td>{day.shiftName} <span className="text-gray-500">{hhmm(day.startTime)}–{hhmm(day.endTime)}</span></td>
                <td className="tabular-nums">
                  {day.openedAt ? `${clock(day.openedAt, day.workDate)} – ${day.closedAt ? clock(day.closedAt, day.workDate) : 'chưa chốt'}` : '—'}
                </td>
                <td className="text-right tabular-nums">{day.state === 'upcoming' ? '' : minutesLabel(day.workedMinutes)}</td>
                <td className="text-right text-amber-700">{day.lateMinutes ? duration(day.lateMinutes) : ''}</td>
                <td className="text-right text-amber-700">{day.earlyMinutes ? duration(day.earlyMinutes) : ''}</td>
                <td className="text-right tabular-nums font-semibold">{day.state === 'upcoming' ? '' : units(day.workUnits)}</td>
                <td className="pl-4">
                  <span className={`inline-block px-2 py-0.5 rounded-full ${STATE_STYLE[day.state] || ''}`}>{day.stateLabel}</span>
                  {day.forgotClose && (
                    <span className="ml-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-orange-50 text-orange-700"
                      title="Ca bán hàng được chốt (hoặc vẫn mở) sau giờ kết thúc ca hơn 2 giờ. Giờ công chỉ tính trong khung ca.">
                      <AlertTriangle className="w-3 h-3" /> Quên chốt ca
                    </span>
                  )}
                </td>
              </tr>
            ))}
            {group.adjustments.map((item, index) => (
              <tr key={`a${item.adjustmentId}`} className={`text-violet-700 ${!group.shifts.length && index === 0 ? 'border-t border-gray-200' : ''}`}>
                <td className="py-1.5 pl-2 font-medium">{!group.shifts.length && index === 0 ? dayLabel(item.workDate) : ''}</td>
                <td colSpan={2}>Chỉnh công: {item.reason}{item.createdBy ? <span className="text-violet-400"> · {item.createdBy}</span> : ''}</td>
                <td className="text-right tabular-nums font-semibold">{item.minutes > 0 ? '+' : ''}{minutesLabel(item.minutes)}</td>
                <td colSpan={2} />
                <td className="text-right tabular-nums">{item.minutes > 0 ? '+' : '−'}{units(Math.abs(item.minutes) / 480)}</td>
                <td className="pl-4">
                  <button type="button" onClick={() => onDeleteAdjustment(item)} title="Xóa lần chỉnh công" aria-label="Xóa lần chỉnh công"
                    className="p-1 rounded-md text-gray-400 hover:text-red-600 hover:bg-red-50"><Trash2 className="w-3.5 h-3.5" /></button>
                </td>
              </tr>
            ))}
          </Fragment>
        ))}
      </tbody>
    </table>
    <p className="text-[11px] text-gray-500 pl-2">
      Giờ công chỉ tính phần ca bán hàng nằm trong khung ca được xếp. Công = giờ công ÷ giờ ca (đủ ca = 1). Chỉnh công đổi ra công theo 8 giờ = 1 công.
    </p>
  </div>
);

const EMPTY_ADJUST = { workDate: isoDate(new Date()), sign: 1, hours: null, minutes: null, reason: '' };

/** Pencil of a row: hourly wage of the staff member, add minutes to a day, remove an adjustment typed by mistake. */
const EditStaffModal = ({ row, onClose, onChanged, onDeleteAdjustment }) => {
  const toast = useToast();
  const [wage, setWage] = useState(row.hourlyWage == null ? null : Number(row.hourlyWage));
  const [form, setForm] = useState(EMPTY_ADJUST);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const total = (form.hours || 0) * 60 + (form.minutes || 0);
  const previewPay = wage == null ? 0 : Math.round((row.payableMinutes * wage) / 60);

  const saveWage = async () => {
    setBusy(true);
    setError('');
    try {
      await scheduleAdminApi.setHourlyWage(row.staffId, wage);
      toast.success(`Đã cập nhật lương / giờ của ${row.staffName}`);
      onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const addAdjustment = async () => {
    setBusy(true);
    setError('');
    try {
      await scheduleAdminApi.adjust({ staffId: row.staffId, workDate: form.workDate, minutes: form.sign * total, reason: form.reason.trim() });
      toast.success('Đã chỉnh công');
      setForm(EMPTY_ADJUST);
      onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open title={`Chỉnh sửa: ${row.staffName}`} description={row.staffCode} onClose={onClose} size="md"
      footer={<button type="button" onClick={onClose} className="px-4 py-2 rounded-xl border border-gray-200 text-sm">Đóng</button>}>
      <div className="space-y-5 text-sm">
        {error && <p className="text-red-600">{error}</p>}
        <section className="space-y-2">
          <h3 className="font-semibold text-gray-900">Lương theo giờ</h3>
          <div className="flex items-start gap-2">
            <MoneyInput value={wage} onValueChange={setWage} min={0} max={10_000_000} label="Lương / giờ" placeholder="VD: 25.000"
              wrapperClassName="w-48" className="input-field w-full" aria-label="Lương theo giờ" />
            <button type="button" onClick={saveWage} disabled={busy || wage === (row.hourlyWage == null ? null : Number(row.hourlyWage))}
              className="px-3 py-2 rounded-xl bg-primary-600 text-white font-semibold disabled:opacity-50">Lưu lương</button>
          </div>
          <p className="text-xs text-gray-500">
            Lưu vào hồ sơ nhân viên, áp dụng cho bảng công ngay. Kỳ này: {minutesLabel(row.payableMinutes)} giờ × {formatCurrency(wage || 0)} = <strong>{formatCurrency(previewPay)}</strong>
          </p>
        </section>

        <section className="space-y-2 border-t border-gray-100 pt-4">
          <h3 className="font-semibold text-gray-900">Chỉnh công theo ngày</h3>
          <p className="text-xs text-gray-500">Dùng khi nhân viên ở lại làm thêm, quên mở / chốt ca, hoặc cần trừ công. Bắt buộc ghi lý do.</p>
          <div className="grid grid-cols-2 gap-2">
            <input type="date" value={form.workDate} max={isoDate(new Date())} onChange={(event) => setForm({ ...form, workDate: event.target.value })}
              aria-label="Ngày chỉnh công" className="input-field w-full" />
            <select value={form.sign} onChange={(event) => setForm({ ...form, sign: Number(event.target.value) })} aria-label="Cộng hay trừ" className="input-field w-full">
              <option value={1}>Cộng thêm</option>
              <option value={-1}>Trừ bớt</option>
            </select>
            <NumberInput value={form.hours} onValueChange={(hours) => setForm({ ...form, hours })} min={0} max={24} suffix="giờ" label="Số giờ"
              placeholder="0" className="input-field w-full" aria-label="Số giờ" />
            <NumberInput value={form.minutes} onValueChange={(minutes) => setForm({ ...form, minutes })} min={0} max={59} suffix="phút" label="Số phút"
              placeholder="0" className="input-field w-full" aria-label="Số phút" />
          </div>
          <input value={form.reason} onChange={(event) => setForm({ ...form, reason: event.target.value })} maxLength={255} aria-label="Lý do"
            placeholder="Lý do, VD: ở lại kiểm kho sau ca" className="w-full input-field" />
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-gray-500">{total > 0 ? `${form.sign > 0 ? 'Cộng' : 'Trừ'} ${duration(total)} (${units(total / 480)} công)` : ''}</span>
            <button type="button" onClick={addAdjustment} disabled={busy || total <= 0 || total > 1440 || !form.reason.trim()}
              className="px-3 py-2 rounded-xl bg-primary-600 text-white font-semibold disabled:opacity-50">Lưu chỉnh công</button>
          </div>
        </section>

        <section className="space-y-2 border-t border-gray-100 pt-4">
          <h3 className="font-semibold text-gray-900">Các lần chỉnh công trong kỳ</h3>
          {row.adjustments.length === 0 ? <p className="text-xs text-gray-500">Chưa có lần chỉnh nào.</p> : (
            <ul className="divide-y divide-gray-100 border border-gray-100 rounded-xl">
              {row.adjustments.map((item) => (
                <li key={item.adjustmentId} className="flex items-center gap-3 px-3 py-2">
                  <span className="w-20 text-gray-600">{dayLabel(item.workDate)}</span>
                  <span className={`w-16 font-semibold tabular-nums ${item.minutes > 0 ? 'text-emerald-700' : 'text-red-600'}`}>
                    {item.minutes > 0 ? '+' : ''}{minutesLabel(item.minutes)}
                  </span>
                  <span className="flex-1 min-w-0 truncate text-gray-700" title={item.reason}>{item.reason}</span>
                  <button type="button" onClick={() => onDeleteAdjustment(item)} title="Xóa" aria-label="Xóa lần chỉnh công"
                    className="p-1.5 rounded-md text-gray-400 hover:text-red-600 hover:bg-red-50"><Trash2 className="w-4 h-4" /></button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Modal>
  );
};

/**
 * /admin/timesheets — "Bảng công": every approved shift against the sales shift opened for it. Only the time inside
 * the planned hours counts; ngày công = giờ công ÷ giờ ca. Per staff member: shifts done, ngày công, hours, late /
 * early / absent; per day: in – out, hours, ngày công and adjustments. The pencil sets the hourly wage and adjusts days.
 */
const Timesheets = () => {
  const toast = useToast();
  const confirm = useConfirm();
  const [range, setRange] = useState(monthRange());
  const [sheet, setSheet] = useState(null);
  const [expanded, setExpanded] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [error, setError] = useState('');

  const [version, setVersion] = useState(0);
  const load = () => setVersion((value) => value + 1);

  useEffect(() => {
    let alive = true;
    scheduleAdminApi.timesheet(range)
      .then((loaded) => { if (alive) { setSheet(loaded); setError(''); } })
      .catch((err) => { if (alive) setError(err.message); });
    return () => { alive = false; };
  }, [range, version]);

  const deleteAdjustment = async (item) => {
    const ok = await confirm({
      title: 'Xóa lần chỉnh công?',
      message: `${dayLabel(item.workDate)}: ${item.minutes > 0 ? '+' : ''}${minutesLabel(item.minutes)} · ${item.reason}`,
      confirmText: 'Xóa',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await scheduleAdminApi.deleteAdjustment(item.adjustmentId);
      toast.success('Đã xóa lần chỉnh công');
      load();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const exportExcel = async () => {
    try {
      await scheduleAdminApi.exportTimesheet(range);
    } catch (err) {
      setError(err.message);
    }
  };

  const editing = sheet?.rows.find((row) => row.staffId === editingId);

  return (
    <div className="list-page space-y-5">
      <div>
        <h2 className="text-xl font-bold text-gray-900 inline-flex items-center gap-2"><ClipboardList className="w-5 h-5 text-primary-500" /> Bảng công</h2>
        <p className="text-sm text-gray-500 mt-1">
          Mỗi ca được xếp đối chiếu với giờ mở / chốt ca bán hàng. Đủ ca = 1 công; đi muộn, về sớm bị trừ phần thiếu; ở lại thêm chỉ tính khi bạn cộng công.
          Bấm vào một dòng để xem từng ngày.
        </p>
      </div>
      <div className="bg-white rounded-2xl border border-gray-100 p-4 flex flex-wrap items-center gap-3 text-sm">
        <span className="text-gray-600">Từ</span>
        <input type="date" value={range.from} max={range.to} onChange={(event) => setRange({ ...range, from: event.target.value })} aria-label="Từ ngày" className="px-2 py-2 border border-gray-200 rounded-xl" />
        <span className="text-gray-600">đến</span>
        <input type="date" value={range.to} min={range.from} onChange={(event) => setRange({ ...range, to: event.target.value })} aria-label="Đến ngày" className="px-2 py-2 border border-gray-200 rounded-xl" />
        <button type="button" onClick={() => setRange(todayRange())} className={QUICK_BUTTON}>Hôm nay</button>
        <button type="button" onClick={() => { const monday = mondayOf(); setRange({ from: monday, to: addDays(monday, 6) }); }} className={QUICK_BUTTON}>Tuần này</button>
        <button type="button" onClick={() => setRange(monthRange())} className={QUICK_BUTTON}>Tháng này</button>
        <button type="button" onClick={() => setRange(previousMonthRange())} className={QUICK_BUTTON}>Tháng trước</button>
        <button type="button" onClick={exportExcel} className="ml-auto px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1"><Download className="w-3.5 h-3.5" /> Xuất Excel</button>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      {sheet && (
        <div className="bg-white rounded-2xl border border-gray-100 overflow-x-auto">
          <table className="min-w-[1080px] w-full text-sm">
            <thead className="bg-gray-50 text-gray-600 text-xs whitespace-nowrap">
              <tr>
                <th className="px-3 py-2 text-left">STT</th>
                <th className="px-3 py-2 text-left">Nhân viên</th>
                <th className="px-3 py-2 text-right" title="Số ca đã đi làm / số ca được xếp tính đến hôm nay">Ca đã làm</th>
                <th className="px-3 py-2 text-right" title="Đủ ca = 1 công; thiếu giờ thì tính theo tỉ lệ giờ công ÷ giờ ca">Ngày công</th>
                <th className="px-3 py-2 text-right" title="Giờ tính lương = giờ công trong khung ca + cộng / trừ">Giờ tính lương</th>
                <th className="px-3 py-2 text-right">Đi muộn</th>
                <th className="px-3 py-2 text-right">Về sớm</th>
                <th className="px-3 py-2 text-right">Vắng</th>
                <th className="px-3 py-2 text-right">Lương / giờ</th>
                <th className="px-3 py-2 text-right">Thành tiền</th>
                <th className="px-3 py-2 text-right">Chức năng</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {sheet.rows.map((row, index) => (
                <Fragment key={row.staffId}>
                  <tr className={`cursor-pointer ${expanded === row.staffId ? 'bg-primary-50/40' : 'hover:bg-gray-50'}`}
                    onClick={() => setExpanded(expanded === row.staffId ? null : row.staffId)}>
                    <td className="px-3 py-2 text-gray-500 tabular-nums">{index + 1}</td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <p className="font-semibold">{row.staffName}</p>
                      <p className="text-xs text-gray-400">
                        {row.staffCode}
                        {row.forgotCloseCount > 0 && (
                          <span className="ml-2 inline-flex items-center gap-1 text-orange-700"><AlertTriangle className="w-3 h-3" />{row.forgotCloseCount} lần quên chốt ca</span>
                        )}
                      </p>
                    </td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">
                      <p className="tabular-nums">{row.workedShifts}/{row.dueShifts} ca</p>
                      {row.upcomingShifts > 0 && <p className="text-xs text-gray-400">+{row.upcomingShifts} ca sắp tới</p>}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold tabular-nums">{units(row.workUnits)}</td>
                    <td className="px-3 py-2 text-right">
                      <p className="font-semibold tabular-nums">{minutesLabel(row.payableMinutes)}</p>
                      <p className="text-xs text-gray-400 whitespace-nowrap">
                        xếp {minutesLabel(row.plannedToDateMinutes)}
                        {row.adjustmentMinutes ? <span className="text-violet-600"> · chỉnh {row.adjustmentMinutes > 0 ? '+' : ''}{minutesLabel(row.adjustmentMinutes)}</span> : ''}
                      </p>
                    </td>
                    <td className="px-3 py-2 text-right text-xs whitespace-nowrap">
                      {row.lateCount ? <><p className="text-amber-700 font-semibold">{row.lateCount} lần</p><p className="text-gray-400">{duration(row.lateMinutes)}</p></> : <span className="text-gray-300">—</span>}
                    </td>
                    <td className="px-3 py-2 text-right text-xs whitespace-nowrap">
                      {row.earlyCount ? <><p className="text-amber-700 font-semibold">{row.earlyCount} lần</p><p className="text-gray-400">{duration(row.earlyMinutes)}</p></> : <span className="text-gray-300">—</span>}
                    </td>
                    <td className={`px-3 py-2 text-right tabular-nums ${row.absentCount ? 'text-red-600 font-semibold' : 'text-gray-300'}`}>
                      {row.absentCount ? `${row.absentCount} ca` : '—'}
                    </td>
                    <td className="px-3 py-2 text-right">
                      {row.hourlyWage == null
                        ? <button type="button" onClick={(event) => { event.stopPropagation(); setEditingId(row.staffId); }}
                          className="text-xs text-amber-700 underline underline-offset-2 whitespace-nowrap">Chưa đặt · Đặt lương</button>
                        : formatCurrency(row.hourlyWage)}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold">{formatCurrency(row.pay)}</td>
                    <td className="px-3 py-2" onClick={(event) => event.stopPropagation()}>
                      <RowActions onDetail={() => setExpanded(expanded === row.staffId ? null : row.staffId)}
                        onEdit={() => setEditingId(row.staffId)} label={row.staffName} />
                    </td>
                  </tr>
                  {expanded === row.staffId && (
                    <tr className="bg-gray-50/60">
                      <td colSpan={11} className="px-3 py-3">
                        <Detail row={row} onDeleteAdjustment={deleteAdjustment} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
              {sheet.rows.length === 0 && <tr><td colSpan={11} className="px-3 py-6 text-center text-gray-400">Không có ca nào trong khoảng này.</td></tr>}
            </tbody>
            {sheet.rows.length > 0 && (
              <tfoot className="bg-gray-50 font-semibold">
                <tr>
                  <td className="px-3 py-2" colSpan={3}>Tổng</td>
                  <td className="px-3 py-2 text-right tabular-nums">{units(sheet.workUnits)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{minutesLabel(sheet.payableMinutes)}</td>
                  <td colSpan={4} />
                  <td className="px-3 py-2 text-right">{formatCurrency(sheet.totalPay)}</td>
                  <td />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      )}
      {editing && (
        <EditStaffModal key={editing.staffId} row={editing} onClose={() => setEditingId(null)} onChanged={load} onDeleteAdjustment={deleteAdjustment} />
      )}
    </div>
  );
};

export default Timesheets;
