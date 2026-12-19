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
export const OpenShiftForm = ({ onOpened, isAdmin = false }) => {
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
 * Closing the shift: the seller counts the drawer note by note (or types the total), sees at once the cash the
 * system expects (đầu ca + tiền mặt thu) and the difference; a difference must be explained. Refused while some
 * sale tabs are not paid (unpaidTabs).
 */
export const CloseShiftModal = ({ shift, unpaidTabs, onClose, onClosed }) => {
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
    <Modal open size="lg" title="Chốt ca" onClose={onClose}
      footer={(
        <>
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl border border-gray-200 text-sm">Huỷ</button>
          <button type="button" onClick={submit} disabled={busy || unpaidTabs > 0}
            className="px-4 py-2 rounded-xl bg-primary-600 text-white text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-50">
            <LockKeyhole className="w-4 h-4" /> Chốt ca
          </button>
        </>
      )}>
      <div className="space-y-4 text-sm">
        {unpaidTabs > 0 && (
          <p className="rounded-xl bg-amber-50 text-amber-800 px-3 py-2 inline-flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            Còn {unpaidTabs} đơn đang bán chưa thanh toán. Thanh toán hoặc đóng các đơn đó trước khi chốt ca.
          </p>
        )}
        <dl className="grid grid-cols-2 gap-x-6 gap-y-1.5 rounded-xl bg-gray-50 p-3">
          <dt className="text-gray-500">Mở ca lúc</dt><dd className="text-right">{formatDateTime(shift.openedAt, { seconds: false })}</dd>
          <dt className="text-gray-500">Số hoá đơn</dt><dd className="text-right">{shift.invoiceCount}</dd>
          <dt className="text-gray-500">Tiền đầu ca</dt><dd className="text-right">{formatCurrency(shift.initialCash)}</dd>
          <dt className="text-gray-500">Tiền mặt bán hàng</dt><dd className="text-right">{formatCurrency(shift.cashSales)}</dd>
          <dt className="text-gray-500">Tiền mặt hoàn khách trả hàng</dt><dd className="text-right">{Number(shift.cashRefunds) > 0 ? '−' : ''}{formatCurrency(shift.cashRefunds)}</dd>
          {Number(shift.cashIn) > 0 && (<><dt className="text-gray-500">Thu trong ca</dt><dd className="text-right">+{formatCurrency(shift.cashIn)}</dd></>)}
          {Number(shift.cashOut) > 0 && (<><dt className="text-gray-500">Chi trong ca</dt><dd className="text-right">−{formatCurrency(shift.cashOut)}</dd></>)}
          <dt className="font-semibold text-gray-900">Tiền mặt phải có trong két</dt><dd className="text-right font-bold text-gray-900">{formatCurrency(expected)}</dd>
        </dl>
        <div>
          <p className="font-medium text-gray-700 mb-2">Đếm tiền trong két</p>
          <div className="grid grid-cols-3 gap-2">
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
      </div>
    </Modal>
  );
};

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

/** Lines of the shift report ("Phiếu chốt ca"), shared by the screen and the printout. */
const reportRows = (shift) => [
  ['Thu ngân', shift.staffName],
  ['Mở ca', formatDateTime(shift.openedAt, { seconds: false })],
  ['Chốt ca', shift.closedAt ? formatDateTime(shift.closedAt, { seconds: false }) : 'Đang mở'],
  ['Số hoá đơn', String(shift.invoiceCount)],
  ['Doanh thu ca', formatCurrency(shift.totalSales)],
  ...Object.entries(shift.payments || {}).map(([method, amount]) => [`  ${PAYMENT_METHOD_LABELS[method] || method}`, formatCurrency(amount)]),
  ['Tiền đầu ca', formatCurrency(shift.initialCash)],
  ['Tiền mặt hoàn khách', formatCurrency(shift.cashRefunds)],
  ['Thu trong ca', formatCurrency(shift.cashIn ?? 0)],
  ['Chi trong ca', formatCurrency(shift.cashOut ?? 0)],
  ['Tiền mặt phải có', formatCurrency(shift.expectedCash)],
  ['Tiền mặt đếm được', shift.actualCash == null ? '—' : formatCurrency(shift.actualCash)],
  ['Chênh lệch', shift.difference == null ? '—' : `${Number(shift.difference) > 0 ? '+' : ''}${formatCurrency(shift.difference)}`],
];

/** Prints the shift report on a small page (receipt width), from a new window. */
export const printShiftReport = (shift) => {
  const escape = (text) => String(text ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const rows = reportRows(shift).map(([label, value]) => `<tr><td>${escape(label)}</td><td>${escape(value)}</td></tr>`).join('');
  const win = window.open('', '_blank', 'width=420,height=640');
  if (!win) return;
  win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Phiếu chốt ca #${shift.shiftId}</title>
    <style>body{font-family:Arial,sans-serif;width:72mm;margin:0 auto;font-size:12px}h1{font-size:15px;text-align:center;margin:8px 0}
    table{width:100%;border-collapse:collapse}td{padding:3px 0;border-bottom:1px dashed #ccc}td:last-child{text-align:right}
    p{margin:6px 0}.sign{display:flex;justify-content:space-between;margin-top:24px;text-align:center}</style></head><body>
    <h1>PHIẾU CHỐT CA #${shift.shiftId}</h1><table>${rows}</table>
    ${shift.note ? `<p><b>Ghi chú:</b> ${escape(shift.note)}</p>` : ''}
    <div class="sign"><div>Thu ngân<br><br><br>${escape(shift.staffName)}</div><div>Quản lý<br><br><br>&nbsp;</div></div>
    </body></html>`);
  win.document.close();
  win.focus();
  win.print();
};

/** The report shown right after closing (and from "Lịch sử ca"), with the print button. */
export const ShiftReportModal = ({ shift, onClose }) => (
  <Modal open size="md" title={`Phiếu chốt ca #${shift.shiftId}`} onClose={onClose}
    footer={(
      <>
        <button type="button" onClick={() => printShiftReport(shift)} className="px-4 py-2 rounded-xl border border-gray-200 text-sm inline-flex items-center gap-2">
          <Printer className="w-4 h-4" /> In phiếu chốt ca
        </button>
        <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl bg-primary-600 text-white text-sm font-semibold">Xong</button>
      </>
    )}>
    <dl className="text-sm divide-y divide-gray-100">
      {reportRows(shift).map(([label, value]) => (
        <div key={label} className="flex justify-between py-1.5">
          <dt className="text-gray-500">{label}</dt>
          <dd className={`font-medium ${label === 'Chênh lệch' && Number(shift.difference) !== 0 ? 'text-red-600' : 'text-gray-900'}`}>{value}</dd>
        </div>
      ))}
    </dl>
    {shift.note && <p className="mt-3 text-sm text-gray-700"><span className="text-gray-500">Ghi chú:</span> {shift.note}</p>}
  </Modal>
);
