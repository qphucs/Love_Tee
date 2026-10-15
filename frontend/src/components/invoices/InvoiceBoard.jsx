import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ReceiptText, RotateCcw } from 'lucide-react';
import AdminPagination from '../admin/AdminPagination';
import SearchBox from '../shared/SearchBox';
import Highlight from '../shared/Highlight';
import NoResults from '../shared/NoResults';
import useListQuery from '../../hooks/useListQuery';
import Loading from '../shared/Loading';
import ErrorState from '../shared/ErrorState';
import MoneyText from '../shared/MoneyText';
import InvoiceDrawer, { StatusBadge } from './InvoiceDrawer';
import { INVOICE_STATUS, PAYMENT_STATUS } from '../../utils/invoiceStatus';
import { formatDateTime } from '../../utils/formatDate';
import { CHANNEL_LABELS } from './invoiceLabels';

const PAGE_SIZE = 20;
const STATUS_FILTERS = ['pending', 'confirmed', 'processing', 'shipping', 'completed', 'cancelled', 'refunded'];
const FILTERS = { status: '', channel: '', store: '', payment: '', from: '', to: '' };

/**
 * Invoice list: one search box (code, buyer / receiver name or phone, customer code) AND the status tabs, channel,
 * store / payment and dates; everything in the URL, with the detail drawer. `api` decides the scope: /admin/invoices (everything) or /staff/invoices (online + own store POS).
 * `stores`: admin only, adds a store filter for POS invoices.
 */
const InvoiceBoard = ({ api, title, description, showCustomLinks = false, stores = null }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedId = searchParams.get('id');
  const invoiceList = useListQuery({
    defaults: FILTERS,
    defaultSize: PAGE_SIZE,
    fetcher: ({ keyword: listKeyword, status: listStatus, payment: listPayment, channel: listChannel, store, from, to, page, size }, options) =>
      api.getInvoices({
        keyword: listKeyword, status: listStatus, paymentStatus: listPayment, channel: listChannel,
        storeId: store || undefined, fromDate: from, toDate: to, page, size,
      }, options),
  });
  const { params, setParams, setPage, result: list, loading, error, keyword, reload } = invoiceList;
  const { status, channel, store: storeId, payment, from: fromDate, to: toDate } = params;

  /** The drawer (?id=) does not change the list query. */
  const selectInvoice = useCallback((id) => {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      if (id) next.set('id', String(id)); else next.delete('id');
      return next;
    });
  }, [setSearchParams]);
  const closeDrawer = useCallback(() => selectInvoice(null), [selectInvoice]);
  const load = () => reload();

  const resetFilters = () => setParams({ ...FILTERS, keyword: '' });

  const hasFilters = status || channel || storeId || payment || keyword || fromDate || toDate;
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
            <button key={code || 'all'} type="button" onClick={() => setParams({ status: code })}
              className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap ${status === code ? 'bg-primary-600 text-white' : 'bg-gray-50 text-gray-600 hover:bg-gray-100'}`}>
              {code ? INVOICE_STATUS[code].label : 'Tất cả'}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-6 gap-3 text-sm">
          <SearchBox {...invoiceList.search} className="md:col-span-2 xl:col-span-3" placeholder="Tìm theo mã đơn, tên khách, SĐT, mã khách…" ariaLabel="Tìm hoá đơn" />
          <select value={channel} onChange={(event) => setParams({ channel: event.target.value, store: '' })} aria-label="Kênh bán"
            className="px-3 py-2 bg-white border border-gray-200 rounded-xl">
            <option value="">Mọi kênh</option>
            <option value="online">Online</option>
            <option value="pos">Tại quầy</option>
          </select>
          {stores ? (
            <select value={storeId} onChange={(event) => setParams({ store: event.target.value })} aria-label="Cửa hàng"
              className="px-3 py-2 bg-white border border-gray-200 rounded-xl">
              <option value="">Mọi cửa hàng</option>
              {stores.map((store) => <option key={store.storeId} value={store.storeId}>{store.storeName}</option>)}
            </select>
          ) : (
            <select value={payment} onChange={(event) => setParams({ payment: event.target.value })} aria-label="Trạng thái thanh toán"
              className="px-3 py-2 bg-white border border-gray-200 rounded-xl">
              <option value="">Mọi thanh toán</option>
              {Object.entries(PAYMENT_STATUS).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
            </select>
          )}
          <div className="flex items-center gap-2 md:col-span-2 xl:col-span-1">
            <input type="date" value={fromDate} max={toDate || undefined} onChange={(event) => setParams({ from: event.target.value })}
              aria-label="Từ ngày" className="flex-1 min-w-0 px-2 py-2 border border-gray-200 rounded-xl" />
            <input type="date" value={toDate} min={fromDate || undefined} onChange={(event) => setParams({ to: event.target.value })}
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
          <NoResults keyword={keyword} emptyText={`Không có hóa đơn nào${hasFilters ? ' khớp bộ lọc' : ''}`} icon={ReceiptText} onClear={invoiceList.search.onClear} />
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
                  <tr key={row.invoiceId} onClick={() => selectInvoice(row.invoiceId)}
                    className={`cursor-pointer hover:bg-gray-50 ${String(row.invoiceId) === selectedId ? 'bg-primary-50/60' : ''}`}>
                    <td className="px-4 py-3">
                      <button type="button" className="font-mono font-semibold text-gray-900 hover:text-primary-600"
                        onClick={(event) => { event.stopPropagation(); selectInvoice(row.invoiceId); }}>
                        <Highlight text={row.invoiceCode} keyword={keyword} />
                      </button>
                      <p className="text-[11px] text-gray-400">
                        {CHANNEL_LABELS[row.invoiceChannel] || row.invoiceChannel}{row.storeName ? ` · ${row.storeName}` : ''} · {row.itemCount} SP
                        {row.hasCustomItems && <span className="ml-1 text-primary-600 font-semibold">· Custom</span>}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-gray-900">{row.customerName ? <Highlight text={row.customerName} keyword={keyword} /> : 'Khách lẻ'}</p>
                      <p className="text-xs text-gray-500"><Highlight text={row.customerPhone} keyword={keyword} />{row.customerCode ? <> · <Highlight text={row.customerCode} keyword={keyword} /></> : null}</p>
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
            onPageChange={setPage} itemLabel="hóa đơn" />
        )}
      </div>

      {selectedId && (
        <InvoiceDrawer key={selectedId} api={api} invoiceId={selectedId} onClose={closeDrawer} onChanged={load}
          showCustomLinks={showCustomLinks} />
      )}
    </div>
  );
};

export default InvoiceBoard;
