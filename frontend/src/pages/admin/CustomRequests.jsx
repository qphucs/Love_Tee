import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertTriangle, ReceiptText, RotateCcw, Search } from 'lucide-react';
import { adminCustomRequestApi, customRequestApi } from '../../services/customRequestApi';
import useAuth from '../../hooks/useAuth';
import useCustomRequest from '../../hooks/useCustomRequest';
import CustomShirtPreview from '../../components/custom/CustomShirtPreview';
import CustomStatusBadge from '../../components/custom/CustomStatusBadge';
import { toPreviewItem } from '../../components/custom/previewItem';
import AdminPagination from '../../components/admin/AdminPagination';
import ConfirmDialog from '../../components/admin/ConfirmDialog';
import Notice from '../../components/admin/Notice';
import Loading from '../../components/shared/Loading';
import ErrorState from '../../components/shared/ErrorState';
import CustomRequestPanel from './custom/CustomRequestPanel';
import { ApproveModal, ReasonModal } from './custom/CustomActionModals';
import { ADMIN_TABS, PLACEMENT_VIEW, STAFF_ACTIONS } from '../../utils/customRequestConstants';
import { ROLES } from '../../utils/constants';
import { formatRelativeTime } from '../../utils/formatDate';

const PAGE_SIZE = 10;

const STAT_CARDS = [
  { key: 'submitted', label: 'Yêu cầu mới', tab: 'submitted', tone: 'text-amber-700 bg-amber-50' },
  { key: 'reviewing', label: 'Đang xem xét', tab: 'reviewing', tone: 'text-sky-700 bg-sky-50' },
  { key: 'revision_required', label: 'Chờ khách sửa', tab: 'revision_required', tone: 'text-orange-700 bg-orange-50' },
  { key: 'approvedAwaitingInvoice', label: 'Đã duyệt, chờ khách đặt', queue: 'awaiting_invoice', tone: 'text-emerald-700 bg-emerald-50' },
  { key: 'readyToPrint', label: 'Sẵn sàng in', queue: 'ready_to_print', tone: 'text-violet-700 bg-violet-50' },
  { key: 'printing', label: 'Đang in', tab: 'printing', tone: 'text-indigo-700 bg-indigo-50' },
];

const QUEUE_LABELS = { awaiting_invoice: 'Đã duyệt, chờ khách đặt hàng', ready_to_print: 'Sẵn sàng in (đơn đã xác nhận)' };

const statValue = (stats, card) => {
  if (!stats) return '—';
  if (card.queue) return stats[card.key] ?? 0;
  return stats.byStatus?.[card.key] ?? 0;
};

/** Tiny previews of the shirts of one list row (the PNG the customer saw, or a canvas redraw). */
const RowThumbs = ({ items }) => {
  const previews = useMemo(() => items.map((item) => ({ item, preview: toPreviewItem(item) })), [items]);
  return (
    <div className="flex -space-x-3 shrink-0">
      {previews.map(({ item, preview }) => (
        <CustomShirtPreview key={item.displayOrder} size="xs" color={item.color} item={preview}
          view={PLACEMENT_VIEW[item.placement] || 'front'} preferPreviewImage className="ring-2 ring-white rounded-xl" />
      ))}
    </div>
  );
};

/** /admin/custom — staff queue of custom couple T-shirt requests (6.1). */
const CustomRequests = () => {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get('tab') || 'all';
  const queue = searchParams.get('queue') || '';
  const keyword = searchParams.get('q') || '';
  const fromDate = searchParams.get('from') || '';
  const toDate = searchParams.get('to') || '';
  const page = Math.max(0, Number(searchParams.get('page')) || 0);
  const selectedId = searchParams.get('id');

  const [keywordInput, setKeywordInput] = useState(keyword);
  const [syncedKeyword, setSyncedKeyword] = useState(keyword);
  const [list, setList] = useState(null);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState(null);
  const [stats, setStats] = useState(null);
  const [quoteValidDays, setQuoteValidDays] = useState(14);
  const [notice, setNotice] = useState(null);
  const [modal, setModal] = useState(null); // APPROVE | REQUEST_REVISION | REJECT | START_PRINTING | COMPLETE
  const [modalError, setModalError] = useState('');
  const [busyAction, setBusyAction] = useState(null);
  const listRequestId = useRef(0);

  const detail = useCustomRequest(selectedId);
  const { request, setRequest, reload: reloadDetail } = detail;

  const updateQuery = useCallback((changes, { keepPage = false, replace = false } = {}) => {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      Object.entries(changes).forEach(([key, value]) => {
        if (value === undefined || value === null || value === '' || (key === 'tab' && value === 'all')) next.delete(key);
        else next.set(key, String(value));
      });
      if (!keepPage) next.delete('page');
      return next;
    }, { replace });
  }, [setSearchParams]);

  // Back/forward navigation changes q: show it in the search box.
  if (keyword !== syncedKeyword) {
    setSyncedKeyword(keyword);
    if (keywordInput.trim() !== keyword) setKeywordInput(keyword);
  }

  // Search box: the URL follows the typed keyword 400 ms after the last key stroke.
  useEffect(() => {
    if (keywordInput.trim() === keyword) return undefined;
    const timer = setTimeout(() => updateQuery({ q: keywordInput.trim() }, { replace: true }), 400);
    return () => clearTimeout(timer);
  }, [keywordInput, keyword, updateQuery]);

  const statuses = useMemo(() => (ADMIN_TABS.find((item) => item.key === tab) || ADMIN_TABS[0]).statuses, [tab]);

  const loadList = useCallback(async ({ silent = false } = {}) => {
    const requestId = ++listRequestId.current;
    if (!silent) setListLoading(true);
    setListError(null);
    try {
      const result = await adminCustomRequestApi.search({
        status: statuses, keyword, fromDate, toDate, queue, page, size: PAGE_SIZE,
      });
      if (requestId === listRequestId.current) setList(result);
    } catch (err) {
      if (requestId === listRequestId.current) setListError(err);
    } finally {
      if (requestId === listRequestId.current) setListLoading(false);
    }
  }, [statuses, keyword, fromDate, toDate, queue, page]);

  const loadStats = useCallback(async () => {
    try {
      setStats(await adminCustomRequestApi.getStats());
    } catch {
      // the cards simply keep "—" when statistics cannot be loaded
    }
  }, []);

  useEffect(() => {
    loadList();
  }, [loadList]);

  useEffect(() => {
    loadStats();
    customRequestApi.getOptions()
      .then((options) => options?.quoteValidDays && setQuoteValidDays(options.quoteValidDays))
      .catch(() => {});
  }, [loadStats]);

  const closeModal = () => {
    setModal(null);
    setModalError('');
  };

  const changeStatus = async (action, body) => {
    setBusyAction(action);
    setModalError('');
    try {
      const updated = await adminCustomRequestApi.changeStatus(request.customRequestId, body);
      setRequest(updated);
      setModal(null);
      setNotice({ type: 'success', text: `${request.requestCode}: ${updated.statusLabel}` });
      reloadDetail({ silent: true });
      loadList({ silent: true });
      loadStats();
    } catch (err) {
      const inFormModal = modal && modal !== 'START_PRINTING' && modal !== 'COMPLETE';
      if (inFormModal && err.status !== 409) {
        setModalError(err.message);
      } else {
        setModal(null);
        setNotice({ type: 'error', text: err.message });
      }
      // 409: the request changed meanwhile (another staff member, the customer, expiry) — show its current state.
      if (err.status === 409) {
        reloadDetail({ silent: true });
        loadList({ silent: true });
        loadStats();
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleAction = (action) => {
    setNotice(null);
    if (action === 'START_REVIEW') {
      changeStatus(action, { status: STAFF_ACTIONS.START_REVIEW.status });
    } else {
      setModalError('');
      setModal(action);
    }
  };

  const resetFilters = () => {
    setKeywordInput('');
    setSearchParams(selectedId ? { id: selectedId } : {});
  };

  const hasFilters = keyword || fromDate || toDate || queue || tab !== 'all';
  const canEditFees = [ROLES.ADMIN, ROLES.MANAGER].includes(user?.role);
  const items = list?.items || [];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Yêu cầu Custom áo đôi</h2>
          <p className="text-sm text-gray-500 mt-1">Duyệt mẫu, báo giá và theo dõi in ấn các yêu cầu custom của khách.</p>
        </div>
        {canEditFees && (
          <Link to="/admin/custom/fee-rules" className="inline-flex items-center gap-1.5 text-sm font-medium text-primary-600 hover:underline">
            <ReceiptText className="w-4 h-4" /> Bảng phí custom
          </Link>
        )}
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        {STAT_CARDS.map((card) => {
          const active = card.queue ? queue === card.queue : !queue && tab === card.tab;
          return (
            <button key={card.key} type="button"
              onClick={() => updateQuery(card.queue ? { queue: card.queue, tab: 'all' } : { tab: card.tab, queue: '' })}
              className={`text-left bg-white rounded-2xl p-4 border transition-colors ${active ? 'border-primary-300 ring-2 ring-primary-100' : 'border-gray-100 hover:border-gray-200'}`}>
              <p className="text-xs text-gray-500 font-medium">{card.label}</p>
              <p className={`mt-2 inline-block text-xl font-bold px-2.5 py-0.5 rounded-lg ${card.tone}`}>{statValue(stats, card)}</p>
            </button>
          );
        })}
      </div>

      <Notice notice={notice} onClose={() => setNotice(null)} />

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-5 items-start">
        <section className={`lg:col-span-2 bg-white rounded-2xl border border-gray-100 overflow-hidden ${selectedId ? 'hidden lg:block' : ''}`}>
          <div className="p-4 border-b border-gray-100 space-y-3">
            <div className="flex gap-2 overflow-x-auto pb-1">
              {ADMIN_TABS.map((item) => (
                <button key={item.key} type="button" onClick={() => updateQuery({ tab: item.key, queue: '' })}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap ${!queue && tab === item.key
                    ? 'bg-primary-600 text-white' : 'bg-gray-50 text-gray-600 hover:bg-gray-100'}`}>
                  {item.label}
                </button>
              ))}
            </div>
            <div className="relative">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input type="search" value={keywordInput} onChange={(event) => setKeywordInput(event.target.value)}
                placeholder="Mã yêu cầu, tên/SĐT khách, tên cặp đôi..." aria-label="Tìm yêu cầu custom"
                className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-200" />
            </div>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <label className="flex items-center gap-1 text-gray-500">Từ
                <input type="date" value={fromDate} max={toDate || undefined} onChange={(event) => updateQuery({ from: event.target.value })}
                  className="px-2 py-1 border border-gray-200 rounded-lg text-gray-700" />
              </label>
              <label className="flex items-center gap-1 text-gray-500">đến
                <input type="date" value={toDate} min={fromDate || undefined} onChange={(event) => updateQuery({ to: event.target.value })}
                  className="px-2 py-1 border border-gray-200 rounded-lg text-gray-700" />
              </label>
              {hasFilters && (
                <button type="button" onClick={resetFilters} className="ml-auto inline-flex items-center gap-1 text-xs text-gray-500 hover:text-primary-600">
                  <RotateCcw className="w-3.5 h-3.5" /> Xóa lọc
                </button>
              )}
            </div>
            {queue && (
              <p className="text-xs bg-primary-50 text-primary-700 rounded-lg px-3 py-1.5">Đang lọc: {QUEUE_LABELS[queue] || queue}</p>
            )}
          </div>

          {listLoading && !list ? (
            <Loading text="Đang tải yêu cầu..." />
          ) : listError ? (
            <div className="p-4"><ErrorState title="Không tải được danh sách" message={listError.message} onRetry={() => loadList()} /></div>
          ) : items.length === 0 ? (
            <p className="text-sm text-gray-500 text-center py-16 px-4">Không có yêu cầu nào{hasFilters ? ' khớp bộ lọc' : ''}.</p>
          ) : (
            <ul className={`divide-y divide-gray-50 ${listLoading ? 'opacity-60' : ''}`}>
              {items.map((row) => {
                const selected = String(row.customRequestId) === selectedId;
                return (
                  <li key={row.customRequestId}>
                    <button type="button" onClick={() => updateQuery({ id: row.customRequestId }, { keepPage: true })}
                      aria-current={selected ? 'true' : undefined}
                      className={`w-full text-left p-4 flex gap-3 transition-colors ${selected ? 'bg-primary-50/70' : 'hover:bg-gray-50'}`}>
                      <RowThumbs items={row.items} />
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-semibold text-gray-900">{row.requestCode}</span>
                          <CustomStatusBadge status={row.status} label={row.statusLabel} />
                          {row.isOverdue && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600 bg-red-50 px-2 py-0.5 rounded-full">
                              <AlertTriangle className="w-3 h-3" /> Quá 24h
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-gray-700 truncate mt-0.5">{row.customerName} · {row.customerPhone}</p>
                        <p className="text-xs text-gray-500 truncate">
                          {row.product?.productName}{row.coupleName ? ` · ${row.coupleName}` : ''}
                        </p>
                        <p className="text-[11px] text-gray-400 mt-0.5">
                          {formatRelativeTime(row.createdAt)}{row.invoiceCode ? ` · Đơn ${row.invoiceCode}` : ''}
                        </p>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {list && (
            <AdminPagination page={list.page} pageSize={list.size} totalItems={list.totalItems} totalPages={list.totalPages}
              onPageChange={(next) => updateQuery({ page: next || '' }, { keepPage: true })} itemLabel="yêu cầu" />
          )}
        </section>

        <section className={`lg:col-span-3 bg-white rounded-2xl border border-gray-100 p-5 ${selectedId ? '' : 'hidden lg:block'}`}>
          <CustomRequestPanel
            request={selectedId ? request : null}
            histories={detail.histories}
            loading={Boolean(selectedId) && detail.loading}
            error={selectedId ? detail.error : null}
            onRetry={() => reloadDetail()}
            onClose={() => updateQuery({ id: '' }, { keepPage: true })}
            onAction={handleAction}
            actionBusy={busyAction}
          />
        </section>
      </div>

      <ApproveModal open={modal === 'APPROVE'} request={request} quoteValidDays={quoteValidDays}
        saving={busyAction === 'APPROVE'} error={modalError} onCancel={closeModal}
        onConfirm={(body) => changeStatus('APPROVE', body)} />
      <ReasonModal open={modal === 'REQUEST_REVISION' || modal === 'REJECT'} request={request}
        kind={modal === 'REJECT' ? 'reject' : 'revision'} saving={busyAction === modal} error={modalError}
        onCancel={closeModal} onConfirm={(body) => changeStatus(modal, body)} />
      <ConfirmDialog
        open={modal === 'START_PRINTING' || modal === 'COMPLETE'}
        title={modal === 'COMPLETE' ? 'Hoàn thành in?' : 'Bắt đầu in?'}
        message={modal === 'COMPLETE'
          ? `Xác nhận đã in xong ${request?.requestCode || ''}. Khách sẽ nhận được thông báo.`
          : `Chuyển ${request?.requestCode || ''} sang Đang in. Khách sẽ nhận được thông báo.`}
        confirmText={modal === 'COMPLETE' ? 'Hoàn thành' : 'Bắt đầu in'}
        loading={busyAction === modal}
        onCancel={closeModal}
        onConfirm={() => changeStatus(modal, { status: STAFF_ACTIONS[modal].status })}
      />
    </div>
  );
};

export default CustomRequests;
