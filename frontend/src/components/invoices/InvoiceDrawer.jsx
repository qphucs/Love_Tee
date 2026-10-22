import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2, Paintbrush, Printer, X } from 'lucide-react';
import Modal from '../ui/Modal';
import useConfirm from '../../hooks/useConfirm';
import useToast from '../../hooks/useToast';
import useUnsavedChanges from '../../hooks/useUnsavedChanges';
import { formatCurrency } from '../../utils/formatCurrency';
import Loading from '../shared/Loading';
import ErrorState from '../shared/ErrorState';
import MoneyText from '../shared/MoneyText';
import InvoiceTimeline from '../shared/InvoiceTimeline';
import Receipt from './Receipt';
import RefundModal from './RefundModal';
import useReceiptPrinter, { PrintStatus } from './useReceiptPrinter';
import { INVOICE_STATUS, PAYMENT_STATUS } from '../../utils/invoiceStatus';
import { formatDateTime } from '../../utils/formatDate';
import { CHANNEL_LABELS, PAYMENT_METHOD_LABELS, PAYMENT_TX_STATUS } from './invoiceLabels';

export const StatusBadge = ({ status, label }) => {
  const config = INVOICE_STATUS[status] || { label: status, badge: 'bg-gray-100 text-gray-600' };
  return <span className={`px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap ${config.badge}`}>{label || config.label}</span>;
};

const STATUS_HINTS = {
  confirmed: 'Xác nhận đơn sẽ trừ tồn kho (hàng đang giữ cho đơn này được xuất kho).',
  shipping: 'Nhập đơn vị vận chuyển và mã vận đơn để khách theo dõi.',
  refunded: 'Chỉ quản trị viên được hoàn tiền. Tiền đã thu được ghi nhận là đã hoàn, hàng không tự nhập lại kho.',
};

/**
 * Invoice detail drawer: buyer / receiver, lines, vouchers, payments, the next statuses allowed for the signed-in
 * account (the backend decides: staff never get the refund button) and the timeline. POS invoices can be reprinted.
 * Every status change goes through a confirmation box naming the old and the new status; cancelling asks for the
 * reason inside the box, refunding names the amount. "Đang giao" keeps its small form (carrier and tracking code).
 */
const InvoiceDrawer = ({ api, invoiceId, onClose, onChanged, showCustomLinks = false }) => {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [target, setTarget] = useState(null); // StatusOption that needs the shipment form
  const [form, setForm] = useState({ note: '', carrierName: '', trackingCode: '' });
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [refunding, setRefunding] = useState(false);
  const confirm = useConfirm();
  const toast = useToast();
  const { guardClose, release } = useUnsavedChanges(Boolean(target) && Boolean(form.note || form.carrierName || form.trackingCode));
  const closeShipment = guardClose(() => setTarget(null));
  const { print: printReceipt, status: printStatus, reset: resetPrint, direct: printDirect } = useReceiptPrinter();

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setDetail(await api.getInvoice(invoiceId));
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [api, invoiceId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const handleKey = (event) => {
      if (event.key === 'Escape' && !target && !printing && !refunding) onClose();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [onClose, target, printing, refunding]);

  /** Sends the change; on 409 / 403 (stock shortage, changed meanwhile, no permission) the current state is reloaded. */
  const sendChange = async (body) => {
    try {
      const updated = await api.updateStatus(invoiceId, body);
      setDetail(updated);
      onChanged();
      return updated;
    } catch (err) {
      if (err.status === 409 || err.status === 403) {
        load();
        onChanged();
      }
      throw err;
    }
  };

  const successText = (option) => {
    const code = detail.invoice.invoiceCode;
    if (option.code === 'cancelled') return `Đã huỷ đơn ${code}`;
    if (option.code === 'refunded') return `Đã hoàn tiền đơn ${code}`;
    return `Đã chuyển đơn ${code} sang "${option.label}"`;
  };

  const openChange = async (option) => {
    if (option.needsShipment) {
      setTarget(option);
      setForm({ note: '', carrierName: '', trackingCode: '' });
      setFormError('');
      return;
    }
    if (option.code === 'refunded') {
      // how the money goes back (wallet / transfer / record only): its own dialog, then a confirmation
      setRefunding(true);
      return;
    }
    const current = detail.invoice;
    const from = INVOICE_STATUS[current.invoiceStatus]?.label || current.invoiceStatus;
    const cancelling = option.code === 'cancelled';
    const refunding = option.code === 'refunded';
    const paid = (detail.payments || []).filter((payment) => payment.status === 'success')
      .reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
    const ok = await confirm({
      title: cancelling ? `Huỷ đơn ${current.invoiceCode}?` : refunding ? `Hoàn tiền đơn ${current.invoiceCode}?`
        : `Chuyển đơn ${current.invoiceCode} sang "${option.label}"?`,
      message: refunding
        ? `Hoàn ${formatCurrency(paid || current.grandTotal)} cho khách. Trạng thái: ${from} → ${option.label}.`
        : `Trạng thái: ${from} → ${option.label}.`,
      details: [
        STATUS_HINTS[option.code],
        cancelling && 'Đơn đã xác nhận sẽ được hoàn kho; voucher còn hạn được trả lại cho khách.',
        option.code === 'completed' && current.paymentMethod === 'cod' && 'Đơn COD sẽ được ghi nhận là đã thanh toán.',
      ].filter(Boolean),
      input: option.needsReason
        ? { label: cancelling ? 'Lý do huỷ' : 'Lý do hoàn tiền', required: true,
          requiredMessage: cancelling ? 'Vui lòng nhập lý do huỷ đơn' : 'Vui lòng nhập lý do hoàn tiền' }
        : { label: 'Ghi chú (không bắt buộc)' },
      confirmText: cancelling ? 'Huỷ đơn' : refunding ? 'Hoàn tiền' : `Chuyển sang "${option.label}"`,
      cancelText: cancelling ? 'Không huỷ' : 'Đóng',
      tone: cancelling || refunding ? 'danger' : 'default',
      onConfirm: (note) => sendChange({ status: option.code, note: note || null, carrierName: null, trackingCode: null }),
    });
    if (ok !== false) toast.success(successText(option));
  };

  /** "Đang giao": carrier and tracking code are required; the form itself is the confirmation. */
  const submitShipment = async () => {
    if (!form.carrierName.trim() || !form.trackingCode.trim()) {
      setFormError('Vui lòng nhập đơn vị vận chuyển và mã vận đơn');
      return;
    }
    setSaving(true);
    try {
      await sendChange({
        status: target.code,
        note: form.note.trim() || null,
        carrierName: form.carrierName.trim(),
        trackingCode: form.trackingCode.trim(),
      });
      toast.success(successText(target));
      release();
      setTarget(null);
    } catch (err) {
      if (err.status === 409 || err.status === 403) setTarget(null);
      else setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const invoice = detail?.invoice;
  const isPos = invoice?.invoiceChannel === 'pos';
  const customRequestIds = invoice ? [...new Set(invoice.items.map((item) => item.customRequestId).filter(Boolean))] : [];

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="absolute inset-0 bg-gray-900/40" onClick={onClose} />
      <aside role="dialog" aria-modal="true" aria-label="Chi tiết hóa đơn" className="relative w-full max-w-2xl h-full bg-white shadow-xl overflow-y-auto">
        <div className="sticky top-0 bg-white border-b border-gray-100 px-6 py-4 flex items-center justify-between z-10">
          <div className="flex items-center gap-3 min-w-0">
            <h2 className="text-lg font-bold font-mono text-gray-900 truncate">{invoice?.invoiceCode || 'Hóa đơn'}</h2>
            {invoice && <StatusBadge status={invoice.invoiceStatus} />}
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100" aria-label="Đóng">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {loading && !detail ? <Loading text="Đang tải hóa đơn..." /> : error ? (
            <ErrorState title="Không tải được hóa đơn" message={error.message} onRetry={load} />
          ) : invoice && (
            <>
              <div className="flex flex-wrap gap-2">
                {detail.allowedNextStatuses.map((option) => (
                  <button key={option.code} type="button" onClick={() => openChange(option)}
                    className={`px-4 py-2 rounded-xl text-sm font-semibold ${option.needsReason
                      ? 'border border-red-200 text-red-600 bg-white hover:bg-red-50'
                      : 'bg-primary-600 text-white hover:bg-primary-700'}`}>
                    {option.code === 'cancelled' ? 'Hủy đơn' : option.code === 'refunded' ? 'Hoàn tiền' : `Chuyển: ${option.label}`}
                  </button>
                ))}
                {isPos && (
                  <button type="button" onClick={() => setPrinting(true)}
                    className="px-4 py-2 rounded-xl text-sm font-semibold border border-gray-200 text-gray-700 hover:bg-gray-50 inline-flex items-center gap-2">
                    <Printer className="w-4 h-4" /> In hóa đơn
                  </button>
                )}
                {detail.allowedNextStatuses.length === 0 && !isPos && (
                  <p className="text-sm text-gray-500">Hóa đơn đã ở trạng thái cuối, không thể chuyển tiếp.</p>
                )}
              </div>

              <section className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm bg-gray-50 rounded-2xl p-4">
                <div>
                  <p className="text-gray-500">Người mua</p>
                  <p className="font-medium text-gray-900">{detail.customer?.fullName || invoice.buyerName || 'Khách lẻ'}</p>
                  {detail.customer
                    ? <p className="text-gray-600">{detail.customer.customerCode} · {detail.customer.phone}</p>
                    : invoice.buyerPhone && <p className="text-gray-600">{invoice.buyerPhone}</p>}
                </div>
                {isPos ? (
                  <div>
                    <p className="text-gray-500">Thu ngân</p>
                    <p className="font-medium text-gray-900">{detail.seller ? `${detail.seller.fullName} (${detail.seller.staffCode})` : '—'}{detail.shiftId ? ` · ca #${detail.shiftId}` : ''}</p>
                  </div>
                ) : (
                  <div>
                    <p className="text-gray-500">Người nhận</p>
                    <p className="font-medium text-gray-900">{invoice.receiverName} · {invoice.receiverPhone}</p>
                    <p className="text-gray-600">{invoice.receiverFullAddress}</p>
                  </div>
                )}
                <div>
                  <p className="text-gray-500">Thanh toán</p>
                  <p className="font-medium text-gray-900">{PAYMENT_STATUS[invoice.paymentStatus] || invoice.paymentStatus}</p>
                </div>
                <div>
                  <p className="text-gray-500">Kênh / thời gian</p>
                  <p className="font-medium text-gray-900">{CHANNEL_LABELS[invoice.invoiceChannel] || invoice.invoiceChannel}</p>
                  <p className="text-gray-600">Tạo {formatDateTime(invoice.createdAt)}</p>
                </div>
                {invoice.trackingCode && (
                  <div className="sm:col-span-2">
                    <p className="text-gray-500">Vận chuyển</p>
                    <p className="font-medium text-gray-900">{invoice.carrierName} · mã vận đơn <span className="font-mono">{invoice.trackingCode}</span></p>
                  </div>
                )}
                {invoice.note && (
                  <div className="sm:col-span-2">
                    <p className="text-gray-500">Ghi chú</p>
                    <p className="text-gray-800 whitespace-pre-line">{invoice.note}</p>
                  </div>
                )}
              </section>

              <section>
                <h3 className="font-semibold text-gray-900 mb-2">Sản phẩm</h3>
                <ul className="divide-y divide-gray-100 border border-gray-100 rounded-2xl">
                  {invoice.items.map((item) => (
                    <li key={item.invoiceDetailId} className="p-3 flex justify-between gap-4 text-sm">
                      <div className="min-w-0">
                        <p className="font-medium text-gray-900">
                          {item.productName}
                          {item.customRequestId && <span className="ml-2 text-[11px] font-semibold text-primary-600 bg-primary-50 px-2 py-0.5 rounded-full">Custom</span>}
                        </p>
                        {item.option && <p className="text-xs text-gray-500 break-words">{item.option}</p>}
                        <p className="text-xs text-gray-400">SKU {item.sku} · SL {item.quantity} × <MoneyText value={item.unitPrice} /></p>
                      </div>
                      <MoneyText value={item.lineTotal} className="font-semibold text-gray-900 shrink-0" />
                    </li>
                  ))}
                </ul>
                {showCustomLinks && customRequestIds.map((requestId) => (
                  <Link key={requestId} to={`/admin/custom?id=${requestId}`} className="mt-2 inline-flex items-center gap-1.5 text-sm text-primary-600 font-medium hover:underline">
                    <Paintbrush className="w-4 h-4" /> Xem yêu cầu custom
                  </Link>
                ))}
                <dl className="mt-4 ml-auto max-w-xs text-sm space-y-1.5">
                  <div className="flex justify-between"><dt className="text-gray-500">Tạm tính</dt><dd><MoneyText value={invoice.subtotalAmount} /></dd></div>
                  {Number(invoice.customizationFee) > 0 && <div className="flex justify-between"><dt className="text-gray-500">Phí custom</dt><dd><MoneyText value={invoice.customizationFee} /></dd></div>}
                  {Number(invoice.discountAmount) > 0 && <div className="flex justify-between text-green-600"><dt>Giảm giá</dt><dd>-<MoneyText value={invoice.discountAmount} /></dd></div>}
                  {!isPos && <div className="flex justify-between"><dt className="text-gray-500">Vận chuyển</dt><dd>{Number(invoice.shippingFee) === 0 ? 'Miễn phí' : <MoneyText value={invoice.shippingFee} />}</dd></div>}
                  <div className="flex justify-between pt-2 border-t border-gray-100 text-base"><dt className="font-semibold">Tổng</dt><dd><MoneyText value={invoice.grandTotal} className="font-bold text-primary-600" /></dd></div>
                </dl>
              </section>

              {detail.vouchers?.length > 0 && (
                <section>
                  <h3 className="font-semibold text-gray-900 mb-2">Voucher</h3>
                  <ul className="space-y-1 text-sm">
                    {detail.vouchers.map((voucher) => (
                      <li key={voucher.code} className="flex justify-between gap-3">
                        <span><span className="font-mono font-semibold">{voucher.code}</span> <span className="text-gray-500">{voucher.title}</span></span>
                        <span className="text-green-600">-<MoneyText value={voucher.discountAmount} /></span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              <section>
                <h3 className="font-semibold text-gray-900 mb-2">Thanh toán</h3>
                {detail.payments?.length ? (
                  <ul className="divide-y divide-gray-100 border border-gray-100 rounded-2xl text-sm">
                    {detail.payments.map((payment) => (
                      <li key={payment.paymentTransactionId} className="p-3 flex justify-between gap-3">
                        <div>
                          <p className="font-medium text-gray-900">{PAYMENT_METHOD_LABELS[payment.method] || payment.method}</p>
                          <p className="text-xs text-gray-500">
                            {PAYMENT_TX_STATUS[payment.status] || payment.status}{payment.paidAt ? ` · ${formatDateTime(payment.paidAt)}` : ''}
                            {payment.cashGiven != null && ` · khách đưa ${formatCurrency(payment.cashGiven)}, thừa ${formatCurrency(payment.changeAmount)}`}
                          </p>
                          {payment.note && <p className="text-xs text-gray-500">{payment.note}</p>}
                        </div>
                        <MoneyText value={payment.amount} className="font-semibold text-gray-900" />
                      </li>
                    ))}
                  </ul>
                ) : <p className="text-sm text-gray-500">Chưa có giao dịch.</p>}
              </section>

              <section>
                <h3 className="font-semibold text-gray-900 mb-3">Lịch sử trạng thái</h3>
                <InvoiceTimeline histories={invoice.histories} />
              </section>
            </>
          )}
        </div>
      </aside>

      <RefundModal open={refunding} detail={detail} onSubmit={sendChange}
        onClose={(done) => { setRefunding(false); if (done === true) toast.success(`Đã hoàn tiền đơn ${detail.invoice.invoiceCode}`); }} />

      <Modal
        open={Boolean(target)}
        title={`Chuyển đơn ${invoice?.invoiceCode || ''} sang "${target?.label || ''}"`}
        size="sm"
        onClose={closeShipment}
        closeDisabled={saving}
        footer={(
          <>
            <button type="button" onClick={closeShipment} disabled={saving} className="px-4 py-2 rounded-xl border border-gray-200 text-sm">Đóng</button>
            <button type="button" onClick={submitShipment} disabled={saving}
              className="px-4 py-2 rounded-xl text-white text-sm font-medium inline-flex items-center gap-2 disabled:opacity-60 bg-primary-600 hover:bg-primary-700">
              {saving && <Loader2 className="w-4 h-4 animate-spin" />} Chuyển sang "{target?.label}"
            </button>
          </>
        )}
      >
        <p className="text-sm text-gray-700 mb-3">
          Trạng thái: <strong>{INVOICE_STATUS[invoice?.invoiceStatus]?.label || invoice?.invoiceStatus}</strong> → <strong>{target?.label}</strong>
        </p>
        {STATUS_HINTS[target?.code] && <p className="text-sm text-sky-800 bg-sky-50 rounded-xl px-3 py-2 mb-3">{STATUS_HINTS[target.code]}</p>}
        {target?.needsShipment && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
            <div>
              <label htmlFor="carrierName" className="block text-sm text-gray-600 mb-1">Đơn vị vận chuyển *</label>
              <input id="carrierName" value={form.carrierName} maxLength={100} placeholder="VD: GHN"
                onChange={(event) => { setForm((current) => ({ ...current, carrierName: event.target.value })); setFormError(''); }} className="input-field py-2" />
            </div>
            <div>
              <label htmlFor="trackingCode" className="block text-sm text-gray-600 mb-1">Mã vận đơn *</label>
              <input id="trackingCode" value={form.trackingCode} maxLength={100}
                onChange={(event) => { setForm((current) => ({ ...current, trackingCode: event.target.value })); setFormError(''); }} className="input-field py-2 font-mono" />
            </div>
          </div>
        )}
        <label htmlFor="invoiceStatusNote" className="block text-sm text-gray-600 mb-2">Ghi chú (không bắt buộc)</label>
        <textarea id="invoiceStatusNote" rows={3} maxLength={500} value={form.note}
          onChange={(event) => { setForm((current) => ({ ...current, note: event.target.value })); setFormError(''); }} className="input-field resize-y" />
        {formError && <p className="text-xs text-red-600 mt-1">{formError}</p>}
      </Modal>

      <Modal open={printing} title="In hóa đơn" size="sm" onClose={() => { setPrinting(false); resetPrint(); }}
        footer={(
          <>
            <button type="button" onClick={() => { setPrinting(false); resetPrint(); }} className="px-4 py-2 rounded-xl border border-gray-200 text-sm">Đóng</button>
            <button type="button" onClick={() => printReceipt(detail)} disabled={printStatus?.busy}
              className="px-4 py-2 rounded-xl bg-primary-600 text-white text-sm font-medium inline-flex items-center gap-2 disabled:opacity-50">
              <Printer className="w-4 h-4" /> {printDirect ? 'In ra máy in' : 'In'}
            </button>
          </>
        )}>
        {detail && <Receipt detail={detail} />}
        <PrintStatus status={printStatus} />
      </Modal>
    </div>
  );
};

export default InvoiceDrawer;
