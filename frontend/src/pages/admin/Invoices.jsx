import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Loader2, Paintbrush, RotateCcw, Search, X } from 'lucide-react';
import { adminInvoiceApi } from '../../services/adminApi';
import Modal from '../../components/ui/Modal';
import AdminPagination from '../../components/admin/AdminPagination';
import Notice from '../../components/admin/Notice';
import Loading from '../../components/shared/Loading';
import ErrorState from '../../components/shared/ErrorState';
import MoneyText from '../../components/shared/MoneyText';
import InvoiceTimeline from '../../components/shared/InvoiceTimeline';
import { INVOICE_STATUS, PAYMENT_STATUS } from '../../utils/invoiceStatus';
import { formatDateTime } from '../../utils/formatDate';

const PAGE_SIZE = 20;
const CHANNEL_LABELS = { online: 'Online', offline: 'Tại cửa hàng' };
const STATUS_FILTERS = ['pending', 'confirmed', 'processing', 'shipping', 'completed', 'cancelled'];

const StatusBadge = ({ status, label }) => {
  const config = INVOICE_STATUS[status] || { label: status, badge: 'bg-gray-100 text-gray-600' };
  return <span className={`px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap ${config.badge}`}>{label || config.label}</span>;
};

/** Detail drawer: info, lines, totals, next-status buttons and the invoice_histories timeline. */
const InvoiceDrawer = ({ invoiceId, onClose, onChanged }) => {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [target, setTarget] = useState(null); // { code, label }
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setDetail(await adminInvoiceApi.getInvoice(invoiceId));
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [invoiceId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const handleKey = (event) => {
      if (event.key === 'Escape' && !target) onClose();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [onClose, target]);

  const openChange = (option) => {
    setTarget(option);
    setNote('');
    setNoteError('');
    setNotice(null);
  };

  const submitChange = async () => {
    const cancelling = target.code === 'cancelled';
    if (cancelling && !note.trim()) {
      setNoteError('Vui lòng nhập lý do hủy đơn');
      return;
    }
    setSaving(true);
    try {
      const updated = await adminInvoiceApi.updateStatus(invoiceId, target.code, note.trim() || null);
      setDetail(updated);
      setTarget(null);
      setNotice({ type: 'success', text: `Đã chuyển sang "${target.label}".` });
      onChanged();
    } catch (err) {
      if (err.status === 409) {
        // Stock shortage or the invoice changed meanwhile: show the message and the current state.
        setTarget(null);
        setNotice({ type: 'error', text: err.message });
        load();
        onChanged();
      } else {
        setNoteError(err.message);
      }
    } finally {
      setSaving(false);
    }
  };

  const invoice = detail?.invoice;
  const customRequestIds = invoice ? [...new Set(invoice.items.map((item) => item.customRequestId).filter(Boolean))] : [];

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="absolute inset-0 bg-gray-900/40" onClick={onClose} />
      <aside role="dialog" aria-modal="true" aria-label="Chi tiết đơn hàng"
        className="relative w-full max-w-2xl h-full bg-white shadow-xl overflow-y-auto">
        <div className="sticky top-0 bg-white border-b border-gray-100 px-6 py-4 flex items-center justify-between z-10">
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-bold font-mono text-gray-900">{invoice?.invoiceCode || 'Đơn hàng'}</h2>
            {invoice && <StatusBadge status={invoice.invoiceStatus} />}
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100" aria-label="Đóng">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {loading && !detail ? <Loading text="Đang tải đơn hàng..." /> : error ? (
            <ErrorState title="Không tải được đơn hàng" message={error.message} onRetry={load} />
          ) : invoice && (
            <>
              <Notice notice={notice} onClose={() => setNotice(null)} />

              <div className="flex flex-wrap gap-2">
                {detail.allowedNextStatuses.map((option) => (
                  <button key={option.code} type="button" onClick={() => openChange(option)}
                    className={`px-4 py-2 rounded-xl text-sm font-semibold ${option.code === 'cancelled'
                      ? 'border border-red-200 text-red-600 bg-white hover:bg-red-50'
                      : 'bg-primary-600 text-white hover:bg-primary-700'}`}>
                    {option.code === 'cancelled' ? 'Hủy đơn' : `Chuyển: ${option.label}`}
                  </button>
                ))}
                {detail.allowedNextStatuses.length === 0 && (
                  <p className="text-sm text-gray-500">Đơn đã ở trạng thái cuối, không thể chuyển tiếp.</p>
                )}
              </div>

              <section className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm bg-gray-50 rounded-2xl p-4">
                <div>
                  <p className="text-gray-500">Khách hàng</p>
                  <p className="font-medium text-gray-900">{detail.customer?.fullName || 'Khách lẻ'}</p>
                  {detail.customer && <p className="text-gray-600">{detail.customer.customerCode} · {detail.customer.phone}</p>}
                </div>
                <div>
                  <p className="text-gray-500">Người nhận</p>
                  <p className="font-medium text-gray-900">{invoice.receiverName} · {invoice.receiverPhone}</p>
                  <p className="text-gray-600">{invoice.receiverFullAddress}</p>
                </div>
                <div>
                  <p className="text-gray-500">Thanh toán</p>
                  <p className="font-medium text-gray-900">
                    {invoice.paymentMethod === 'cod' ? 'COD' : invoice.paymentMethod} · {PAYMENT_STATUS[invoice.paymentStatus] || invoice.paymentStatus}
                  </p>
                </div>
                <div>
                  <p className="text-gray-500">Kênh / thời gian</p>
                  <p className="font-medium text-gray-900">{CHANNEL_LABELS[invoice.invoiceChannel] || invoice.invoiceChannel}</p>
                  <p className="text-gray-600">Tạo {formatDateTime(invoice.createdAt)}</p>
                </div>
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
                {customRequestIds.map((requestId) => (
                  <Link key={requestId} to={`/admin/custom?id=${requestId}`} className="mt-2 inline-flex items-center gap-1.5 text-sm text-primary-600 font-medium hover:underline">
                    <Paintbrush className="w-4 h-4" /> Xem yêu cầu custom
                  </Link>
                ))}
                <dl className="mt-4 ml-auto max-w-xs text-sm space-y-1.5">
                  <div className="flex justify-between"><dt className="text-gray-500">Tạm tính</dt><dd><MoneyText value={invoice.subtotalAmount} /></dd></div>
                  {Number(invoice.customizationFee) > 0 && <div className="flex justify-between"><dt className="text-gray-500">Phí custom</dt><dd><MoneyText value={invoice.customizationFee} /></dd></div>}
                  {Number(invoice.discountAmount) > 0 && <div className="flex justify-between text-green-600"><dt>Giảm giá</dt><dd>-<MoneyText value={invoice.discountAmount} /></dd></div>}
                  <div className="flex justify-between"><dt className="text-gray-500">Vận chuyển</dt><dd>{Number(invoice.shippingFee) === 0 ? 'Miễn phí' : <MoneyText value={invoice.shippingFee} />}</dd></div>
                  <div className="flex justify-between pt-2 border-t border-gray-100 text-base"><dt className="font-semibold">Tổng</dt><dd><MoneyText value={invoice.grandTotal} className="font-bold text-primary-600" /></dd></div>
                </dl>
              </section>

              <section>
                <h3 className="font-semibold text-gray-900 mb-3">Lịch sử trạng thái</h3>
                <InvoiceTimeline histories={invoice.histories} />
              </section>
            </>
          )}
        </div>
      </aside>

      <Modal
        open={Boolean(target)}
        title={target?.code === 'cancelled' ? `Hủy đơn ${invoice?.invoiceCode || ''}` : `Chuyển sang "${target?.label || ''}"`}
        size="sm"
        onClose={() => setTarget(null)}
        closeDisabled={saving}
        footer={(
          <>
            <button type="button" onClick={() => setTarget(null)} disabled={saving} className="px-4 py-2 rounded-xl border border-gray-200 text-sm">Đóng</button>
            <button type="button" onClick={submitChange} disabled={saving}
              className={`px-4 py-2 rounded-xl text-white text-sm font-medium inline-flex items-center gap-2 disabled:opacity-60 ${target?.code === 'cancelled' ? 'bg-red-600 hover:bg-red-700' : 'bg-primary-600 hover:bg-primary-700'}`}>
              {saving && <Loader2 className="w-4 h-4 animate-spin" />} Xác nhận
            </button>
          </>
        )}
      >
        {target?.code === 'confirmed' && (
          <p className="text-sm text-sky-800 bg-sky-50 rounded-xl px-3 py-2 mb-3">Xác nhận đơn sẽ trừ tồn kho tại kho tổng.</p>
        )}
        {target?.code === 'completed' && invoice?.paymentMethod === 'cod' && (
          <p className="text-sm text-sky-800 bg-sky-50 rounded-xl px-3 py-2 mb-3">Đơn COD sẽ được ghi nhận là đã thanh toán.</p>
        )}
        <label htmlFor="invoiceStatusNote" className="block text-sm text-gray-600 mb-2">
          {target?.code === 'cancelled' ? 'Lý do hủy *' : 'Ghi chú (không bắt buộc)'}
        </label>
        <textarea id="invoiceStatusNote" rows={3} maxLength={500} value={note}
          onChange={(event) => { setNote(event.target.value); setNoteError(''); }} className="input-field resize-y" />
        {noteError && <p className="text-xs text-red-600 mt-1">{noteError}</p>}
      </Modal>
    </div>
  );
};

/** /admin/invoices — invoice list with filters (API contract 14) and the status workflow drawer. */
const Invoices = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const status = searchParams.get('status') || '';
  const payment = searchParams.get('payment') || '';
  const keyword = searchParams.get('q') || '';
  const phone = searchParams.get('phone') || '';
  const fromDate = searchParams.get('from') || '';
  const toDate = searchParams.get('to') || '';
  const page = Math.max(0, Number(searchParams.get('page')) || 0);
  const selectedId = searchParams.get('id');

  const [keywordInput, setKeywordInput] = useState(keyword);
  const [phoneInput, setPhoneInput] = useState(phone);
  const [list, setList] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const requestCounter = useRef(0);

  const updateQuery = useCallback((changes, { keepPage = false, replace = false } = {}) => {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      Object.entries(changes).forEach(([key, value]) => {
        if (value === undefined || value === null || value === '') next.delete(key);
        else next.set(key, String(value));
      });
      if (!keepPage) next.delete('page');
      return next;
    }, { replace });
  }, [setSearchParams]);

  // Text filters reach the URL 400 ms after the last key stroke.
  useEffect(() => {
    if (keywordInput.trim() === keyword && phoneInput.trim() === phone) return undefined;
    const timer = setTimeout(() => updateQuery({ q: keywordInput.trim(), phone: phoneInput.trim() }, { replace: true }), 400);
    return () => clearTimeout(timer);
  }, [keywordInput, phoneInput, keyword, phone, updateQuery]);

  const load = useCallback(async ({ silent = false } = {}) => {
    const requestId = ++requestCounter.current;
    if (!silent) setLoading(true);
    setError(null);
    try {
      const result = await adminInvoiceApi.getInvoices({
        keyword, customerPhone: phone, invoiceStatus: status, paymentStatus: payment, fromDate, toDate, page, size: PAGE_SIZE,
      });
      if (requestId === requestCounter.current) setList(result);
    } catch (err) {
      if (requestId === requestCounter.current) setError(err);
    } finally {
      if (requestId === requestCounter.current) setLoading(false);
    }
  }, [keyword, phone, status, payment, fromDate, toDate, page]);

  useEffect(() => {
    load();
  }, [load]);

  const closeDrawer = useCallback(() => updateQuery({ id: '' }, { keepPage: true }), [updateQuery]);
  const refreshSilently = useCallback(() => load({ silent: true }), [load]);

  const resetFilters = () => {
    setKeywordInput('');
    setPhoneInput('');
    setSearchParams({});
  };

  const hasFilters = status || payment || keyword || phone || fromDate || toDate;
  const items = list?.items || [];

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-gray-900">Quản lý đơn hàng</h2>
        <p className="text-sm text-gray-500 mt-1">Xác nhận, xử lý, giao hàng và hủy đơn. Mỗi lần chuyển trạng thái đều được ghi lịch sử và báo cho khách.</p>
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 p-4 space-y-3">
        <div className="flex gap-2 overflow-x-auto pb-1">
          {['', ...STATUS_FILTERS].map((code) => (
            <button key={code || 'all'} type="button" onClick={() => updateQuery({ status: code })}
              className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap ${status === code ? 'bg-primary-600 text-white' : 'bg-gray-50 text-gray-600 hover:bg-gray-100'}`}>
              {code ? INVOICE_STATUS[code].label : 'Tất cả'}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3 text-sm">
          <div className="relative xl:col-span-2">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input type="search" value={keywordInput} onChange={(event) => setKeywordInput(event.target.value)} placeholder="Mã đơn hàng"
              aria-label="Tìm theo mã đơn" className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-200" />
          </div>
          <input type="search" value={phoneInput} onChange={(event) => setPhoneInput(event.target.value)} placeholder="Số điện thoại"
            aria-label="Tìm theo số điện thoại" className="w-full px-3 py-2 bg-gray-50 border border-gray-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-200" />
          <select value={payment} onChange={(event) => updateQuery({ payment: event.target.value })} aria-label="Trạng thái thanh toán"
            className="px-3 py-2 bg-white border border-gray-200 rounded-xl">
            <option value="">Mọi trạng thái thanh toán</option>
            {Object.entries(PAYMENT_STATUS).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
          </select>
          <div className="flex items-center gap-2">
            <input type="date" value={fromDate} max={toDate || undefined} onChange={(event) => updateQuery({ from: event.target.value })}
              aria-label="Từ ngày" className="flex-1 min-w-0 px-2 py-2 border border-gray-200 rounded-xl" />
            <input type="date" value={toDate} min={fromDate || undefined} onChange={(event) => updateQuery({ to: event.target.value })}
              aria-label="Đến ngày" className="flex-1 min-w-0 px-2 py-2 border border-gray-200 rounded-xl" />
          </div>
        </div>
        {hasFilters && (
          <button type="button" onClick={resetFilters} className="inline-flex items-center gap-1 text-xs text-gray-500 hover:text-primary-600">
            <RotateCcw className="w-3.5 h-3.5" /> Xóa bộ lọc
          </button>
        )}
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
        {loading && !list ? <Loading text="Đang tải đơn hàng..." /> : error ? (
          <div className="p-4"><ErrorState title="Không tải được đơn hàng" message={error.message} onRetry={() => load()} /></div>
        ) : items.length === 0 ? (
          <p className="text-sm text-gray-500 text-center py-16">Không có đơn hàng nào{hasFilters ? ' khớp bộ lọc' : ''}.</p>
        ) : (
          <div className={`overflow-x-auto ${loading ? 'opacity-60' : ''}`}>
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-500 text-left">
                <tr>
                  <th className="px-4 py-3 font-medium">Mã đơn</th>
                  <th className="px-4 py-3 font-medium">Khách hàng</th>
                  <th className="px-4 py-3 font-medium text-right">Tổng tiền</th>
                  <th className="px-4 py-3 font-medium">Trạng thái</th>
                  <th className="px-4 py-3 font-medium">Thanh toán</th>
                  <th className="px-4 py-3 font-medium">Ngày tạo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {items.map((row) => (
                  <tr key={row.invoiceId} onClick={() => updateQuery({ id: row.invoiceId }, { keepPage: true })}
                    className={`cursor-pointer hover:bg-gray-50 ${String(row.invoiceId) === selectedId ? 'bg-primary-50/60' : ''}`}>
                    <td className="px-4 py-3">
                      <button type="button" className="font-mono font-semibold text-gray-900 hover:text-primary-600"
                        onClick={(event) => { event.stopPropagation(); updateQuery({ id: row.invoiceId }, { keepPage: true }); }}>
                        {row.invoiceCode}
                      </button>
                      <p className="text-[11px] text-gray-400">
                        {CHANNEL_LABELS[row.invoiceChannel] || row.invoiceChannel} · {row.itemCount} SP
                        {row.hasCustomItems && <span className="ml-1 text-primary-600 font-semibold">· Custom</span>}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-gray-900">{row.customerName || 'Khách lẻ'}</p>
                      <p className="text-xs text-gray-500">{row.customerPhone}</p>
                    </td>
                    <td className="px-4 py-3 text-right"><MoneyText value={row.grandTotal} className="font-semibold text-gray-900" /></td>
                    <td className="px-4 py-3"><StatusBadge status={row.invoiceStatus} label={row.invoiceStatusLabel} /></td>
                    <td className="px-4 py-3 text-xs text-gray-600">{PAYMENT_STATUS[row.paymentStatus] || row.paymentStatus}</td>
                    <td className="px-4 py-3 text-xs text-gray-500 whitespace-nowrap">{formatDateTime(row.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {list && (
          <AdminPagination page={list.page} pageSize={list.size} totalItems={list.totalItems} totalPages={list.totalPages}
            onPageChange={(next) => updateQuery({ page: next || '' }, { keepPage: true })} itemLabel="đơn hàng" />
        )}
      </div>

      {selectedId && <InvoiceDrawer key={selectedId} invoiceId={selectedId} onClose={closeDrawer} onChanged={refreshSilently} />}
    </div>
  );
};

export default Invoices;
