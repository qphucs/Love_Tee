import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { RotateCcw, Search } from 'lucide-react';
import AdminPagination from '../admin/AdminPagination';
import Loading from '../shared/Loading';
import ErrorState from '../shared/ErrorState';
import MoneyText from '../shared/MoneyText';
import InvoiceDrawer, { StatusBadge } from './InvoiceDrawer';
import { INVOICE_STATUS, PAYMENT_STATUS } from '../../utils/invoiceStatus';
import { formatDateTime } from '../../utils/formatDate';
import { CHANNEL_LABELS } from './invoiceLabels';

const PAGE_SIZE = 20;
const STATUS_FILTERS = ['pending', 'confirmed', 'processing', 'shipping', 'completed', 'cancelled', 'refunded'];

/**
 * Invoice list with filters (channel, status, payment, dates, code, phone), pagination in the URL and the detail
 * drawer. `api` decides the scope: /admin/invoices (everything) or /staff/invoices (online + own store POS).
 * `stores`: admin only, adds a store filter for POS invoices.
 */
const InvoiceBoard = ({ api, title, description, showCustomLinks = false, stores = null }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const status = searchParams.get('status') || '';
  const channel = searchParams.get('channel') || '';
  const storeId = searchParams.get('store') || '';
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
      const result = await api.getInvoices({
        keyword, customerPhone: phone, invoiceStatus: status, paymentStatus: payment, invoiceChannel: channel,
        storeId: storeId || undefined, fromDate, toDate, page, size: PAGE_SIZE,
      });
      if (requestId === requestCounter.current) setList(result);
    } catch (err) {
      if (requestId === requestCounter.current) setError(err);
    } finally {
      if (requestId === requestCounter.current) setLoading(false);
    }
  }, [api, keyword, phone, status, payment, channel, storeId, fromDate, toDate, page]);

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

  const hasFilters = status || channel || storeId || payment || keyword || phone || fromDate || toDate;
  const items = list?.items || [];

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-gray-900">{title}</h2>
        <p className="text-sm text-gray-500 mt-1">{description}</p>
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
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-6 gap-3 text-sm">
          <div className="relative xl:col-span-2">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input type="search" value={keywordInput} onChange={(event) => setKeywordInput(event.target.value)} placeholder="Mã hóa đơn"
              aria-label="Tìm theo mã hóa đơn" className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-200" />
          </div>
          <input type="search" value={phoneInput} onChange={(event) => setPhoneInput(event.target.value)} placeholder="SĐT khách"
            aria-label="Tìm theo số điện thoại" className="w-full px-3 py-2 bg-gray-50 border border-gray-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-200" />
          <select value={channel} onChange={(event) => updateQuery({ channel: event.target.value, store: '' })} aria-label="Kênh bán"
            className="px-3 py-2 bg-white border border-gray-200 rounded-xl">
            <option value="">Mọi kênh</option>
            <option value="online">Online</option>
            <option value="pos">Tại quầy</option>
          </select>
          {stores ? (
            <select value={storeId} onChange={(event) => updateQuery({ store: event.target.value })} aria-label="Cửa hàng"
              className="px-3 py-2 bg-white border border-gray-200 rounded-xl">
              <option value="">Mọi cửa hàng</option>
              {stores.map((store) => <option key={store.storeId} value={store.storeId}>{store.storeName}</option>)}
            </select>
          ) : (
            <select value={payment} onChange={(event) => updateQuery({ payment: event.target.value })} aria-label="Trạng thái thanh toán"
              className="px-3 py-2 bg-white border border-gray-200 rounded-xl">
              <option value="">Mọi thanh toán</option>
              {Object.entries(PAYMENT_STATUS).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
            </select>
          )}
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
        {loading && !list ? <Loading text="Đang tải hóa đơn..." /> : error ? (
          <div className="p-4"><ErrorState title="Không tải được hóa đơn" message={error.message} onRetry={() => load()} /></div>
        ) : items.length === 0 ? (
          <p className="text-sm text-gray-500 text-center py-16">Không có hóa đơn nào{hasFilters ? ' khớp bộ lọc' : ''}.</p>
        ) : (
          <div className={`overflow-x-auto ${loading ? 'opacity-60' : ''}`}>
            <table className="w-full text-sm min-w-[720px]">
              <thead className="bg-gray-50 text-gray-500 text-left">
                <tr>
                  <th className="px-4 py-3 font-medium">Mã hóa đơn</th>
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
                        {CHANNEL_LABELS[row.invoiceChannel] || row.invoiceChannel}{row.storeName ? ` · ${row.storeName}` : ''} · {row.itemCount} SP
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
            onPageChange={(next) => updateQuery({ page: next || '' }, { keepPage: true })} itemLabel="hóa đơn" />
        )}
      </div>

      {selectedId && (
        <InvoiceDrawer key={selectedId} api={api} invoiceId={selectedId} onClose={closeDrawer} onChanged={refreshSilently}
          showCustomLinks={showCustomLinks} />
      )}
    </div>
  );
};

export default InvoiceBoard;
