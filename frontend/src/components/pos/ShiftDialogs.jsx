import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CalendarClock, LockKeyhole, Printer, Wallet } from 'lucide-react';
import Modal from '../ui/Modal';
import { MoneyInput, QuantityInput } from '../ui/NumberInput';
import { myScheduleApi, posApi } from '../../services/storeApi';
import { formatCurrency } from '../../utils/formatCurrency';
import { formatDateTime } from '../../utils/formatDate';
import { PAYMENT_METHOD_LABELS } from '../invoices/invoiceLabels';

/** Bank notes counted in the drawer (VND), biggest first. */
const NOTES = [500_000, 200_000, 100_000, 50_000, 20_000, 10_000, 5_000, 2_000, 1_000];
const QUICK_FLOATS = [0, 500_000, 1_000_000, 2_000_000];

const hhmm = (time) => String(time || '').slice(0, 5);

/**
 * Opening a shift: the seller counts the cash already in the drawer (tiền đầu ca). Selling needs an open shift: every
 * counter invoice belongs to the shift of its seller, and the cash expected at the end starts from this amount. A
 * seller opens only within an approved shift of their schedule (from 15 minutes before it starts); the admin any time.
 */
export const OpenShiftForm = ({ onOpened, isAdmin = false, pendingTabs = 0 }) => {
  const [initialCash, setInitialCash] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [openable, setOpenable] = useState(null);

  useEffect(() => {
    let alive = true;
    myScheduleApi.openable().then((value) => { if (alive) setOpenable(value); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  const blocked = !isAdmin && openable && !openable.canOpen;

  const open = async (event) => {
    event.preventDefault();
    if (initialCash == null) {
      setError('Nhập số tiền mặt đang có trong két (không có thì nhập 0).');
      return;
    }
    setBusy(true);
    setError('');
    try {
      onOpened(await posApi.openShift(initialCash));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-md mx-auto mt-10 bg-white rounded-2xl border border-gray-100 p-6 space-y-4">
      <div className="flex items-center gap-3">
        <span className="w-11 h-11 rounded-xl bg-primary-50 text-primary-600 flex items-center justify-center"><Wallet className="w-5 h-5" /></span>
        <div>
          <h2 className="text-lg font-bold text-gray-900">Mở ca bán hàng</h2>
          <p className="text-sm text-gray-500">Đếm tiền mặt đang có trong két trước khi bán.</p>
        </div>
      </div>
      {openable?.schedule && (
        <p className="rounded-xl bg-emerald-50 text-emerald-800 px-3 py-2 text-sm inline-flex items-center gap-2 w-full">
          <CalendarClock className="w-4 h-4 shrink-0" />
          Ca được xếp: <strong>{openable.schedule.shiftName}</strong> {hhmm(openable.schedule.startTime)}–{hhmm(openable.schedule.endTime)}
        </p>
      )}
      {blocked && (
        <div className="rounded-xl bg-amber-50 text-amber-800 px-3 py-2 text-sm space-y-1">
          <p className="font-semibold inline-flex items-center gap-2"><CalendarClock className="w-4 h-4" /> Chưa mở ca được</p>
          <p>{openable.reason}</p>
          {openable.today?.length > 0 && (
            <p className="text-xs">Hôm nay: {openable.today.map((item) => `${item.shiftName} ${hhmm(item.startTime)}–${hhmm(item.endTime)}`).join(', ')}</p>
          )}
          <a href="/staff/schedule" className="text-xs font-semibold underline">Xem / đăng ký lịch làm</a>
        </div>
      )}
      {pendingTabs > 0 && (
        <p className="rounded-xl bg-amber-50 text-amber-800 px-3 py-2 text-sm inline-flex items-start gap-2 w-full">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>Còn <strong>{pendingTabs} đơn chưa thanh toán</strong> từ ca trước. Mở ca để thanh toán tiếp hoặc huỷ các đơn đó.</span>
        </p>
      )}
      {isAdmin && openable && !openable.canOpen && (
        <p className="text-xs text-gray-500">Quản trị viên mở ca được ngoài lịch làm.</p>
      )}
      <form onSubmit={open} className="space-y-3">
        <label className="block text-sm">
          <span className="font-medium text-gray-700">Tiền mặt đầu ca</span>
          <MoneyInput value={initialCash} onValueChange={setInitialCash} min={0} label="Tiền mặt đầu ca" autoFocus
            className="mt-1 w-full input-field text-lg" placeholder="0" />
        </label>
        <div className="flex flex-wrap gap-2">
          {QUICK_FLOATS.map((amount) => (
            <button key={amount} type="button" onClick={() => setInitialCash(amount)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${initialCash === amount ? 'border-primary-600 bg-primary-50 text-primary-700' : 'border-gray-200 text-gray-600 hover:bg-gray-50'}`}>
              {formatCurrency(amount)}
            </button>
          ))}
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button type="submit" disabled={busy || blocked} className="btn-primary w-full py-3 disabled:opacity-50">Mở ca</button>
      </form>
    </div>
  );
};

/**
 * "Kiểm đếm két": the seller counts the drawer note by note (or types the total), sees at once the cash the system
 * expects and the difference; a difference must be explained. Sale tabs not paid yet (unpaidTabs: [{ id, no, units,
 * customerName }]) do not block it: the seller confirms they move to the next shift (they stay saved on this device and
 * come back when the seller opens a shift again). Their money is not in the drawer. Used by the "Chốt ca" page and by
 * the admin closing a forgotten shift (CloseShiftModal).
 */
export const CashCountForm = ({ shift, unpaidTabs = [], onClosed, noteColumns = 3 }) => {
  const [keepUnpaid, setKeepUnpaid] = useState(false);
  const [counts, setCounts] = useState({});
  const [typed, setTyped] = useState(null); // total typed directly instead of counting notes
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const counted = useMemo(() => NOTES.reduce((sum, value) => sum + value * (counts[value] || 0), 0), [counts]);
  const actual = typed ?? (Object.values(counts).some(Boolean) ? counted : null);
  const expected = Number(shift.expectedCash) || 0;
  const difference = actual == null ? null : actual - expected;

  const submit = async () => {
    if (actual == null) {
      setError('Đếm tiền trong két hoặc nhập tổng số tiền đếm được.');
      return;
    }
    if (unpaidTabs.length > 0 && !keepUnpaid) {
      setError('Xác nhận chuyển các đơn chưa thanh toán sang ca sau trước khi chốt ca.');
      return;
    }
    if (difference !== 0 && !note.trim()) {
      setError(`Tiền ${difference > 0 ? 'dư' : 'thiếu'} ${formatCurrency(Math.abs(difference))}: ghi lý do trước khi chốt ca.`);
      return;
    }
    setBusy(true);
    setError('');
    try {
      onClosed(await posApi.closeShift(shift.shiftId, actual, note.trim() || null));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4 text-sm">
      {unpaidTabs.length > 0 && (
        <div className="rounded-xl bg-amber-50 text-amber-900 px-3 py-2.5 space-y-2">
          <p className="font-semibold inline-flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            Còn {unpaidTabs.length} đơn chưa thanh toán
          </p>
          <ul className="text-xs space-y-0.5 pl-6 list-disc">
            {unpaidTabs.map((tab) => (
              <li key={tab.id}>Đơn {tab.no}: {tab.units} sản phẩm · {tab.customerName || 'chưa chọn khách'}</li>
            ))}
          </ul>
          <p className="text-xs">
            Kiểm tra kỹ: tiền của các đơn này chưa vào két và không tính vào ca này. Nếu vẫn chốt ca, các đơn được giữ lại
            trên máy này và hiện lại khi bạn mở ca sau.
          </p>
          <label className="flex items-center gap-2 text-sm font-medium">
            <input type="checkbox" checked={keepUnpaid} onChange={(event) => { setKeepUnpaid(event.target.checked); setError(''); }}
              className="w-4 h-4 accent-primary-600" />
            Tôi đã kiểm tra, chuyển {unpaidTabs.length} đơn sang ca sau
          </label>
        </div>
      )}
      <div className="rounded-xl border border-primary-200 bg-primary-50/60 px-4 py-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-primary-700">Tiền mặt phải có trong két</p>
        <p className="text-2xl font-bold text-primary-700 tabular-nums">{formatCurrency(expected)}</p>
        <p className="text-xs text-gray-500 mt-0.5">
          Đầu ca {formatCurrency(shift.initialCash)} + bán {formatCurrency(shift.cashSales)}
          {Number(shift.cashRefunds) > 0 && ` − hoàn ${formatCurrency(shift.cashRefunds)}`}
          {Number(shift.cashIn) > 0 && ` + thu ${formatCurrency(shift.cashIn)}`}
          {Number(shift.cashOut) > 0 && ` − chi ${formatCurrency(shift.cashOut)}`}
        </p>
      </div>
      <div>
        <p className="font-medium text-gray-700 mb-2">Đếm tiền trong két</p>
        <div className={`grid gap-2 ${noteColumns === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>
          {NOTES.map((value) => (
            <label key={value} className="flex items-center gap-2 rounded-lg border border-gray-100 px-2 py-1.5">
              <span className="w-16 text-xs text-gray-600">{formatCurrency(value)}</span>
              <QuantityInput value={counts[value] ?? null} min={0} allowEmpty label={`Số tờ ${value}`}
                onValueChange={(count) => { setTyped(null); setCounts((current) => ({ ...current, [value]: count })); }}
                className="w-full px-2 py-1 border border-gray-200 rounded-md text-right" placeholder="0" />
            </label>
          ))}
        </div>
        <label className="block mt-3">
          <span className="text-gray-600">Hoặc nhập tổng tiền đếm được</span>
          <MoneyInput value={typed ?? (actual ?? null)} onValueChange={(value) => setTyped(value)} min={0} label="Tiền đếm được"
            className="mt-1 w-full input-field" placeholder="0" />
        </label>
      </div>
      {difference != null && (
        <p className={`rounded-xl px-3 py-2 font-semibold ${difference === 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>
          {difference === 0 ? 'Khớp với hệ thống' : `${difference > 0 ? 'Dư' : 'Thiếu'} ${formatCurrency(Math.abs(difference))} so với hệ thống`}
        </p>
      )}
      <label className="block">
        <span className="text-gray-600">Ghi chú {difference ? <span className="text-red-600">(bắt buộc khi lệch tiền)</span> : '(không bắt buộc)'}</span>
        <textarea value={note} onChange={(event) => setNote(event.target.value)} rows={2} maxLength={1000}
          className="mt-1 w-full input-field" placeholder="VD: thối nhầm tiền cho khách, đã báo quản lý" />
      </label>
      {error && <p className="text-red-600">{error}</p>}
      <button type="button" onClick={submit} disabled={busy || (unpaidTabs.length > 0 && !keepUnpaid)}
        className="w-full py-3 rounded-xl bg-primary-600 text-white font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50">
        <LockKeyhole className="w-4 h-4" /> Chốt ca
      </button>
    </div>
  );
};

/** The admin closes a shift a seller forgot, counting the drawer for them (from "Lịch sử ca"). */
export const CloseShiftModal = ({ shift, unpaidTabs = [], onClose, onClosed }) => (
  <Modal open size="lg" title={`Chốt ca #${shift.shiftId}`} onClose={onClose}
    footer={<button type="button" onClick={onClose} className="px-4 py-2 rounded-xl border border-gray-200 text-sm">Huỷ</button>}>
    <CashCountForm shift={shift} unpaidTabs={unpaidTabs} onClosed={onClosed} />
  </Modal>
);

const QUICK_REASONS = {
  out: ['Trả phí ship', 'Mua túi, bao bì', 'Đồ dùng cửa hàng', 'Nộp tiền cho quản lý'],
  in: ['Thêm tiền lẻ', 'Quản lý đưa thêm', 'Thu khác'],
};

/**
 * "Thu / chi trong ca": cash put into or taken out of the drawer without an invoice (delivery fee, bags, change
 * brought in), each with its reason. The drawer the system expects is updated at once, so closing still matches.
 */
export const CashMovementModal = ({ shift, onClose, onRecorded }) => {
  const [type, setType] = useState('out');
  const [amount, setAmount] = useState(null);
  const [reason, setReason] = useState('');
  const [rows, setRows] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    posApi.getCashMovements(shift.shiftId)
      .then((list) => { if (alive) setRows(list || []); })
      .catch(() => { if (alive) setRows([]); });
    return () => { alive = false; };
  }, [shift.shiftId]);

  const submit = async (event) => {
    event.preventDefault();
    if (!amount) {
      setError('Nhập số tiền.');
      return;
    }
    if (!reason.trim()) {
      setError('Ghi lý do để quản lý đối soát.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const updated = await posApi.recordCashMovement(type, amount, reason.trim());
      setRows(await posApi.getCashMovements(shift.shiftId));
      setAmount(null);
      setReason('');
      onRecorded(updated, type, amount);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const typeButton = (value, label) => (
    <button type="button" onClick={() => { setType(value); setError(''); }} aria-pressed={type === value}
      className={`flex-1 py-2 rounded-lg text-sm font-semibold ${type === value
        ? (value === 'out' ? 'bg-red-600 text-white' : 'bg-emerald-600 text-white')
        : 'text-gray-600 hover:bg-gray-100'}`}>
      {label}
    </button>
  );

  return (
    <Modal open size="md" title="Thu / chi trong ca" onClose={onClose}
      footer={<button type="button" onClick={onClose} className="px-4 py-2 rounded-xl border border-gray-200 text-sm">Đóng</button>}>
      <div className="space-y-4 text-sm">
        <p className="rounded-xl bg-gray-50 px-3 py-2 flex justify-between">
          <span className="text-gray-500">Tiền mặt trong két (dự kiến)</span>
          <span className="font-bold text-gray-900">{formatCurrency(shift.expectedCash)}</span>
        </p>
        <form onSubmit={submit} className="space-y-3">
          <div className="flex gap-1 rounded-xl bg-gray-50 p-1">
            {typeButton('out', 'Chi (lấy tiền ra)')}
            {typeButton('in', 'Thu (bỏ tiền vào)')}
          </div>
          <label className="block">
            <span className="font-medium text-gray-700">Số tiền</span>
            <MoneyInput value={amount} onValueChange={setAmount} min={0} label="Số tiền thu chi" autoFocus
              className="mt-1 w-full input-field text-lg" placeholder="0" />
          </label>
          <label className="block">
            <span className="font-medium text-gray-700">Lý do</span>
            <input value={reason} onChange={(event) => setReason(event.target.value)} maxLength={200}
              className="mt-1 w-full input-field" placeholder={type === 'out' ? 'VD: trả phí ship đơn cho khách' : 'VD: quản lý đưa thêm tiền lẻ'} />
          </label>
          <div className="flex flex-wrap gap-2">
            {QUICK_REASONS[type].map((text) => (
              <button key={text} type="button" onClick={() => setReason(text)}
                className={`px-3 py-1 rounded-full text-xs border ${reason === text ? 'border-primary-600 bg-primary-50 text-primary-700' : 'border-gray-200 text-gray-600 hover:bg-gray-50'}`}>
                {text}
              </button>
            ))}
          </div>
          {error && <p className="text-red-600">{error}</p>}
          <button type="submit" disabled={busy} className="btn-primary w-full py-2.5 disabled:opacity-50">
            {type === 'out' ? 'Ghi khoản chi' : 'Ghi khoản thu'}
          </button>
        </form>
        <div>
          <p className="font-medium text-gray-700 mb-2">Đã ghi trong ca</p>
          {rows == null ? <p className="text-gray-400">Đang tải...</p> : rows.length === 0 ? (
            <p className="text-gray-400">Chưa có khoản thu / chi nào.</p>
          ) : (
            <ul className="divide-y divide-gray-100 rounded-xl border border-gray-100">
              {rows.map((row) => (
                <li key={row.movementId} className="flex items-center justify-between gap-3 px-3 py-2">
                  <span className="min-w-0">
                    <span className="block truncate text-gray-900">{row.reason}</span>
                    <span className="block text-xs text-gray-400">{formatDateTime(row.createdAt, { seconds: false })} · {row.createdByName}</span>
                  </span>
                  <span className={`font-semibold tabular-nums whitespace-nowrap ${row.type === 'out' ? 'text-red-600' : 'text-emerald-700'}`}>
                    {row.type === 'out' ? '−' : '+'}{formatCurrency(row.amount)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Modal>
  );
};

const money = (value) => formatCurrency(value ?? 0);
const signed = (value) => (value == null ? '—' : `${Number(value) > 0 ? '+' : ''}${formatCurrency(value)}`);

/**
 * Sections of the shift report ("Báo cáo chốt ca"), shared by the screen and the printout. report: the full report from
 * the server (null while loading: only what the shift itself carries is shown). Empty tables are left out.
 */
const reportSections = (shift, report) => {
  const sections = [{
    title: 'Tổng hợp',
    rows: [
      ['Thu ngân', shift.staffName],
      ['Mở ca', formatDateTime(shift.openedAt, { seconds: false })],
      ['Chốt ca', shift.closedAt ? formatDateTime(shift.closedAt, { seconds: false }) : 'Đang mở'],
      ['Số hoá đơn', String(shift.invoiceCount)],
      ...(report && Number(report.grossSales) !== Number(shift.totalSales) ? [
        ['Tiền hàng bán', money(report.grossSales)],
        ['Hàng khách trả', `−${money(Number(report.grossSales) - Number(shift.totalSales))}`],
      ] : []),
      ['Doanh thu ca', money(shift.totalSales)],
      ...(report ? [
        ['Trung bình hoá đơn', money(report.averageInvoice)],
        ['Giảm theo chương trình', money(report.saleDiscount)],
        ['Giảm bằng voucher', money(report.voucherDiscount)],
      ] : []),
    ],
  }];
  sections.push(report ? {
    title: 'Thanh toán',
    head: ['Phương thức', 'Số HĐ', 'Số tiền'],
    lines: report.payments.map((line) => [PAYMENT_METHOD_LABELS[line.name] || line.name, String(line.quantity), money(line.amount)]),
  } : {
    title: 'Thanh toán',
    rows: Object.entries(shift.payments || {}).map(([method, amount]) => [PAYMENT_METHOD_LABELS[method] || method, money(amount)]),
  });
  sections.push({
    title: 'Tiền mặt trong két',
    rows: [
      ['Tiền đầu ca', money(shift.initialCash)],
      ['Tiền mặt bán hàng', money(shift.cashSales)],
      ['Tiền mặt hoàn khách', Number(shift.cashRefunds) > 0 ? `−${money(shift.cashRefunds)}` : money(0)],
      ['Thu trong ca', Number(shift.cashIn) > 0 ? `+${money(shift.cashIn)}` : money(0)],
      ['Chi trong ca', Number(shift.cashOut) > 0 ? `−${money(shift.cashOut)}` : money(0)],
      ['Tiền mặt phải có', money(shift.expectedCash)],
      ['Tiền mặt đếm được', shift.actualCash == null ? '—' : money(shift.actualCash)],
      ['Chênh lệch', signed(shift.difference)],
    ],
  });
  if (report) {
    sections.push(
      { title: 'Thu / chi trong ca', head: ['Lý do', 'Người ghi', 'Số tiền'],
        lines: report.cashMovements.map((row) => [row.reason, row.createdByName, `${row.type === 'out' ? '−' : '+'}${money(row.amount)}`]) },
      { title: 'Doanh thu theo danh mục (hàng bán, trước voucher)', head: ['Danh mục', 'SL', 'Doanh thu'],
        lines: report.categories.map((line) => [line.name, String(line.quantity), money(line.amount)]) },
      { title: 'Sản phẩm bán ra', head: ['Sản phẩm', 'SL', 'Doanh thu'],
        lines: report.products.map((line) => [line.name, String(line.quantity), money(line.amount)]) },
      { title: 'Voucher đã dùng', head: ['Mã', 'Số HĐ', 'Đã giảm'],
        lines: report.vouchers.map((line) => [line.name, String(line.quantity), money(line.amount)]) },
    );
  }
  return sections.filter((section) => (section.rows ?? section.lines).length > 0);
};

/** Prints the shift report at receipt width (72 mm), from a new window. */
export const printShiftReport = (shift, report = null) => {
  const escape = (text) => String(text ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const body = reportSections(shift, report).map((section) => {
    const table = section.rows
      ? section.rows.map(([label, value]) => `<tr><td>${escape(label)}</td><td class="r">${escape(value)}</td></tr>`).join('')
      : `<tr>${section.head.map((cell, index) => `<th class="${index ? 'r' : ''}">${escape(cell)}</th>`).join('')}</tr>`
        + section.lines.map((cells) => `<tr>${cells.map((cell, index) => `<td class="${index ? 'r' : ''}">${escape(cell)}</td>`).join('')}</tr>`).join('');
    return `<h2>${escape(section.title)}</h2><table>${table}</table>`;
  }).join('');
  const win = window.open('', '_blank', 'width=420,height=720');
  if (!win) return;
  win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Báo cáo chốt ca #${shift.shiftId}</title>
    <style>body{font-family:Arial,sans-serif;width:72mm;margin:0 auto;font-size:11px}h1{font-size:15px;text-align:center;margin:8px 0 2px}
    .sub{text-align:center;margin:0 0 6px}h2{font-size:12px;margin:10px 0 3px;text-transform:uppercase}
    table{width:100%;border-collapse:collapse}td,th{padding:2px 0;border-bottom:1px dashed #ccc;text-align:left;vertical-align:top}
    th{font-weight:bold}.r{text-align:right;white-space:nowrap;padding-left:6px}p{margin:6px 0}
    .sign{display:flex;justify-content:space-between;margin-top:24px;text-align:center}</style></head><body>
    <h1>BÁO CÁO CHỐT CA</h1><p class="sub">Ca #${shift.shiftId} · In lúc ${escape(formatDateTime(new Date(), { seconds: false }))}</p>
    ${body}
    ${shift.note ? `<p><b>Ghi chú:</b> ${escape(shift.note)}</p>` : ''}
    <div class="sign"><div>Thu ngân<br><br><br>${escape(shift.staffName)}</div><div>Quản lý<br><br><br>&nbsp;</div></div>
    </body></html>`);
  win.document.close();
  win.focus();
  win.print();
};

/** Loads the full report of a shift; reload whenever version changes. */
export const useShiftReport = (shiftId, version = 0) => {
  const [loaded, setLoaded] = useState(null); // { key, report }
  const [failed, setFailed] = useState(null); // key whose report could not be loaded
  const key = `${shiftId}:${version}`;

  useEffect(() => {
    if (!shiftId) return undefined;
    let alive = true;
    posApi.getShiftReport(shiftId)
      .then((value) => { if (alive) setLoaded({ key, report: value }); })
      .catch(() => { if (alive) setFailed(key); });
    return () => { alive = false; };
  }, [shiftId, key]);

  // keeps showing the previous report while a newer version loads
  const report = loaded && loaded.key.startsWith(`${shiftId}:`) ? loaded.report : null;
  return { report, failed: failed === key, loading: Boolean(shiftId) && loaded?.key !== key && failed !== key };
};

/** The sections of the report (tables and rows), on screen. */
export const ShiftReportBody = ({ shift, report, failed = false, loading = false }) => (
  <div className="space-y-5 text-sm">
    {failed && <p className="rounded-xl bg-amber-50 text-amber-800 px-3 py-2">Không tải được báo cáo chi tiết, chỉ hiện số liệu chính của ca.</p>}
    {reportSections(shift, report).map((section) => (
      <section key={section.title}>
        <h3 className="text-xs font-bold uppercase tracking-wide text-gray-500 mb-1.5">{section.title}</h3>
        {section.rows ? (
          <dl className="divide-y divide-gray-100 rounded-xl border border-gray-100 bg-white px-3">
            {section.rows.map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4 py-1.5">
                <dt className="text-gray-500">{label}</dt>
                <dd className={`font-medium tabular-nums ${label === 'Chênh lệch' && shift.difference != null && Number(shift.difference) !== 0 ? 'text-red-600' : 'text-gray-900'}`}>{value}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <table className="w-full rounded-xl border border-gray-100 bg-white">
            <thead className="bg-gray-50 text-xs text-gray-500">
              <tr>{section.head.map((cell, index) => <th key={cell} className={`px-3 py-1.5 font-semibold ${index ? 'text-right' : 'text-left'}`}>{cell}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {section.lines.map((cells, row) => (
                <tr key={row}>{cells.map((cell, index) => <td key={index} className={`px-3 py-1.5 ${index ? 'text-right tabular-nums whitespace-nowrap' : 'text-gray-900'}`}>{cell}</td>)}</tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    ))}
    {loading && !report && <p className="text-gray-400">Đang tải báo cáo chi tiết...</p>}
    {shift.note && <p className="text-gray-700"><span className="text-gray-500">Ghi chú:</span> {shift.note}</p>}
  </div>
);

/** "Báo cáo chốt ca" in a window: right after closing and from "Lịch sử ca"; prints at receipt width. */
export const ShiftReportModal = ({ shift, onClose }) => {
  const { report, failed, loading } = useShiftReport(shift.shiftId);
  const current = report?.shift ?? shift;
  return (
    <Modal open size="lg" title={`Báo cáo chốt ca #${shift.shiftId}`} onClose={onClose}
      footer={(
        <>
          <button type="button" onClick={() => printShiftReport(current, report)} disabled={loading}
            className="px-4 py-2 rounded-xl border border-gray-200 text-sm inline-flex items-center gap-2 disabled:opacity-50">
            <Printer className="w-4 h-4" /> In báo cáo
          </button>
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl bg-primary-600 text-white text-sm font-semibold">Xong</button>
        </>
      )}>
      <ShiftReportBody shift={current} report={report} failed={failed} loading={loading} />
    </Modal>
  );
};
