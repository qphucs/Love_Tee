import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Eye, ReceiptText, RotateCcw } from 'lucide-react';
import Pagination from '../shared/Pagination';
import SearchBox from '../shared/SearchBox';
import Highlight from '../shared/Highlight';
import NoResults from '../shared/NoResults';
import useListQuery from '../../hooks/useListQuery';
import useWideScreen from '../../hooks/useWideScreen';
import Loading from '../shared/Loading';
import ErrorState from '../shared/ErrorState';
import MoneyText from '../shared/MoneyText';
import InvoiceDrawer, { StatusBadge } from './InvoiceDrawer';
import { INVOICE_STATUS, PAYMENT_STATUS } from '../../utils/invoiceStatus';
import { CHANNEL_LABELS } from './invoiceLabels';
import { CellStack, MobileCard } from '../ui';
import formatCurrency from '../../utils/formatCurrency';
import { formatDate, formatDateTime } from '../../utils/formatDate';

const PAGE_SIZE = 20;
const LIVE_REFRESH_MS = 10_000;
const STATUS_FILTERS = ['pending', 'confirmed', 'shipping', 'completed', 'cancelled', 'refunded'];
// A counter sale is completed and paid when it is made: only these statuses can exist, and payment is not a filter.
const POS_STATUS_FILTERS = ['completed', 'refunded'];
// "Đã hoàn tiền" is already a status tab, so the payment filter leaves it out.
// Small line under the total: was the money collected (the list does not carry the payment method)
const COLLECTED = { paid: 'Đã thu', unpaid: 'Chưa thu', partial: 'Thu một phần', refunded: 'Đã hoàn tiền' };
const COLLECTED_TONE = { paid: 'text-green-700', unpaid: 'text-red-600', partial: 'text-amber-700', refunded: 'text-warm-500' };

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

const InvoiceBoard = ({ api, title, description, showCustomLinks = false, isDetailsView = false, defaultChannel = '' }) => {
  const FILTERS = filtersFor(defaultChannel);
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedId = searchParams.get('id');
  const wide = useWideScreen();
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

  // Details view: the side panel always shows an invoice, so open the first one when none is selected.
  useEffect(() => {
    if (isDetailsView && !selectedId && items.length > 0) {
      selectInvoice(items[0].invoiceId);
    }
  }, [isDetailsView, selectedId, items, selectInvoice]);

  return (
    <div className="list-page space-y-5">
      <div>
        <h2 className="text-xl font-bold text-gray-900">{title}</h2>
        <p className="text-sm text-gray-500 mt-1">{description}</p>
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <SearchBox {...invoiceList.search} className="flex-1 min-w-[220px]" placeholder="Tìm mã đơn, tên khách, SĐT…" ariaLabel="Tìm hoá đơn" />
          <select value={status} onChange={(event) => setParams({ status: event.target.value })} aria-label="Trạng thái hóa đơn"
            className="px-3 py-2 bg-white border border-gray-200 rounded-xl">
            <option value="">Mọi trạng thái</option>
            {statusFilters.map((code) => <option key={code} value={code}>{INVOICE_STATUS[code].label}</option>)}
          </select>
          <select value={channel} onChange={(event) => changeChannel(event.target.value)} aria-label="Kênh bán"
            className="px-3 py-2 bg-white border border-gray-200 rounded-xl">
            <option value="">Mọi kênh</option>
            <option value="online">Online</option>
            <option value="pos">Tại quầy</option>
          </select>
          {!isPos && (
            <select value={payment} onChange={(event) => setParams({ payment: event.target.value })} aria-label="Trạng thái thanh toán"
              className="px-3 py-2 bg-white border border-gray-200 rounded-xl">
              <option value="">Mọi thanh toán</option>
              {PAYMENT_FILTERS.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
            </select>
          )}
          <div className="flex items-center gap-2">
            <input type="date" value={fromDate} max={toDate || undefined} onChange={(event) => setParams({ from: event.target.value })}
              aria-label="Từ ngày" className="w-[9.5rem] px-2 py-2 border border-gray-200 rounded-xl" />
            <input type="date" value={toDate} min={fromDate || undefined} onChange={(event) => setParams({ to: event.target.value })}
              aria-label="Đến ngày" className="w-[9.5rem] px-2 py-2 border border-gray-200 rounded-xl" />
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

      <div className={`list-body ${isDetailsView && selectedId && wide ? 'grid grid-rows-[minmax(0,1fr)] grid-cols-[minmax(0,1fr)_minmax(440px,36rem)] gap-5 items-start' : ''}`}>
      <div className="list-card self-stretch bg-white rounded-2xl border border-gray-100 overflow-hidden min-w-0">
        {loading && !list ? <Loading text="Đang tải hóa đơn..." /> : error ? (
          <div className="p-4"><ErrorState title="Không tải được hóa đơn" message={error.message} onRetry={() => load()} /></div>
        ) : items.length === 0 ? (
          <NoResults keyword={keyword} emptyText={`Không có hóa đơn nào${hasFilters ? ' khớp bộ lọc' : ''}`} icon={ReceiptText} onClear={invoiceList.search.onClear} />
        ) : (
          <div className={`list-fill ${loading ? 'opacity-60' : ''}`}>
            {/* phones: one card per invoice */}
            <ul className="md:hidden space-y-2 p-3 bg-warm-50/60">
              {items.map((row) => (
                <li key={row.invoiceId}>
                  <MobileCard active={String(row.invoiceId) === selectedId} onClick={() => selectInvoice(row.invoiceId)}
                    code={<Highlight text={row.invoiceCode} keyword={keyword} />}
                    status={<StatusBadge status={row.invoiceStatus} label={row.invoiceStatusLabel} />}
                    title={row.customerName || 'Khách lẻ'}
                    subtitle={[CHANNEL_LABELS[row.invoiceChannel], formatDateTime(row.createdAt, { seconds: false })].filter(Boolean).join(' · ')}
                    amount={formatCurrency(Number(row.grandTotal) || 0)} />
                </li>
              ))}
            </ul>
            <div className="list-scroll hidden md:block overflow-x-auto">
            <table className="w-full text-sm table-fixed min-w-[820px]">
              <colgroup>
                <col className="w-[5%]" /><col className="w-[22%]" /><col className="w-[21%]" /><col className="w-[16%]" /><col className="w-[15%]" /><col className="w-[11%]" /><col className="w-[10%]" />
              </colgroup>
              <thead className="bg-gray-50 text-gray-500 text-left">
                <tr>
                  <th className="px-4 py-3 font-medium text-center">STT</th>
                  <th className="px-4 py-3 font-medium">Mã đơn</th>
                  <th className="px-4 py-3 font-medium">Khách hàng</th>
                  <th className="px-4 py-3 font-medium text-right">Tổng tiền</th>
                  <th className="px-4 py-3 font-medium">Trạng thái</th>
                  <th className="px-4 py-3 font-medium">Ngày tạo</th>
                  <th className="px-4 py-3 font-medium text-right">Chức năng</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {items.map((row, index) => {
                  const open = String(row.invoiceId) === selectedId;
                  const time = formatDateTime(row.createdAt, { seconds: false }).split(' ')[1];
                  return (
                    <tr key={row.invoiceId} onClick={() => selectInvoice(row.invoiceId)}
                      className={`cursor-pointer ${open ? 'bg-primary-50' : 'hover:bg-gray-50'}`}>
                      <td className="px-4 py-3 text-center tabular-nums text-warm-500">{list.page * list.size + index + 1}</td>
                      <td className="px-4 py-3">
                        <CellStack
                          primary={(
                            <span className="font-mono font-semibold">
                              <Highlight text={row.invoiceCode} keyword={keyword} />
                              {freshIds.has(row.invoiceId) && (
                                <span className="ml-1.5 align-middle font-sans text-[10px] font-bold text-white bg-primary-600 rounded px-1.5 py-0.5">Mới</span>
                              )}
                            </span>
                          )}
                          secondary={[CHANNEL_LABELS[row.invoiceChannel] || row.invoiceChannel, `${row.itemCount ?? 0} SP`, row.hasCustomItems && 'Custom']
                            .filter(Boolean).join(' · ')} />
                      </td>
                      <td className="px-4 py-3">
                        <CellStack
                          primary={row.customerName ? <Highlight text={row.customerName} keyword={keyword} /> : 'Khách lẻ'}
                          secondary={row.customerPhone ? <Highlight text={row.customerPhone} keyword={keyword} /> : '—'} />
                      </td>
                      <td className="px-4 py-3">
                        <CellStack align="right"
                          primary={<MoneyText value={row.grandTotal} className="font-semibold" />}
                          secondary={<span className={COLLECTED_TONE[row.paymentStatus] || ''}>{COLLECTED[row.paymentStatus] || PAYMENT_STATUS[row.paymentStatus] || '—'}</span>} />
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={row.invoiceStatus} label={row.invoiceStatusLabel} />
                        {Number(row.returnedAmount) > 0 && (
                          <span title={`Khách đã trả ${formatCurrency(row.returnedAmount)}`}
                            className="block mt-1 w-fit text-[11px] font-semibold rounded-full bg-amber-50 text-amber-700 px-2 py-0.5 whitespace-nowrap">
                            {Number(row.returnedAmount) >= Number(row.grandTotal) ? 'Đã trả hết' : 'Đã trả 1 phần'}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3"><CellStack primary={formatDate(row.createdAt)} secondary={time} /></td>
                      <td className="px-4 py-3 text-right">
                        <button type="button" aria-label={`Chi tiết ${row.invoiceCode}`}
                          onClick={(event) => { event.stopPropagation(); selectInvoice(row.invoiceId); }}
                          className="inline-flex items-center gap-1 whitespace-nowrap px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs font-medium text-gray-700 hover:border-primary-300 hover:text-primary-600">
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" /> Chi tiết
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
          </div>
        )}
        {list && (
          <Pagination page={list.page} size={list.size} totalItems={list.totalItems} totalPages={list.totalPages}
            onPageChange={setPage} onSizeChange={setSize} />
        )}
      </div>

      {selectedId && (
        // the list opens a small window over the page; the details view keeps the detail panel beside the list
        <InvoiceDrawer key={selectedId} api={api} invoiceId={selectedId} onClose={closeDrawer} onChanged={load}
          showCustomLinks={showCustomLinks} inline={isDetailsView && wide} modal={!isDetailsView} />
      )}
      </div>
    </div>
  );
};

export default InvoiceBoard;
