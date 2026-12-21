import { Fragment, useEffect, useState } from 'react';
import { ClipboardList, Download } from 'lucide-react';
import { Link } from 'react-router-dom';
import { scheduleAdminApi } from '../../services/storeApi';
import useToast from '../../hooks/useToast';
import RowActions from '../../components/shared/RowActions';
import { formatCurrency } from '../../utils/formatCurrency';
import { formatDateTime } from '../../utils/formatDate';
import { addDays, dayLabel, hhmm, isoDate, minutesLabel, mondayOf } from '../../utils/week';

const STATE_STYLE = {
  ok: 'text-emerald-700',
  working: 'text-sky-700',
  upcoming: 'text-gray-400',
  late: 'text-amber-700',
  early: 'text-amber-700',
  late_early: 'text-amber-700',
  absent: 'text-red-600 font-semibold',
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

/**
 * /admin/timesheets — "Bảng công": every approved shift against the sales shift opened for it. Only the time inside
 * the planned hours counts (arriving late loses the late part, staying longer is not paid unless the admin adds it
 * with a reason). Totals, hourly pay and an Excel export.
 */
const Timesheets = () => {
  const toast = useToast();
  const [range, setRange] = useState(monthRange());
  const [sheet, setSheet] = useState(null);
  const [expanded, setExpanded] = useState(null);
  const [adjusting, setAdjusting] = useState(null); // { staffId, staffName }
  const [form, setForm] = useState({ workDate: isoDate(new Date()), minutes: '', reason: '' });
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

  const adjust = async () => {
    try {
      await scheduleAdminApi.adjust({ staffId: adjusting.staffId, workDate: form.workDate, minutes: Number(form.minutes), reason: form.reason.trim() });
      toast.success('Đã chỉnh công');
      setAdjusting(null);
      setForm({ workDate: isoDate(new Date()), minutes: '', reason: '' });
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const exportExcel = async () => {
    try {
      await scheduleAdminApi.exportTimesheet(range);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="list-page space-y-5">
      <div>
        <h2 className="text-xl font-bold text-gray-900 inline-flex items-center gap-2"><ClipboardList className="w-5 h-5 text-primary-500" /> Bảng công</h2>
        <p className="text-sm text-gray-500 mt-1">Giờ công = phần giờ mở ca bán hàng nằm trong khung ca được xếp. Ở lại thêm không tính, trừ khi bạn cộng công có ghi lý do.</p>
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
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 text-gray-600 text-xs">
              <tr>
                <th className="px-3 py-2 text-left">STT</th>
                <th className="px-3 py-2 text-left">Nhân viên</th>
                <th className="px-3 py-2 text-right">Giờ theo lịch</th>
                <th className="px-3 py-2 text-right">Giờ làm</th>
                <th className="px-3 py-2 text-right" title="Phút admin cộng (+) hoặc trừ (−) có lý do, xem chi tiết khi bấm vào dòng">Cộng / trừ</th>
                <th className="px-3 py-2 text-right">Giờ tính lương</th>
                <th className="px-3 py-2 text-center" title="Số ca đi muộn, về sớm và vắng mặt trong khoảng đã chọn">Muộn · sớm · vắng</th>
                <th className="px-3 py-2 text-right">Lương / giờ</th>
                <th className="px-3 py-2 text-right">Thành tiền</th>
                <th className="px-3 py-2 text-right">Chức năng</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {sheet.rows.map((row, index) => (
                <Fragment key={row.staffId}>
                  <tr className="hover:bg-gray-50 cursor-pointer" onClick={() => setExpanded(expanded === row.staffId ? null : row.staffId)}>
                    <td className="px-3 py-2 text-gray-500 tabular-nums">{index + 1}</td>
                    <td className="px-3 py-2"><p className="font-semibold">{row.staffName}</p><p className="text-xs text-gray-400">{row.staffCode}</p></td>
                    <td className="px-3 py-2 text-right">{minutesLabel(row.plannedMinutes)}</td>
                    <td className="px-3 py-2 text-right">{minutesLabel(row.workedMinutes)}</td>
                    <td className="px-3 py-2 text-right">{row.adjustmentMinutes ? `${row.adjustmentMinutes > 0 ? '+' : ''}${minutesLabel(row.adjustmentMinutes)}` : '—'}</td>
                    <td className="px-3 py-2 text-right font-semibold">{minutesLabel(row.payableMinutes)}</td>
                    <td className="px-3 py-2 text-center text-xs whitespace-nowrap">
                      <span title="Đi muộn">{row.lateCount} muộn</span> · <span title="Về sớm">{row.earlyCount} sớm</span> · <span title="Vắng mặt" className={row.absentCount ? 'text-red-600 font-semibold' : ''}>{row.absentCount} vắng</span>
                    </td>
                    <td className="px-3 py-2 text-right">
                      {row.hourlyWage == null
                        ? <Link to="/admin/staff" onClick={(event) => event.stopPropagation()} className="text-xs text-amber-700 underline underline-offset-2 whitespace-nowrap">Chưa đặt · Đặt lương</Link>
                        : formatCurrency(row.hourlyWage)}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold">{formatCurrency(row.pay)}</td>
                    <td className="px-3 py-2">
                      <RowActions onDetail={() => setExpanded(expanded === row.staffId ? null : row.staffId)}
                        onEdit={() => setAdjusting({ staffId: row.staffId, staffName: row.staffName })} label={row.staffName} />
                    </td>
                  </tr>
                  {expanded === row.staffId && (
                    <tr className="bg-gray-50/60">
                      <td colSpan={10} className="px-3 py-3">
                        <table className="w-full text-xs">
                          <thead className="text-gray-500">
                            <tr><th className="text-left py-1">Ngày</th><th className="text-left">Ca</th><th className="text-left">Mở ca</th><th className="text-left">Đóng ca</th>
                              <th className="text-right">Phút làm</th><th className="text-right">Muộn</th><th className="text-right">Sớm</th><th className="text-left pl-3">Tình trạng</th></tr>
                          </thead>
                          <tbody>
                            {row.days.map((day) => (
                              <tr key={day.scheduleId} className="border-t border-gray-100">
                                <td className="py-1">{dayLabel(day.workDate)}</td>
                                <td>{day.shiftName} {hhmm(day.startTime)}–{hhmm(day.endTime)}</td>
                                <td>{day.openedAt ? formatDateTime(day.openedAt, { seconds: false }) : '—'}</td>
                                <td>{day.closedAt ? formatDateTime(day.closedAt, { seconds: false }) : '—'}</td>
                                <td className="text-right">{minutesLabel(day.workedMinutes)}</td>
                                <td className="text-right">{day.lateMinutes || ''}</td>
                                <td className="text-right">{day.earlyMinutes || ''}</td>
                                <td className={`pl-3 ${STATE_STYLE[day.state] || ''}`}>{day.stateLabel}</td>
                              </tr>
                            ))}
                            {row.adjustments.map((item) => (
                              <tr key={`a${item.adjustmentId}`} className="border-t border-gray-100 text-violet-700">
                                <td className="py-1">{dayLabel(item.workDate)}</td>
                                <td colSpan={3}>Chỉnh công: {item.reason}{item.createdBy ? ` (${item.createdBy})` : ''}</td>
                                <td className="text-right">{item.minutes > 0 ? '+' : ''}{item.minutes}</td>
                                <td colSpan={3} />
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
              {sheet.rows.length === 0 && <tr><td colSpan={10} className="px-3 py-6 text-center text-gray-400">Không có ca nào trong khoảng này.</td></tr>}
            </tbody>
            {sheet.rows.length > 0 && (
              <tfoot className="bg-gray-50 font-semibold">
                <tr>
                  <td className="px-3 py-2" colSpan={2}>Tổng</td>
                  <td colSpan={3} />
                  <td className="px-3 py-2 text-right">{minutesLabel(sheet.payableMinutes)}</td>
                  <td colSpan={2} />
                  <td className="px-3 py-2 text-right">{formatCurrency(sheet.totalPay)}</td>
                  <td />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      )}
      {adjusting && (
        <div className="bg-white rounded-2xl border border-primary-100 p-4 space-y-3 text-sm max-w-lg">
          <p className="font-semibold">Chỉnh công: {adjusting.staffName}</p>
          <div className="flex flex-wrap gap-2">
            <input type="date" value={form.workDate} max={isoDate(new Date())} onChange={(event) => setForm({ ...form, workDate: event.target.value })} aria-label="Ngày" className="input-field" />
            <input type="number" value={form.minutes} onChange={(event) => setForm({ ...form, minutes: event.target.value })} aria-label="Số phút"
              placeholder="Số phút (+ cộng, − trừ)" className="input-field w-48" />
          </div>
          <input value={form.reason} onChange={(event) => setForm({ ...form, reason: event.target.value })} maxLength={255} aria-label="Lý do"
            placeholder="Lý do (bắt buộc), VD: ở lại kiểm kho 60 phút" className="w-full input-field" />
          <div className="flex gap-2 justify-end">
            <button type="button" onClick={() => setAdjusting(null)} className="px-3 py-2 rounded-xl border border-gray-200">Đóng</button>
            <button type="button" onClick={adjust} disabled={!form.minutes || Number(form.minutes) === 0 || !form.reason.trim()}
              className="px-3 py-2 rounded-xl bg-primary-600 text-white font-semibold disabled:opacity-50">Lưu</button>
          </div>
        </div>
      )}
    </div>
  );
};

export default Timesheets;
