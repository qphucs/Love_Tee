import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowDownUp, LockKeyhole, Printer, RefreshCw } from 'lucide-react';
import { useStaffPos } from '../../layouts/staffPosContext';
import useAuth from '../../hooks/useAuth';
import useToast from '../../hooks/useToast';
import Loading from '../../components/shared/Loading';
import ErrorState from '../../components/shared/ErrorState';
import { CashMovementModal, OpenShiftForm, printShiftReport, useShiftReport } from '../../components/pos/ShiftDialogs';
import { PAYMENT_METHOD_LABELS } from '../../components/invoices/invoiceLabels';
import { INVOICE_STATUS, invoiceStatusLabel } from '../../utils/invoiceStatus';
import { formatCurrency } from '../../utils/formatCurrency';
import { formatDateTime } from '../../utils/formatDate';
import { unpaidTabsOf } from '../../utils/posTabs';
import ShiftHistory from './ShiftHistory';

const TABS = [['current', 'Ca hiện tại'], ['history', 'Lịch sử ca']];

const Stat = ({ label, value, highlight = false, hint }) => (
  <div className={`rounded-2xl border p-4 ${highlight ? 'border-primary-300 bg-primary-50/70' : 'border-gray-100 bg-white'}`}>
    <p className="text-sm text-gray-600">{label}</p>
    <p className={`mt-1 text-xl font-bold tabular-nums ${highlight ? 'text-primary-700' : 'text-gray-900'}`}>{value}</p>
    {hint && <p className="text-xs text-gray-400 mt-0.5">{hint}</p>}
  </div>
);

const Card = ({ title, children, empty }) => (
  <section className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
    <h3 className="px-4 py-3 text-sm font-bold text-gray-900 border-b border-gray-100">{title}</h3>
    {empty ? <p className="px-4 py-6 text-sm text-gray-400 text-center">{empty}</p> : children}
  </section>
);

const Table = ({ head, rows }) => (
  <table className="w-full text-sm">
    <thead className="bg-gray-50 text-xs text-gray-500">
      <tr>{head.map((cell, index) => <th key={cell} className={`px-4 py-2 font-semibold ${index ? 'text-right' : 'text-left'}`}>{cell}</th>)}</tr>
    </thead>
    <tbody className="divide-y divide-gray-50">
      {rows.map((cells, row) => (
        <tr key={row}>{cells.map((cell, index) => <td key={index} className={`px-4 py-2 ${index ? 'text-right tabular-nums whitespace-nowrap' : 'text-gray-900'}`}>{cell}</td>)}</tr>
      ))}
    </tbody>
  </table>
);

/** "Ca hiện tại": the open shift with its drawer, sales, cash in / out, invoices and what was sold. */
const CurrentShift = () => {
  const { shift, shiftError, setShift, refreshShift } = useStaffPos();
  const { user } = useAuth();
  const toast = useToast();
  const [cashOpen, setCashOpen] = useState(false);
  const [version, setVersion] = useState(0);
  const { report, failed, loading } = useShiftReport(shift?.shiftId ?? 0, version);

  if (shift === undefined) return <Loading text="Đang kiểm tra ca làm việc..." />;
  if (shiftError && !shift) return <ErrorState title="Không kiểm tra được ca làm việc" message={shiftError} onRetry={refreshShift} />;
  if (!shift) {
    return (
      <OpenShiftForm isAdmin={user?.role === 'admin'} pendingTabs={unpaidTabsOf(user?.email).length}
        onOpened={(opened) => { setShift(opened); toast.success(`Đã mở ca #${opened.shiftId}`); }} />
    );
  }

  const reload = async () => {
    await refreshShift();
    setVersion((value) => value + 1);
  };
  const current = report?.shift?.shiftId === shift.shiftId ? { ...report.shift, ...shift } : shift;
  const payments = report?.payments ?? Object.entries(shift.payments || {}).map(([name, amount]) => ({ name, amount, quantity: null }));
  const paid = (method) => payments.find((line) => line.name === method);
  const discount = report ? Number(report.saleDiscount) + Number(report.voucherDiscount) : null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-gray-500">
          Ca <strong className="text-gray-900">#{shift.shiftId}</strong> · {shift.staffName} · mở lúc {formatDateTime(shift.openedAt, { seconds: false })}
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={reload} title="Tải lại số liệu" aria-label="Tải lại số liệu"
            className="p-2.5 rounded-xl border border-gray-200 bg-white text-gray-500 hover:bg-gray-50"><RefreshCw className="w-4 h-4" /></button>
          <button type="button" onClick={() => printShiftReport(current, report)} disabled={!report}
            className="px-4 py-2 rounded-xl border border-gray-200 bg-white text-sm inline-flex items-center gap-2 hover:bg-gray-50 disabled:opacity-50">
            <Printer className="w-4 h-4" /> In báo cáo
          </button>
          <button type="button" onClick={() => setCashOpen(true)}
            className="px-4 py-2 rounded-xl border border-gray-300 bg-white text-sm font-medium inline-flex items-center gap-2 hover:bg-gray-50">
            <ArrowDownUp className="w-4 h-4" /> Thu / chi trong ca
          </button>
          <Link to="/staff/shifts/close"
            className="px-4 py-2 rounded-xl bg-primary-600 text-white text-sm font-semibold inline-flex items-center gap-2 hover:bg-primary-700">
            <LockKeyhole className="w-4 h-4" /> Chốt ca
          </Link>
        </div>
      </div>

      <div>
        <p className="text-xs font-bold uppercase tracking-wide text-gray-500 mb-2">Két tiền mặt</p>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Stat label="Tiền mặt đầu ca" value={formatCurrency(shift.initialCash)} />
          <Stat label="Thu trong ca" value={formatCurrency(shift.cashIn ?? 0)} />
          <Stat label="Chi trong ca" value={formatCurrency(shift.cashOut ?? 0)}
            hint={Number(shift.cashRefunds) > 0 ? `Hoàn khách ${formatCurrency(shift.cashRefunds)}` : undefined} />
          <Stat label="Tiền mặt dự kiến" value={formatCurrency(shift.expectedCash)} highlight />
        </div>
      </div>

      <div>
        <p className="text-xs font-bold uppercase tracking-wide text-gray-500 mb-2">Bán hàng</p>
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <Stat label="Doanh thu" value={formatCurrency(shift.totalSales)}
            hint={report && Number(report.grossSales) !== Number(shift.totalSales) ? `Đã trừ hàng trả ${formatCurrency(Number(report.grossSales) - Number(shift.totalSales))}` : undefined} />
          <Stat label={`Tiền mặt${paid('cash')?.quantity != null ? ` (${paid('cash').quantity})` : ''}`} value={formatCurrency(paid('cash')?.amount ?? 0)} />
          <Stat label={`Chuyển khoản${paid('bank_transfer')?.quantity != null ? ` (${paid('bank_transfer').quantity})` : ''}`} value={formatCurrency(paid('bank_transfer')?.amount ?? 0)} />
          <Stat label="Số hoá đơn" value={shift.invoiceCount}
            hint={report ? `Trung bình ${formatCurrency(report.averageInvoice)}` : undefined} />
          <Stat label="Giảm giá" value={discount == null ? '…' : formatCurrency(discount)}
            hint={report ? `Chương trình ${formatCurrency(report.saleDiscount)} · voucher ${formatCurrency(report.voucherDiscount)}` : undefined} />
        </div>
      </div>

      {failed && <p className="rounded-xl bg-amber-50 text-amber-800 px-3 py-2 text-sm">Không tải được chi tiết ca. Bấm tải lại để thử lần nữa.</p>}
      {loading && !report && <Loading text="Đang tải chi tiết ca..." />}
      {report && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <Card title={`Hoá đơn trong ca (${report.invoiceList.length})`} empty={report.invoiceList.length === 0 && 'Chưa có hoá đơn nào.'}>
            <div className="max-h-96 overflow-y-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-xs text-gray-500 sticky top-0">
                  <tr>
                    <th className="px-4 py-2 font-semibold text-left">Hoá đơn</th>
                    <th className="px-4 py-2 font-semibold text-left">Khách</th>
                    <th className="px-4 py-2 font-semibold text-right">Tổng</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {report.invoiceList.map((invoice) => (
                    <tr key={invoice.invoiceId} className="hover:bg-gray-50">
                      <td className="px-4 py-2">
                        <Link to={`/staff/invoices?id=${invoice.invoiceId}`} className="font-mono text-xs font-semibold text-primary-700 hover:underline">{invoice.invoiceCode}</Link>
                        <span className="block text-xs text-gray-400">{formatDateTime(invoice.createdAt, { seconds: false })}</span>
                      </td>
                      <td className="px-4 py-2 text-gray-700">{invoice.customerName || 'Khách lẻ'}</td>
                      <td className="px-4 py-2 text-right">
                        <span className="tabular-nums font-medium">{formatCurrency(invoice.grandTotal)}</span>
                        {invoice.invoiceStatus !== 'completed' && (
                          <span className={`block text-xs ${INVOICE_STATUS[invoice.invoiceStatus]?.tone === 'danger' ? 'text-red-600' : 'text-gray-500'}`}>{invoiceStatusLabel(invoice.invoiceStatus)}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
          <Card title={`Thu / chi trong ca (${report.cashMovements.length})`} empty={report.cashMovements.length === 0 && 'Chưa có khoản thu / chi nào.'}>
            <ul className="divide-y divide-gray-50 max-h-96 overflow-y-auto">
              {report.cashMovements.map((row) => (
                <li key={row.movementId} className="flex items-center justify-between gap-3 px-4 py-2 text-sm">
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
          </Card>
          <Card title="Doanh thu theo danh mục" empty={report.categories.length === 0 && 'Chưa bán sản phẩm nào.'}>
            <Table head={['Danh mục', 'SL', 'Doanh thu']} rows={report.categories.map((line) => [line.name, line.quantity, formatCurrency(line.amount)])} />
          </Card>
          <Card title="Sản phẩm bán ra" empty={report.products.length === 0 && 'Chưa bán sản phẩm nào.'}>
            <div className="max-h-96 overflow-y-auto">
              <Table head={['Sản phẩm', 'SL', 'Doanh thu']} rows={report.products.map((line) => [line.name, line.quantity, formatCurrency(line.amount)])} />
            </div>
          </Card>
          {report.payments.length > 0 && (
            <Card title="Thanh toán">
              <Table head={['Phương thức', 'Số HĐ', 'Số tiền']}
                rows={report.payments.map((line) => [PAYMENT_METHOD_LABELS[line.name] || line.name, line.quantity, formatCurrency(line.amount)])} />
            </Card>
          )}
          {report.vouchers.length > 0 && (
            <Card title="Voucher đã dùng">
              <Table head={['Mã', 'Số HĐ', 'Đã giảm']} rows={report.vouchers.map((line) => [line.name, line.quantity, formatCurrency(line.amount)])} />
            </Card>
          )}
        </div>
      )}

      {cashOpen && (
        <CashMovementModal shift={shift} onClose={() => { setCashOpen(false); setVersion((value) => value + 1); }}
          onRecorded={(updated, type, amount) => {
            setShift(updated);
            toast.success(`Đã ghi ${type === 'out' ? 'chi' : 'thu'} ${formatCurrency(amount)}`);
          }} />
      )}
    </div>
  );
};

/**
 * /staff/shifts — "Ca bán hàng": the open shift (or the form to open one) and the history of shifts. Thu / chi and
 * Chốt ca start here; the counter screen keeps only selling, returns and the shift chip.
 */
const ShiftPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get('tab') === 'history' ? 'history' : 'current';

  return (
    <div className="space-y-5">
      <div role="tablist" className="flex gap-1 border-b border-gray-200">
        {TABS.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setSearchParams(id === 'current' ? {} : { tab: id })}
            className={`px-4 py-2.5 text-sm font-semibold border-b-2 -mb-px ${tab === id ? 'border-primary-600 text-primary-700' : 'border-transparent text-gray-500 hover:text-gray-800'}`}>
            {label}
          </button>
        ))}
      </div>
      {tab === 'current' ? <CurrentShift /> : <ShiftHistory embedded />}
    </div>
  );
};

export default ShiftPage;
