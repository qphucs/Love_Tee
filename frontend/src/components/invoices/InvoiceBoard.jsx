import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ReceiptText, RotateCcw } from 'lucide-react';
import Pagination from '../shared/Pagination';
import SearchBox from '../shared/SearchBox';
import Highlight from '../shared/Highlight';
import NoResults from '../shared/NoResults';
import useListQuery from '../../hooks/useListQuery';
import Loading from '../shared/Loading';
import ErrorState from '../shared/ErrorState';
import MoneyText from '../shared/MoneyText';
import InvoiceDrawer, { StatusBadge } from './InvoiceDrawer';
import { INVOICE_STATUS, PAYMENT_STATUS } from '../../utils/invoiceStatus';
import { CHANNEL_LABELS } from './invoiceLabels';

const PAGE_SIZE = 20;
const LIVE_REFRESH_MS = 10_000;
const STATUS_FILTERS = ['pending', 'confirmed', 'processing', 'shipping', 'completed', 'cancelled', 'refunded'];
// A counter sale is completed and paid when it is made: only these statuses can exist, and payment is not a filter.
const POS_STATUS_FILTERS = ['completed', 'refunded'];
// "Đã hoàn tiền" is already a status tab, so the payment filter leaves it out.
// Background of the payment cell: paid = green, unpaid = red (part paid / refunded are told apart too)
const PAYMENT_BADGE = {
  paid: 'bg-green-100 text-green-700',
  unpaid: 'bg-red-100 text-red-700',
  partial: 'bg-amber-100 text-amber-700',
  refunded: 'bg-gray-100 text-gray-600',
};

const PAYMENT_FILTERS = Object.entries(PAYMENT_STATUS).filter(([code]) => code !== 'refunded');
// defaultChannel: '' = both channels together (admin, told apart by the "Kênh" column), 'pos' = the counter sales
// first (staff). dateBy: '' = from / to on the order date; 'completed' = on the completion date
// (link from a revenue chart bar).
const filtersFor = (defaultChannel) => ({ status: '', channel: defaultChannel, payment: '', from: '', to: '', dateBy: '' });

/**
 * Invoice list: one search box (code, buyer / receiver name or phone, customer code) AND the status tabs, channel,
 * payment and dates; everything in the URL, with the detail drawer. Staff and admin see every online order and counter
 * invoice of the one shop; only the admin refunds (the backend offers the button).
 */
/** True from 1280px: the detail of an invoice then sits beside the list; narrower screens keep the drawer over the page. */
const useWideScreen = () => {
  const query = '(min-width: 1280px)';
  const [wide, setWide] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setWide(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return wide;
};

const InvoiceBoard = ({ api, title, description, showCustomLinks = false, isDetailsView = false, defaultChannel = '' }) => {
  const FILTERS = filtersFor(defaultChannel);
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedId = searchParams.get('id');
  const wide = useWideScreen();
  // Quản lý hóa đơn: the chosen invoice replaces the list ("Quay lại danh sách" brings it back); the details page keeps both
  const replaceList = Boolean(selectedId) && !isDetailsView;
  const invoiceList = useListQuery({
    defaults: FILTERS,
    defaultSize: PAGE_SIZE,
    fetcher: ({ keyword: listKeyword, status: listStatus, payment: listPayment, channel: listChannel, from, to, dateBy: listDateBy, page, size }, options) =>
      api.getInvoices({
        keyword: listKeyword, status: listStatus, paymentStatus: listPayment, channel: listChannel,
        fromDate: from, toDate: to, dateBy: listDateBy || undefined, page, size,
      }, options),
  });
  const { params, setParams, setPage, setSize, result: list, loading, error, keyword, reload, refresh } = invoiceList;

  // Live list: while the page is shown it is fetched again every 10 s (and when the window gets the focus back), so a
  // sale at the counter or a new online order appears by itself; invoices that were not there before are marked "Mới".
  useEffect(() => {
    const tick = () => { if (document.visibilityState === 'visible') refresh(); };
    const timer = setInterval(tick, LIVE_REFRESH_MS);
    window.addEventListener('focus', tick);
    return () => { clearInterval(timer); window.removeEventListener('focus', tick); };
  }, [refresh]);
  const seenIds = useRef(null);
  const [freshIds, setFreshIds] = useState(() => new Set());
  const listIds = (list?.items || []).map((row) => row.invoiceId).join(',');
  // another filter / page is another list: what it shows first is not "new"
  const listQuery = JSON.stringify([params, keyword, list?.page]);
  const seenQuery = useRef(listQuery);
  useEffect(() => {
    const ids = listIds ? listIds.split(',').map(Number) : [];
    if (seenQuery.current !== listQuery) {
      seenQuery.current = listQuery;
      seenIds.current = null;
    }
    if (seenIds.current === null) {
      seenIds.current = new Set(ids); // first load: nothing is "new"
      return;
    }
    const arrived = ids.filter((id) => !seenIds.current.has(id));
    ids.forEach((id) => seenIds.current.add(id));
    if (arrived.length) setFreshIds((current) => new Set([...current, ...arrived]));
  }, [listIds, listQuery]);
  const { status, channel, payment, from: fromDate, to: toDate, dateBy } = params;
  const byCompletion = dateBy === 'completed';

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

  const isPos = channel === 'pos';
  const statusFilters = isPos ? POS_STATUS_FILTERS : STATUS_FILTERS;
  /** Switching to the counter drops the filters a counter sale cannot match (online-only statuses, payment). */
  const changeChannel = (next) => setParams(next === 'pos'
    ? { channel: next, payment: '', status: POS_STATUS_FILTERS.includes(status) ? status : '' }
    : { channel: next });

  const hasFilters = status || channel !== defaultChannel || payment || keyword || fromDate || toDate || dateBy;
  const items = list?.items || [];

  // If in details view and no invoice selected yet, open the latest/first invoice
  useEffect(() => {
    if (isDetailsView && !selectedId && items.length > 0) {
      selectInvoice(items[0].invoiceId);
    }
  }, [isDetailsView, selectedId, items, selectInvoice]);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-gray-900">{title}</h2>
        <p className="text-sm text-gray-500 mt-1">{description}</p>
      </div>

      {replaceList ? (
        <InvoiceDrawer key={selectedId} api={api} invoiceId={selectedId} onClose={closeDrawer} onChanged={load}
          showCustomLinks={showCustomLinks} inline page />
      ) : (
      <>
      <div className="bg-white rounded-2xl border border-gray-100 p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-8 gap-3 text-sm">
          <SearchBox {...invoiceList.search} className="md:col-span-2 xl:col-span-2" placeholder="Tìm theo mã đơn, tên khách, SĐT, mã khách…" ariaLabel="Tìm hoá đơn" />
          <select value={status} onChange={(event) => setParams({ status: event.target.value })} aria-label="Trạng thái hóa đơn"
            className="xl:col-span-2 px-3 py-2 bg-white border border-gray-200 rounded-xl">
            <option value="">Trạng thái: Tất cả</option>
            {statusFilters.map((code) => <option key={code} value={code}>{INVOICE_STATUS[code].label}</option>)}
          </select>
          <select value={channel} onChange={(event) => changeChannel(event.target.value)} aria-label="Kênh bán"
            className="px-3 py-2 bg-white border border-gray-200 rounded-xl">
            <option value="">Kênh: Tất cả</option>
            <option value="online">Online</option>
            <option value="pos">Tại quầy</option>
          </select>
          {!isPos && (
            <select value={payment} onChange={(event) => setParams({ payment: event.target.value })} aria-label="Trạng thái thanh toán"
              className="px-3 py-2 bg-white border border-gray-200 rounded-xl">
              <option value="">Thanh toán: Tất cả</option>
              {PAYMENT_FILTERS.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
            </select>
          )}
          <div className="flex items-center gap-2 md:col-span-2 xl:col-span-2">
            <input type="date" value={fromDate} max={toDate || undefined} onChange={(event) => setParams({ from: event.target.value })}
              aria-label="Từ ngày" className="flex-1 min-w-0 px-2 py-2 border border-gray-200 rounded-xl" />
            <input type="date" value={toDate} min={fromDate || undefined} onChange={(event) => setParams({ to: event.target.value })}
              aria-label="Đến ngày" className="flex-1 min-w-0 px-2 py-2 border border-gray-200 rounded-xl" />
          </div>
        </div>
        {byCompletion && (
          <p className="text-xs text-primary-700 bg-primary-50 rounded-lg px-3 py-2">
            Đang lọc theo <b>ngày hoàn thành</b> (ngày ghi nhận doanh thu), mở từ biểu đồ Doanh thu: tổng các hoá đơn bên dưới bằng cột đã bấm.
          </p>
        )}
        {hasFilters && (
          <button type="button" onClick={resetFilters} className="inline-flex items-center gap-1 text-xs text-gray-500 hover:text-primary-600">
            <RotateCcw className="w-3.5 h-3.5" /> Xóa bộ lọc
          </button>
        )}
      </div>

      <div className={selectedId && wide ? 'grid grid-cols-[minmax(0,1fr)_minmax(440px,36rem)] gap-5 items-start' : ''}>
      <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden min-w-0">
        {loading && !list ? <Loading text="Đang tải hóa đơn..." /> : error ? (
          <div className="p-4"><ErrorState title="Không tải được hóa đơn" message={error.message} onRetry={() => load()} /></div>
        ) : items.length === 0 ? (
          <NoResults keyword={keyword} emptyText={`Không có hóa đơn nào${hasFilters ? ' khớp bộ lọc' : ''}`} icon={ReceiptText} onClear={invoiceList.search.onClear} />
        ) : (
          <div className={`overflow-x-auto ${loading ? 'opacity-60' : ''}`}>
            <table className="w-full text-sm min-w-[720px]">
              <thead className="bg-gray-50 text-gray-500 text-left">
                <tr>
                  <th className="px-4 py-3 font-medium">Kênh</th>
                  <th className="px-4 py-3 font-medium">Tên khách hàng</th>
                  <th className="px-4 py-3 font-medium">Số điện thoại</th>
                  <th className="px-4 py-3 font-medium text-left align-top">Tổng tiền</th>
                  <th className="px-4 py-3 font-medium">Trạng thái</th>
                  <th className="px-4 py-3 font-medium">Thanh toán</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {items.map((row) => (
                  <tr key={row.invoiceId} onClick={() => selectInvoice(row.invoiceId)}
                    className={`cursor-pointer hover:bg-gray-50 ${String(row.invoiceId) === selectedId ? 'bg-primary-50/60' : ''}`}>
                    <td className="px-4 py-3">
                      <span className={`inline-block text-xs font-semibold rounded-full px-2.5 py-0.5 ${row.invoiceChannel === 'pos'
                        ? 'bg-amber-100 text-amber-800' : 'bg-blue-100 text-blue-700'}`}>
                        {CHANNEL_LABELS[row.invoiceChannel] || row.invoiceChannel}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-gray-900">
                        {row.customerName ? <Highlight text={row.customerName} keyword={keyword} /> : 'Khách lẻ'}
                        {freshIds.has(row.invoiceId) && (
                          <span className="ml-1.5 align-middle text-[10px] font-bold text-white bg-primary-600 rounded px-1.5 py-0.5">Mới</span>
                        )}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-gray-700"><Highlight text={row.customerPhone} keyword={keyword} /></td>
                    <td className="px-4 py-3 text-left align-top"><MoneyText value={row.grandTotal} className="font-semibold text-gray-900" /></td>
                    <td className="px-4 py-3"><StatusBadge status={row.invoiceStatus} label={row.invoiceStatusLabel} /></td>
                    <td className="px-4 py-3">
                      <span className={`inline-block whitespace-nowrap text-xs font-medium rounded-md px-2.5 py-1 ${PAYMENT_BADGE[row.paymentStatus] || 'bg-gray-100 text-gray-600'}`}>
                        {PAYMENT_STATUS[row.paymentStatus] || row.paymentStatus}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {list && (
          <Pagination page={list.page} size={list.size} totalItems={list.totalItems} totalPages={list.totalPages}
            onPageChange={setPage} onSizeChange={setSize} />
        )}
      </div>

      {selectedId && (
        <InvoiceDrawer key={selectedId} api={api} invoiceId={selectedId} onClose={closeDrawer} onChanged={load}
          showCustomLinks={showCustomLinks} inline={wide} />
      )}
      </div>
      </>
      )}
    </div>
  );
};

export default InvoiceBoard;
