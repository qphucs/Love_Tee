import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlarmClock, CheckCircle2, ClipboardList, Copy, ImageIcon, Inbox, MessageCircle, Phone, Sparkles, X, XCircle,
} from 'lucide-react';
import { Button, Card, StatCard, Tabs } from '../../components/ui';
import ErrorState from '../../components/shared/ErrorState';
import Highlight from '../../components/shared/Highlight';
import Loading from '../../components/shared/Loading';
import NoResults from '../../components/shared/NoResults';
import Pagination from '../../components/shared/Pagination';
import SearchBox from '../../components/shared/SearchBox';
import DateRangeFilter from '../../components/shared/DateRangeFilter';
import { dateRangeParams } from '../../utils/dateRange';
import InquiryImages from '../../components/custom-inquiry/InquiryImages';
import InquiryInfo, { InquiryStatusBadge } from '../../components/custom-inquiry/InquiryInfo';
import useConfirm from '../../hooks/useConfirm';
import useListQuery from '../../hooks/useListQuery';
import useToast from '../../hooks/useToast';
import { adminCustomInquiryApi } from '../../services/customInquiryApi';
import { formatPhone, quantityText, telLink, zaloLink } from '../../utils/customInquiry';
import { formatDateTime, formatRelativeTime } from '../../utils/formatDate';

const PROCESSED_FILTERS = [
  { id: '', label: 'Tất cả' },
  { id: 'accepted', label: 'Đã tiếp nhận' },
  { id: 'cancelled', label: 'Đã hủy' },
];

const ContactLine = ({ icon: Icon, label, phone, href, external }) => {
  const toast = useToast();
  return (
    <div className="flex items-center gap-2 text-sm">
      <Icon className="w-4 h-4 text-warm-400 shrink-0" aria-hidden="true" />
      <span className="text-warm-500 w-20 shrink-0">{label}</span>
      <a href={href} target={external ? '_blank' : undefined} rel={external ? 'noreferrer' : undefined}
        className="font-semibold text-primary-600 hover:underline">{formatPhone(phone)}</a>
      <button type="button" aria-label={`Sao chép ${label}`} className="w-8 h-8 rounded-full hover:bg-warm-100 flex items-center justify-center"
        onClick={() => navigator.clipboard?.writeText(phone).then(() => toast.success('Đã sao chép số'))}>
        <Copy className="w-3.5 h-3.5 text-warm-500" />
      </button>
    </div>
  );
};

/** Right panel: everything the shop needs to call the customer, then accept or cancel. */
const InquiryPanel = ({ id, onClose, onProcessed }) => {
  const [inquiry, setInquiry] = useState(null);
  const [error, setError] = useState(null);
  const confirm = useConfirm();
  const toast = useToast();

  const load = useCallback(() => adminCustomInquiryApi.getDetail(id)
    .then((data) => { setInquiry(data); setError(null); })
    .catch(setError), [id]);

  // the panel is keyed by the id: a new id starts from an empty panel
  useEffect(() => { load(); }, [load]);

  if (error) return <ErrorState title="Không tải được yêu cầu" message={error.message} onRetry={load} />;
  if (!inquiry) return <Loading text="Đang tải yêu cầu..." />;

  const done = (updated, message) => {
    setInquiry(updated);
    toast.success(message);
    onProcessed();
  };

  // 409: another admin processed it meanwhile — show its current state
  const refreshOnConflict = (err) => {
    if (err?.status === 409) {
      load();
      onProcessed();
    }
    throw err;
  };

  const accept = async () => {
    let updated = null;
    const ok = await confirm({
      title: `Xác nhận tiếp nhận ${inquiry.inquiryCode}?`,
      message: `Khách nhận thông báo: shop sẽ liên hệ qua số ${formatPhone(inquiry.contactPhone)} để tư vấn và báo giá.`,
      confirmText: 'Xác nhận tiếp nhận',
      onConfirm: async () => {
        updated = await adminCustomInquiryApi.accept(inquiry.inquiryId).catch(refreshOnConflict);
      },
    });
    if (ok && updated) done(updated, `${inquiry.inquiryCode}: đã tiếp nhận`);
  };

  const cancel = async () => {
    let updated = null;
    const ok = await confirm({
      title: `Hủy yêu cầu ${inquiry.inquiryCode}?`,
      message: 'Khách nhận thông báo kèm lý do bạn nhập. Yêu cầu đã hủy không mở lại được.',
      input: { label: 'Lý do hủy (khách sẽ đọc)', placeholder: 'Mẫu in có hình ảnh vi phạm bản quyền', required: true },
      confirmText: 'Hủy yêu cầu',
      cancelText: 'Không hủy',
      tone: 'danger',
      onConfirm: async (reason) => {
        updated = await adminCustomInquiryApi.cancel(inquiry.inquiryId, reason).catch(refreshOnConflict);
      },
    });
    if (ok && updated) done(updated, `${inquiry.inquiryCode}: đã hủy`);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-mono text-lg font-bold text-ink">{inquiry.inquiryCode}</h3>
        <InquiryStatusBadge status={inquiry.status} />
        {inquiry.overdue && <span className="text-xs font-semibold text-danger-700 bg-danger-50 px-2 py-0.5 rounded-full">Quá 24h</span>}
        <span className="text-xs text-warm-500">Gửi {formatRelativeTime(inquiry.createdAt)}</span>
        <button type="button" onClick={onClose} aria-label="Đóng" className="ml-auto w-9 h-9 rounded-full hover:bg-warm-100 flex items-center justify-center lg:hidden">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="rounded-[14px] bg-warm-50 p-4 space-y-1.5">
        <p className="font-semibold text-ink">{inquiry.contactName}</p>
        <ContactLine icon={Phone} label="Điện thoại" phone={inquiry.contactPhone} href={telLink(inquiry.contactPhone)} />
        <ContactLine icon={MessageCircle} label="Zalo" phone={inquiry.zaloPhone} href={zaloLink(inquiry.zaloPhone)} external />
      </div>

      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-warm-500 mb-2">Ảnh tham khảo ({inquiry.images.length})</p>
        <InquiryImages key={inquiry.inquiryId} inquiry={inquiry} loadImage={adminCustomInquiryApi.getImage} />
      </div>

      <InquiryInfo inquiry={inquiry} />

      {inquiry.status === 'pending' ? (
        <div className="flex flex-col sm:flex-row gap-2 pt-2">
          <Button icon={CheckCircle2} onClick={accept} className="flex-1">Xác nhận tiếp nhận</Button>
          <Button variant="danger-outline" icon={XCircle} onClick={cancel}>Hủy yêu cầu</Button>
        </div>
      ) : (
        <div className={`rounded-[14px] p-4 text-sm ${inquiry.status === 'accepted' ? 'bg-success-50 text-success-800' : 'bg-danger-50 text-danger-800'}`}>
          <p className="font-semibold">
            {inquiry.status === 'accepted' ? 'Đã tiếp nhận' : 'Đã hủy'} bởi {inquiry.processedByName || 'quản trị viên'} lúc {formatDateTime(inquiry.processedAt, { seconds: false })}
          </p>
          {inquiry.cancelReason && <p className="mt-1">Lý do: {inquiry.cancelReason}</p>}
        </div>
      )}
    </div>
  );
};

/** /admin/custom — custom inquiries: "Yêu cầu mới" (oldest first) and "Đã xử lý"; accept or cancel with a reason. */
const CustomInquiries = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedId = searchParams.get('id');
  const list = useListQuery({
    defaults: { tab: 'pending', status: '', from: '', to: '' },
    fetcher: ({ tab, status, keyword, from, to, page, size }, options) => adminCustomInquiryApi.search({
      tab, status: tab === 'processed' ? status : '', keyword, ...dateRangeParams(from, to), page, size,
    }, options),
  });
  const { params, setParams, setPage, setSize, result, loading, error, keyword, reload } = list;
  const [stats, setStats] = useState(null);

  const loadStats = useCallback(() => adminCustomInquiryApi.getStats().then(setStats).catch(() => {}), []);
  useEffect(() => { loadStats(); }, [loadStats]);

  const select = (id) => setSearchParams((current) => {
    const next = new URLSearchParams(current);
    if (id) next.set('id', String(id)); else next.delete('id');
    return next;
  });

  const afterProcessed = () => {
    reload();
    loadStats();
  };

  const items = result?.items || [];
  const tabs = [
    { id: 'pending', label: 'Yêu cầu mới', icon: Inbox, count: stats?.pending },
    { id: 'processed', label: 'Đã xử lý', icon: ClipboardList, count: stats ? stats.accepted + stats.cancelled : undefined },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-ink">Yêu cầu custom</h2>
        <p className="text-sm text-warm-500 mt-1">Gọi điện hoặc nhắn Zalo cho khách, rồi xác nhận tiếp nhận hoặc hủy kèm lý do. Khách nhận thông báo ở cả hai trường hợp.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <StatCard icon={Sparkles} label="Mới trong ngày" value={stats?.newToday ?? '—'} />
        <StatCard icon={AlarmClock} iconColor="text-danger-600 bg-danger-50" label="Quá 24h chưa xử lý" value={stats?.overdue ?? '—'} />
        <StatCard icon={Inbox} iconColor="text-warning-700 bg-warning-50" label="Đang chờ xác nhận" value={stats?.pending ?? '—'} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-5 items-start">
        <Card className={`lg:col-span-2 overflow-hidden ${selectedId ? 'hidden lg:block' : ''}`}>
          <Tabs tabs={tabs} activeId={params.tab} onChange={(tab) => setParams({ tab, status: '' })} className="px-2" />
          <div className="p-4 space-y-3 border-b border-warm-100">
            {params.tab === 'processed' && (
              <div className="flex gap-2">
                {PROCESSED_FILTERS.map((filter) => (
                  <button key={filter.id || 'all'} type="button" onClick={() => setParams({ status: filter.id })}
                    className={`px-3 h-8 rounded-full text-xs font-semibold ${params.status === filter.id ? 'bg-ink text-white' : 'bg-warm-100 text-warm-700 hover:bg-warm-200'}`}>
                    {filter.label}
                  </button>
                ))}
              </div>
            )}
            <SearchBox {...list.search} placeholder="Tìm theo mã LTC, tên, SĐT, Zalo…" ariaLabel="Tìm yêu cầu custom" />
            <DateRangeFilter className="mt-3" from={params.from} to={params.to} onChange={setParams} label="Ngày gửi" />
          </div>

          {loading && !result ? <Loading text="Đang tải yêu cầu..." />
            : error ? <div className="p-4"><ErrorState title="Không tải được danh sách" message={error.message} onRetry={reload} /></div>
              : items.length === 0 ? (
                <NoResults keyword={keyword} icon={Inbox} onClear={list.search.onClear}
                  emptyText={params.tab === 'pending' ? 'Không có yêu cầu mới nào' : 'Chưa có yêu cầu đã xử lý'} />
              ) : (
                <ul className={`divide-y divide-warm-100 ${loading ? 'opacity-60' : ''}`}>
                  {items.map((row) => {
                    const selected = String(row.inquiryId) === selectedId;
                    return (
                      <li key={row.inquiryId}>
                        <button type="button" onClick={() => select(row.inquiryId)} aria-current={selected ? 'true' : undefined}
                          className={`w-full text-left p-4 transition-colors ${selected ? 'bg-primary-50' : 'hover:bg-warm-50'}`}>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-sm font-semibold text-ink">ID <Highlight text={row.inquiryCode} keyword={keyword} /></span>
                            {params.tab === 'processed' && <InquiryStatusBadge status={row.status} size="sm" />}
                            {row.overdue && <span className="text-[11px] font-semibold text-danger-700 bg-danger-50 px-2 py-0.5 rounded-full">Quá 24h</span>}
                          </div>
                          <p className="text-sm text-warm-800 mt-0.5 truncate">
                            <Highlight text={row.contactName} keyword={keyword} /> · <Highlight text={formatPhone(row.contactPhone)} keyword={keyword} />
                          </p>
                          <p className="text-xs text-warm-500 truncate">{row.descriptionPreview}</p>
                          <p className="text-[11px] text-warm-400 mt-0.5 flex flex-wrap gap-x-2">
                            <span>{quantityText(row.quantityType, row.groupSize)}</span>
                            {row.imageCount > 0 && <span className="inline-flex items-center gap-1"><ImageIcon className="w-3 h-3" />{row.imageCount}</span>}
                            <span>{params.tab === 'processed' && row.processedAt ? `Xử lý ${formatRelativeTime(row.processedAt)}` : formatRelativeTime(row.createdAt)}</span>
                          </p>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
          {result && result.totalItems > 0 && (
            <Pagination className="p-3" page={result.page} size={result.size} totalItems={result.totalItems}
              totalPages={result.totalPages} onPageChange={setPage} onSizeChange={setSize} />
          )}
        </Card>

        <Card className={`lg:col-span-3 p-5 ${selectedId ? '' : 'hidden lg:block'}`}>
          {selectedId ? <InquiryPanel key={selectedId} id={selectedId} onClose={() => select(null)} onProcessed={afterProcessed} /> : (
            <div className="py-16 text-center text-warm-500">
              <Inbox className="w-10 h-10 mx-auto mb-3 text-warm-300" />
              <p className="text-sm">Chọn một yêu cầu để xem chi tiết.</p>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};

export default CustomInquiries;
