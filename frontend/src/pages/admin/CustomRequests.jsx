import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertTriangle, ClipboardList, ReceiptText, RotateCcw } from 'lucide-react';
import { adminCustomRequestApi, customRequestApi } from '../../services/customRequestApi';
import useAuth from '../../hooks/useAuth';
import useCustomRequest from '../../hooks/useCustomRequest';
import CustomShirtPreview from '../../components/custom/CustomShirtPreview';
import CustomStatusBadge from '../../components/custom/CustomStatusBadge';
import { toPreviewItem } from '../../components/custom/previewItem';
import AdminPagination from '../../components/admin/AdminPagination';
import SearchBox from '../../components/shared/SearchBox';
import Highlight from '../../components/shared/Highlight';
import NoResults from '../../components/shared/NoResults';
import useListQuery from '../../hooks/useListQuery';
import useConfirm from '../../hooks/useConfirm';
import useToast from '../../hooks/useToast';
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

const statusesOf = (tab) => (ADMIN_TABS.find((item) => item.key === tab) || ADMIN_TABS[0]).statuses;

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
  const selectedId = searchParams.get('id');
  const requestList = useListQuery({
    defaults: { tab: 'all', queue: '', from: '', to: '' },
    defaultSize: PAGE_SIZE,
    fetcher: ({ tab: listTab, queue: listQueue, from, to, keyword: listKeyword, page, size }, options) => adminCustomRequestApi.search({
      status: statusesOf(listTab), keyword: listKeyword, fromDate: from, toDate: to, queue: listQueue, page, size,
    }, options),
  });
  const { params, setParams, setPage, result: list, loading: listLoading, error: listError, keyword, reload: reloadList } = requestList;
  const { tab, queue, from: fromDate, to: toDate } = params;
  const toast = useToast();
  const confirm = useConfirm();

  const [stats, setStats] = useState(null);
  const [quoteValidDays, setQuoteValidDays] = useState(14);
  const [modal, setModal] = useState(null); // APPROVE | REQUEST_REVISION | REJECT
  const [modalError, setModalError] = useState('');
  const [busyAction, setBusyAction] = useState(null);

  const detail = useCustomRequest(selectedId);
  const { request, setRequest, reload: reloadDetail } = detail;

  /** The selected request (?id=) does not change the list query. */
  const selectRequest = useCallback((id) => {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      if (id) next.set('id', String(id)); else next.delete('id');
      return next;
    });
  }, [setSearchParams]);
  const loadList = () => reloadList();

  const loadStats = useCallback(async () => {
    try {
      setStats(await adminCustomRequestApi.getStats());
    } catch {
      // the cards simply keep "—" when statistics cannot be loaded
    }
  }, []);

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
      toast.success(`${request.requestCode}: ${updated.statusLabel}`);
      reloadDetail({ silent: true });
      loadList();
      loadStats();
    } catch (err) {
      // apiClient already showed the error as a toast; a form modal also keeps it under its fields
      if (modal && err.status !== 409) setModalError(err.message);
      else setModal(null);
      // 409: the request changed meanwhile (another staff member, the customer, expiry) — show its current state.
      if (err.status === 409) {
        reloadDetail({ silent: true });
        loadList();
        loadStats();
      }
    } finally {
      setBusyAction(null);
    }
  };

  /** "Bắt đầu in" / "Hoàn thành in": the shared confirmation box runs the change. */
  const confirmPrintStep = async (action) => {
    const complete = action === 'COMPLETE';
    let updated = null;
    const ok = await confirm({
      title: complete ? `Hoàn thành in ${request?.requestCode || ''}?` : `Bắt đầu in ${request?.requestCode || ''}?`,
      message: complete
        ? `Xác nhận đã in xong ${request?.requestCode || ''}. Khách sẽ nhận được thông báo.`
        : `Chuyển ${request?.requestCode || ''} sang Đang in. Khách sẽ nhận được thông báo.`,
      confirmText: complete ? 'Hoàn thành' : 'Bắt đầu in',
      onConfirm: async () => {
        updated = await adminCustomRequestApi.changeStatus(request.customRequestId, { status: STAFF_ACTIONS[action].status });
      },
    });
    if (!ok) {
      return;
    }
    setRequest(updated);
    toast.success(`${request.requestCode}: ${updated.statusLabel}`);
    reloadDetail({ silent: true });
    loadList();
    loadStats();
  };

  const handleAction = (action) => {
    if (action === 'START_REVIEW') {
      changeStatus(action, { status: STAFF_ACTIONS.START_REVIEW.status });
    } else if (action === 'START_PRINTING' || action === 'COMPLETE') {
      confirmPrintStep(action);
    } else {
      setModalError('');
      setModal(action);
    }
  };

  const resetFilters = () => setParams({ tab: 'all', queue: '', from: '', to: '', keyword: '' });

  const hasFilters = keyword || fromDate || toDate || queue || tab !== 'all';
  const canEditFees = user?.role === ROLES.ADMIN;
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
              onClick={() => setParams(card.queue ? { queue: card.queue, tab: 'all' } : { tab: card.tab, queue: '' })}
              className={`text-left bg-white rounded-2xl p-4 border transition-colors ${active ? 'border-primary-300 ring-2 ring-primary-100' : 'border-gray-100 hover:border-gray-200'}`}>
              <p className="text-xs text-gray-500 font-medium">{card.label}</p>
              <p className={`mt-2 inline-block text-xl font-bold px-2.5 py-0.5 rounded-lg ${card.tone}`}>{statValue(stats, card)}</p>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-5 items-start">
        <section className={`lg:col-span-2 bg-white rounded-2xl border border-gray-100 overflow-hidden ${selectedId ? 'hidden lg:block' : ''}`}>
          <div className="p-4 border-b border-gray-100 space-y-3">
            <div className="flex gap-2 overflow-x-auto pb-1">
              {ADMIN_TABS.map((item) => (
                <button key={item.key} type="button" onClick={() => setParams({ tab: item.key, queue: '' })}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap ${!queue && tab === item.key
                    ? 'bg-primary-600 text-white' : 'bg-gray-50 text-gray-600 hover:bg-gray-100'}`}>
                  {item.label}
                </button>
              ))}
            </div>
            <SearchBox {...requestList.search} placeholder="Tìm theo mã yêu cầu, tên / SĐT khách…" ariaLabel="Tìm yêu cầu custom" />
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <label className="flex items-center gap-1 text-gray-500">Từ
                <input type="date" value={fromDate} max={toDate || undefined} onChange={(event) => setParams({ from: event.target.value })}
                  className="px-2 py-1 border border-gray-200 rounded-lg text-gray-700" />
              </label>
              <label className="flex items-center gap-1 text-gray-500">đến
                <input type="date" value={toDate} min={fromDate || undefined} onChange={(event) => setParams({ to: event.target.value })}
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
            <NoResults keyword={keyword} emptyText={`Không có yêu cầu nào${hasFilters ? ' khớp bộ lọc' : ''}`} icon={ClipboardList} onClear={requestList.search.onClear} />
          ) : (
            <ul className={`divide-y divide-gray-50 ${listLoading ? 'opacity-60' : ''}`}>
              {items.map((row) => {
                const selected = String(row.customRequestId) === selectedId;
                return (
                  <li key={row.customRequestId}>
                    <button type="button" onClick={() => selectRequest(row.customRequestId)}
                      aria-current={selected ? 'true' : undefined}
                      className={`w-full text-left p-4 flex gap-3 transition-colors ${selected ? 'bg-primary-50/70' : 'hover:bg-gray-50'}`}>
                      <RowThumbs items={row.items} />
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-semibold text-gray-900"><Highlight text={row.requestCode} keyword={keyword} /></span>
                          <CustomStatusBadge status={row.status} label={row.statusLabel} />
                          {row.isOverdue && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600 bg-red-50 px-2 py-0.5 rounded-full">
                              <AlertTriangle className="w-3 h-3" /> Quá 24h
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-gray-700 truncate mt-0.5"><Highlight text={row.customerName} keyword={keyword} /> · <Highlight text={row.customerPhone} keyword={keyword} /></p>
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
              onPageChange={setPage} itemLabel="yêu cầu" />
          )}
        </section>

        <section className={`lg:col-span-3 bg-white rounded-2xl border border-gray-100 p-5 ${selectedId ? '' : 'hidden lg:block'}`}>
          <CustomRequestPanel
            request={selectedId ? request : null}
            histories={detail.histories}
            loading={Boolean(selectedId) && detail.loading}
            error={selectedId ? detail.error : null}
            onRetry={() => reloadDetail()}
            onClose={() => selectRequest(null)}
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
    </div>
  );
};

export default CustomRequests;
