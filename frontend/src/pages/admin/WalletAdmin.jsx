import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, ArrowDownLeft, ArrowUpRight, CalendarDays, CheckCircle2, Clock, Copy, Send, Undo2, Wallet, XCircle } from 'lucide-react';
import Loading from '../../components/shared/Loading';
import ErrorState from '../../components/shared/ErrorState';
import MoneyText from '../../components/shared/MoneyText';
import Pagination from '../../components/shared/Pagination';
import SearchBox from '../../components/shared/SearchBox';
import DateRangeFilter from '../../components/shared/DateRangeFilter';
import NoResults from '../../components/shared/NoResults';
import { dateRangeParams } from '../../utils/dateRange';
import { TopupBadge, WithdrawalBadge } from '../../components/wallet/walletUi';
import useConfirm from '../../hooks/useConfirm';
import useListQuery from '../../hooks/useListQuery';
import useToast from '../../hooks/useToast';
import adminWalletApi from '../../services/adminWalletApi';
import { formatCurrency } from '../../utils/formatCurrency';
import { formatDate, formatDateTime } from '../../utils/formatDate';
import { Button, CellStack, DetailFigures, DetailWindow, Input, Modal, Textarea, ViewDetailCell } from '../../components/ui';
import { copyText } from '../../utils/shareText';
import ReturnRequestsTab from '../../components/invoices/ReturnRequestsTab';
import RefundTransferPanel from '../../components/wallet/RefundTransferPanel';

// Three groups on the first row; the tabs of a group with more than one page show on a second row.
const GROUPS = [
  { id: 'withdrawals', label: 'Rút tiền', icon: ArrowUpRight, first: 'withdrawals' },
  { id: 'incoming', label: 'Nạp & chuyển khoản', icon: ArrowDownLeft, first: 'topups' },
  { id: 'refunds', label: 'Hoàn tiền & trả hàng', icon: Undo2, first: 'returns' },
];
const TABS = [
  { id: 'withdrawals', label: 'Rút tiền', icon: ArrowUpRight, group: 'withdrawals' },
  { id: 'topups', label: 'Nạp tiền', icon: ArrowDownLeft, group: 'incoming' },
  { id: 'transfers', label: 'Chuyển khoản nhận', icon: Wallet, group: 'incoming' },
  { id: 'returns', label: 'Trả hàng', icon: Undo2, group: 'refunds' },
  { id: 'refunds', label: 'Hoàn tiền đơn', icon: Send, group: 'refunds' },
];

const TRANSFER_RESULT = {
  matched: { label: 'Khớp lệnh', className: 'bg-emerald-50 text-emerald-700' },
  late: { label: 'Về sau hạn', className: 'bg-amber-50 text-amber-700' },
  mismatch: { label: 'Sai số tiền', className: 'bg-red-50 text-red-600' },
  unmatched: { label: 'Không khớp lệnh nào', className: 'bg-gray-100 text-gray-700' },
};

const selectClass = 'px-3 py-2 border border-gray-200 rounded-xl bg-white text-sm';
const th = 'px-4 py-3 font-medium';

/** Opened rows of one table (several at once). */
const DateCell = ({ value }) => (
  <CellStack primary={value ? formatDate(value) : '—'} secondary={value ? formatDateTime(value, { seconds: false }).split(' ')[1] : null} />
);

/**
 * Table frame shared by the three tabs: loading, error, empty, dimmed while the next page loads, pagination.
 * Every table has 4 columns + the eye icon that opens the row's details in a window.
 */
const ListFrame = ({ list, emptyText, head, children }) => (
  <div className="list-card bg-white rounded-2xl border border-gray-100 overflow-hidden">
    {list.loading && !list.result ? <Loading text="Đang tải..." /> : list.error ? (
      <div className="p-4"><ErrorState title="Không tải được danh sách" message={list.error.message} onRetry={list.reload} /></div>
    ) : list.result.items.length === 0 ? (
      <NoResults keyword={list.keyword} emptyText={emptyText} onClear={list.search.onClear} />
    ) : (
      <div className={`list-fill ${list.loading ? 'opacity-60' : ''}`}>
        <div className="list-scroll overflow-x-auto [contain:paint]">
          <table className="w-full table-fixed text-sm min-w-[600px]">
            <colgroup><col className="w-[36%]" /><col className="w-[20%]" /><col className="w-[22%]" /><col className="w-[16%]" /><col className="w-12" /></colgroup>
            <thead className="bg-gray-50 text-gray-500 text-left"><tr>{head}<th className="px-2 py-3"><span className="sr-only">Mở rộng</span></th></tr></thead>
            <tbody className="divide-y divide-gray-50">{children}</tbody>
          </table>
        </div>
      </div>
    )}
    {list.result && !list.error && (
      <Pagination page={list.result.page} size={list.result.size} totalItems={list.result.totalItems}
        totalPages={list.result.totalPages} onPageChange={list.setPage} onSizeChange={list.setSize} />
    )}
  </div>
);

/** One-choice filter as a row of chips (replaces a dropdown for the most used status filters). */
const StatusChips = ({ options, value, onChange }) => (
  <div role="group" aria-label="Lọc theo trạng thái" className="flex flex-wrap gap-2">
    {options.map(([key, label]) => (
      <button key={key || 'all'} type="button" aria-pressed={value === key} onClick={() => onChange(key)}
        className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${value === key ? 'bg-primary-600 border-primary-600 text-white' : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'}`}>
        {label}
      </button>
    ))}
  </div>
);

/** Withdrawal requests: approve → transfer by hand → "Đã chuyển" with the bank reference, or reject (money back). */
const WithdrawalsTab = ({ onChanged }) => {
  const confirm = useConfirm();
  const toast = useToast();
  const list = useListQuery({
    prefix: 'w', defaults: { status: 'pending', from: '', to: '' }, defaultSize: 20,
    fetcher: ({ from, to, ...query }, options) => adminWalletApi.withdrawals({ ...query, ...dateRangeParams(from, to) }, options),
  });
  const done = (text) => {
    toast.success(text);
    list.reload();
    onChanged();
  };
  const [viewingId, setViewingId] = useState(null); // request shown in the detail window (eye icon)
  const [dateOpen, setDateOpen] = useState(() => Boolean(list.params.from || list.params.to));
  const viewing = list.result?.items.find((w) => w.withdrawalId === viewingId) || null;
  const closeAnd = (action) => () => { setViewingId(null); action(); };

  const approve = (w) => confirm({
    title: `Duyệt yêu cầu rút ${w.withdrawalCode}?`,
    message: `${formatCurrency(w.amount)} → ${w.bankName} ${w.accountNumber} · ${w.accountHolder}`,
    details: ['Sau khi duyệt, chuyển khoản từ tài khoản của shop rồi bấm "Đã chuyển" kèm mã giao dịch.', 'Khách được thông báo.'],
    confirmText: 'Duyệt',
    onConfirm: async () => { await adminWalletApi.approve(w.withdrawalId); done(`Đã duyệt ${w.withdrawalCode}`); },
  });
  const complete = (w) => confirm({
    title: `Xác nhận đã chuyển ${formatCurrency(w.amount)}?`,
    message: `${w.withdrawalCode} → ${w.bankName} ${w.accountNumber} · ${w.accountHolder}`,
    details: ['Chỉ xác nhận khi tiền đã rời tài khoản của shop.'],
    input: { label: 'Mã giao dịch chuyển khoản', required: true, requiredMessage: 'Vui lòng nhập mã giao dịch', placeholder: 'VD: FT26294xxxx' },
    confirmText: 'Đã chuyển',
    onConfirm: async (reference) => { await adminWalletApi.complete(w.withdrawalId, reference); done(`Đã hoàn tất ${w.withdrawalCode}`); },
  });
  const reject = (w) => confirm({
    title: `Từ chối yêu cầu rút ${w.withdrawalCode}?`,
    message: `${formatCurrency(w.amount)} được hoàn lại ngay vào ví của ${w.customerName}.`,
    input: { label: 'Lý do (khách nhìn thấy)', required: true, requiredMessage: 'Vui lòng nhập lý do từ chối', placeholder: 'VD: Tên chủ tài khoản không khớp' },
    confirmText: 'Từ chối',
    tone: 'danger',
    acknowledge: w.status === 'approved' ? 'Tôi chưa chuyển khoản cho yêu cầu này' : undefined,
    onConfirm: async (reason) => { await adminWalletApi.reject(w.withdrawalId, reason, w.status === 'approved'); done(`Đã từ chối ${w.withdrawalCode}, tiền đã về ví khách`); },
  });

  const detailOf = (w) => (

              <div className="space-y-3">
                <DetailFigures items={[
                  ['Mã yêu cầu', <span key="code" className="font-mono">{w.withdrawalCode}</span>],
                  ['Chuyển tới', (
                    <span key="bank">
                      {w.bankName} · <span className="font-mono">{w.accountNumber}</span>
                      <button type="button" onClick={() => copyText(w.accountNumber, 'Đã sao chép số tài khoản')} className="ml-1 text-gray-400 hover:text-primary-600" aria-label="Sao chép số tài khoản">
                        <Copy className="inline w-3.5 h-3.5" />
                      </button>
                      <span className="block text-xs font-normal text-warm-500">{w.accountHolder}</span>
                    </span>
                  )],
                  ['Người xử lý', w.processedAt ? `${w.processedByName || '—'} · ${formatDateTime(w.processedAt, { seconds: false })}` : '—'],
                  ['Mã GD / lý do', w.transferReference || w.rejectReason || '—'],
                ]} />
                {(w.status === 'pending' || w.status === 'approved') && (
                  <div className="flex flex-wrap gap-2">
                    {w.status === 'pending' && (
                      <button type="button" onClick={closeAnd(() => approve(w))} className="px-3 py-2 rounded-lg bg-primary-600 text-white text-xs font-semibold hover:bg-primary-700 inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Duyệt
                      </button>
                    )}
                    <button type="button" onClick={closeAnd(() => complete(w))} className="px-3 py-2 rounded-lg bg-white shadow-xs text-emerald-700 text-xs font-semibold hover:bg-emerald-50 inline-flex items-center gap-1">
                      <Send className="w-3.5 h-3.5" /> Đã chuyển
                    </button>
                    <button type="button" onClick={closeAnd(() => reject(w))} className="px-3 py-2 rounded-lg bg-white shadow-xs text-red-600 text-xs font-semibold hover:bg-red-50 inline-flex items-center gap-1">
                      <XCircle className="w-3.5 h-3.5" /> Từ chối
                    </button>
                  </div>
                )}
              </div>
  );

  return (
    <div className="list-body space-y-4">
      <div className="bg-white rounded-2xl border border-gray-100 p-4 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center gap-3">
          <SearchBox {...list.search} className="flex-1" placeholder="Tìm theo mã LTRUT…" ariaLabel="Tìm yêu cầu rút" />
          <button type="button" onClick={() => setDateOpen((open) => !open)} aria-expanded={dateOpen}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 text-sm text-gray-600 hover:bg-gray-50 whitespace-nowrap">
            <CalendarDays className="w-4 h-4" /> Lọc theo ngày
          </button>
        </div>
        <StatusChips value={list.params.status} onChange={(status) => list.setParams({ status })} options={[
          ['pending', 'Chờ duyệt'], ['approved', 'Đã duyệt – chờ chuyển'], ['completed', 'Đã chuyển'],
          ['rejected', 'Từ chối'], ['cancelled', 'Khách huỷ'], ['', 'Tất cả'],
        ]} />
        {dateOpen && <DateRangeFilter from={list.params.from} to={list.params.to} onChange={list.setParams} label="Ngày tạo yêu cầu" />}
      </div>
      <ListFrame list={list} emptyText="Không có yêu cầu rút nào" head={(
        <>
          <th className={th}>Khách</th><th className={`${th} text-right`}>Số tiền</th><th className={th}>Trạng thái</th><th className={th}>Thời gian</th>
        </>
      )}>
        {list.result?.items.map((w) => (
          <tr key={w.withdrawalId} className="transition-colors hover:bg-warm-50/70">
            <td className="px-4 py-3"><CellStack primary={<span className="font-medium">{w.customerName}</span>} secondary={[w.customerCode, w.customerPhone].filter(Boolean).join(' · ')} /></td>
            <td className="px-4 py-3"><CellStack align="right" primary={<MoneyText value={w.amount} className="font-semibold" />} secondary={w.bankName} /></td>
            <td className="px-4 py-3"><WithdrawalBadge withdrawal={w} /></td>
            <td className="px-4 py-3"><DateCell value={w.createdAt} /></td>
            <ViewDetailCell label={w.withdrawalCode} onClick={() => setViewingId(w.withdrawalId)} />
          </tr>
        ))}
      </ListFrame>
      <DetailWindow open={Boolean(viewing)} onClose={() => setViewingId(null)}
        title={viewing ? `Rút ${formatCurrency(viewing.amount)}` : ''} description={viewing?.withdrawalCode}>
        {viewing && detailOf(viewing)}
      </DetailWindow>
    </div>
  );
};

/** Top-up orders; a "mismatch" one is settled here (credit what really came, or close after giving the money back). */
const TopupsTab = ({ onChanged }) => {
  const confirm = useConfirm();
  const toast = useToast();
  const list = useListQuery({
    prefix: 't', defaults: { status: '', late: '', from: '', to: '' }, defaultSize: 20,
    fetcher: ({ from, to, ...query }, options) => adminWalletApi.topups({ ...query, ...dateRangeParams(from, to) }, options),
  });
  const [viewingId, setViewingId] = useState(null); // top-up shown in the detail window (eye icon)
  const viewing = list.result?.items.find((topup) => topup.topupId === viewingId) || null;
  const closeAnd = (action) => () => { setViewingId(null); action(); };
  const resolve = (topup, action) => confirm({
    title: action === 'credit'
      ? `Cộng ${formatCurrency(topup.receivedAmount)} vào ví của ${topup.customerName}?`
      : `Đóng lệnh nạp ${topup.topupCode}?`,
    message: `Lệnh ${formatCurrency(topup.amount)}, shop nhận được ${formatCurrency(topup.receivedAmount)} (mã GD ${topup.providerTransactionId}).`,
    details: [action === 'credit'
      ? 'Số tiền thực nhận được cộng vào ví, lệnh chuyển sang hoàn tất.'
      : 'Chỉ đóng khi shop đã hoàn lại số tiền này cho khách ngoài hệ thống; ví không đổi.'],
    input: { label: 'Ghi chú xử lý (khách nhìn thấy)', required: true, requiredMessage: 'Vui lòng nhập ghi chú',
      placeholder: action === 'credit' ? 'VD: Khách chuyển thiếu, đã liên hệ' : 'VD: Đã hoàn 150.000 ₫ qua VCB, mã GD …' },
    confirmText: action === 'credit' ? 'Cộng vào ví' : 'Đóng lệnh',
    tone: action === 'credit' ? 'default' : 'danger',
    onConfirm: async (note) => {
      await adminWalletApi.resolveTopup(topup.topupId, action, note);
      toast.success(action === 'credit' ? 'Đã cộng số tiền thực nhận vào ví' : `Đã đóng lệnh ${topup.topupCode}`);
      list.reload();
      onChanged();
    },
  });

  const detailOf = (topup) => (

              <div className="space-y-3">
                <DetailFigures items={[
                  ['Mã lệnh', <span key="code" className="font-mono">{topup.topupCode} · {topup.provider}</span>],
                  ['Mã GD cổng', topup.providerTransactionId ? <span key="tx" className="font-mono">{topup.providerTransactionId}</span> : '—'],
                  ['Cộng ví lúc', topup.completedAt ? formatDateTime(topup.completedAt, { seconds: false }) : '—'],
                  ['Ghi chú xử lý', topup.adminNote || '—'],
                ]} />
                {topup.status === 'mismatch' && (
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={closeAnd(() => resolve(topup, 'credit'))} className="px-3 py-2 rounded-lg bg-primary-600 text-white text-xs font-semibold hover:bg-primary-700">
                      Cộng số thực nhận
                    </button>
                    <button type="button" onClick={closeAnd(() => resolve(topup, 'close'))} className="px-3 py-2 rounded-lg bg-white shadow-xs text-red-600 text-xs font-semibold hover:bg-red-50">
                      Đã hoàn lại cho khách
                    </button>
                  </div>
                )}
              </div>
  );

  return (
    <div className="list-body space-y-4">
      <div className="bg-white rounded-2xl border border-gray-100 p-4 flex flex-col md:flex-row md:flex-wrap gap-3">
        <SearchBox {...list.search} className="flex-1" placeholder="Tìm theo mã LTNAP…" ariaLabel="Tìm lệnh nạp" />
        <select value={list.params.status} onChange={(event) => list.setParams({ status: event.target.value })} aria-label="Trạng thái" className={selectClass}>
          <option value="">Tất cả trạng thái</option>
          <option value="mismatch">Sai số tiền – cần xử lý</option>
          <option value="pending">Chờ chuyển khoản</option>
          <option value="completed">Đã cộng vào ví</option>
          <option value="expired">Hết hạn</option>
          <option value="cancelled">Đã huỷ</option>
        </select>
        <select value={list.params.late} onChange={(event) => list.setParams({ late: event.target.value })} aria-label="Về sau hạn" className={selectClass}>
          <option value="">Tất cả thời điểm</option>
          <option value="true">Tiền về sau hạn</option>
        </select>
        <DateRangeFilter from={list.params.from} to={list.params.to} onChange={list.setParams} label="Ngày tạo lệnh" />
      </div>
      <ListFrame list={list} emptyText="Không có lệnh nạp nào" head={(
        <>
          <th className={th}>Khách</th><th className={`${th} text-right`}>Số tiền</th><th className={th}>Trạng thái</th><th className={th}>Thời gian</th>
        </>
      )}>
        {list.result?.items.map((topup) => (
          <tr key={topup.topupId} className="transition-colors hover:bg-warm-50/70">
            <td className="px-4 py-3"><CellStack primary={<span className="font-medium">{topup.customerName}</span>} secondary={topup.customerCode} /></td>
            <td className="px-4 py-3">
              <CellStack align="right" primary={<MoneyText value={topup.amount} className="font-semibold" />}
                secondary={topup.receivedAmount != null
                  ? <span className={topup.status === 'mismatch' ? 'font-semibold text-red-600' : ''}>Nhận {formatCurrency(topup.receivedAmount)}</span>
                  : null} />
            </td>
            <td className="px-4 py-3">
              <TopupBadge topup={topup} />
              {topup.latePayment && <p className="mt-1 text-xs text-amber-700 inline-flex items-center gap-1"><Clock className="w-3 h-3" /> về sau hạn</p>}
            </td>
            <td className="px-4 py-3"><DateCell value={topup.createdAt} /></td>
            <ViewDetailCell label={topup.topupCode} onClick={() => setViewingId(topup.topupId)} />
          </tr>
        ))}
      </ListFrame>
      <DetailWindow open={Boolean(viewing)} onClose={() => setViewingId(null)}
        title={viewing ? `Lệnh nạp ${formatCurrency(viewing.amount)}` : ''} description={viewing?.topupCode}>
        {viewing && detailOf(viewing)}
      </DetailWindow>
    </div>
  );
};

/** Refund slips of online orders: a bank refund waits until the shop transferred it and entered the bank reference. */
const RefundsTab = ({ onChanged }) => {
  const toast = useToast();
  const list = useListQuery({
    prefix: 'rf', defaults: { status: 'pending' }, defaultSize: 20,
    fetcher: ({ status, page, size }, options) => adminWalletApi.refunds({ status, page, size }, options),
  });
  const [viewingId, setViewingId] = useState(null);
  const viewing = list.result?.items.find((refund) => refund.refundId === viewingId) || null;

  const completed = (refund) => {
    toast.success(`Đã ghi nhận hoàn tiền ${refund.refundCode}, khách đã được báo`);
    setViewingId(null);
    list.reload();
    onChanged();
  };

  const detailOf = (refund) => (
    <div className="space-y-3">
      <DetailFigures items={[
        ['Đơn hàng', <span key="inv" className="font-mono">{refund.invoiceCode}</span>],
        ['Khách', `${refund.customerName || '—'} (${refund.customerCode || '—'}) · ${refund.customerPhone || ''}`],
        ['Lý do', refund.reason || '—'],
      ]} />
      <RefundTransferPanel refund={refund} onCompleted={completed} />
    </div>
  );

  return (
    <div className="list-body space-y-4">
      <div className="bg-white rounded-2xl border border-gray-100 p-4 flex flex-col md:flex-row gap-3 md:items-center">
        <select value={list.params.status} onChange={(event) => list.setParams({ status: event.target.value })} aria-label="Trạng thái" className={selectClass}>
          <option value="pending">Chờ shop chuyển khoản</option>
          <option value="completed">Đã hoàn</option>
          <option value="">Tất cả</option>
        </select>
        <p className="text-sm text-gray-500">Đơn huỷ khách chọn nhận tiền về ngân hàng: shop chuyển tay tới đúng tài khoản dưới đây rồi nhập mã giao dịch.</p>
      </div>
      <ListFrame list={list} emptyText="Không có phiếu hoàn tiền nào" head={(
        <>
          <th className={th}>Khách / đơn</th><th className={`${th} text-right`}>Số tiền</th><th className={th}>Nhận qua</th><th className={th}>Tạo lúc</th>
        </>
      )}>
        {list.result?.items.map((refund) => (
          <tr key={refund.refundId} className="transition-colors hover:bg-warm-50/70">
            <td className="px-4 py-3"><CellStack primary={<span className="font-medium">{refund.customerName || '—'}</span>} secondary={`${refund.invoiceCode} · ${refund.refundCode}`} /></td>
            <td className="px-4 py-3 text-right tabular-nums font-semibold"><MoneyText value={refund.amount} /></td>
            <td className="px-4 py-3">
              <CellStack primary={refund.method === 'wallet' ? 'Ví LoveTee' : `${refund.bankName} ${refund.accountNumber}`}
                secondary={<span className={refund.status === 'pending' ? 'text-amber-700 font-semibold' : 'text-emerald-700'}>{refund.statusLabel}</span>} />
            </td>
            <td className="px-4 py-3"><DateCell value={refund.createdAt} /></td>
            <ViewDetailCell label={refund.refundCode} onClick={() => setViewingId(refund.refundId)} />
          </tr>
        ))}
      </ListFrame>
      <DetailWindow open={Boolean(viewing)} onClose={() => setViewingId(null)}
        title={viewing ? `Hoàn ${formatCurrency(viewing.amount)}` : ''} description={viewing?.refundCode}>
        {viewing && detailOf(viewing)}
      </DetailWindow>
    </div>
  );
};

const RESOLUTION_ACTIONS = [
  { value: 'wallet', label: 'Cộng vào ví khách', hint: 'Tiền vào Ví LoveTee của khách, khách nhận thông báo.' },
  { value: 'bank', label: 'Đã chuyển trả qua ngân hàng', hint: 'Shop tự chuyển trả rồi nhập mã giao dịch (mỗi mã dùng một lần).' },
  { value: 'note', label: 'Chỉ ghi nhận', hint: 'VD: đã xác nhận thanh toán đơn bằng tay, hoặc không phải tiền của khách.' },
];

/** Settles one stray transfer: credit a wallet, record the bank transfer back, or only a note (mounted per transfer). */
const ResolveTransferModal = ({ transfer, onClose, onDone }) => {
  const [action, setAction] = useState(transfer.suggestedCustomerHasWallet ? 'wallet' : 'bank');
  const [customerCode, setCustomerCode] = useState(transfer.suggestedCustomerHasWallet ? transfer.suggestedCustomerCode || '' : '');
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (action === 'wallet' && !customerCode.trim()) return setError('Nhập mã khách hàng nhận tiền');
    if (action === 'bank' && !reference.trim()) return setError('Nhập mã giao dịch ngân hàng của lần chuyển trả');
    if (!note.trim()) return setError('Nhập ghi chú xử lý');
    setSaving(true);
    setError('');
    try {
      const saved = await adminWalletApi.resolveTransfer(transfer.eventId, {
        action, note: note.trim(),
        customerCode: action === 'wallet' ? customerCode.trim() : null,
        reference: action === 'bank' ? reference.trim() : null,
      });
      onDone(saved);
    } catch (err) {
      setError(err.message || 'Không xử lý được giao dịch');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open onClose={onClose} closeDisabled={saving} size="md"
      title={`Xử lý chuyển khoản ${formatCurrency(transfer.amount)}`}
      description={`Mã GD ${transfer.providerTransactionId}${transfer.invoiceCode ? ` · nhắc đơn ${transfer.invoiceCode}` : ''}`}
      footer={(
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Đóng</Button>
          <Button onClick={submit} loading={saving}>Xác nhận xử lý</Button>
        </>
      )}>
      {(
        <div className="space-y-4">
          {transfer.content && <p className="text-sm text-gray-600">Nội dung CK: <span className="font-mono">{transfer.content}</span></p>}
          {transfer.suggestedCustomerCode && (
            <p className="text-sm text-gray-600">
              Khách liên quan: <strong>{transfer.suggestedCustomerName}</strong> ({transfer.suggestedCustomerCode})
              {!transfer.suggestedCustomerHasWallet && ' – khách tại quầy, không có ví'}
            </p>
          )}
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-gray-700 mb-1">Cách xử lý</legend>
            {RESOLUTION_ACTIONS.map((item) => (
              <label key={item.value} className={`flex items-start gap-3 rounded-xl border p-3 cursor-pointer ${action === item.value ? 'border-primary-400 bg-primary-50/60' : 'border-gray-200'}`}>
                <input type="radio" name="transferAction" className="mt-1 accent-primary-600" checked={action === item.value}
                  onChange={() => { setAction(item.value); setError(''); }} />
                <span>
                  <span className="block text-sm font-semibold text-gray-900">{item.label}</span>
                  <span className="block text-xs text-gray-500">{item.hint}</span>
                </span>
              </label>
            ))}
          </fieldset>
          {action === 'wallet' && (
            <Input label="Mã khách hàng nhận tiền" required value={customerCode} placeholder="VD: KH0001"
              onChange={(event) => setCustomerCode(event.target.value)} />
          )}
          {action === 'bank' && (
            <Input label="Mã giao dịch chuyển trả" required value={reference} placeholder="Mã GD trên sao kê ngân hàng"
              onChange={(event) => setReference(event.target.value)} />
          )}
          <Textarea label="Ghi chú xử lý" required rows={2} value={note} maxLength={255}
            placeholder="VD: Khách chuyển sau khi đơn đã huỷ, đã gọi xác nhận"
            onChange={(event) => setNote(event.target.value)} />
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        </div>
      )}
    </Modal>
  );
};

const NeedsActionBadge = () => (
  <span className="inline-flex items-center gap-1 whitespace-nowrap px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700">
    <AlertTriangle className="w-3 h-3" /> Cần xử lý
  </span>
);

/** Every transfer the payment provider reported (reconciliation), and the stray ones the admin settles. */
const TransfersTab = ({ onChanged }) => {
  const toast = useToast();
  const list = useListQuery({
    prefix: 'tr', defaults: { result: '', open: '', from: '', to: '' }, defaultSize: 20,
    fetcher: ({ result, open, from, to, keyword, page, size }, options) => adminWalletApi.transfers({
      result, open: open || undefined, keyword, ...dateRangeParams(from, to), page, size,
    }, options),
  });
  const [viewingId, setViewingId] = useState(null); // transfer shown in the detail window (eye icon)
  const [resolving, setResolving] = useState(null);
  const viewing = list.result?.items.find((event) => event.eventId === viewingId) || null;
  const detailOf = (event) => (
    <div className="space-y-3">
      <DetailFigures items={[
        ['Mã GD cổng', <span key="tx" className="font-mono">{event.providerTransactionId}</span>],
        ['Cổng', event.provider || '—'],
        ['Nội dung', event.content || '—'],
        ['Lệnh nạp / đơn', event.topupCode || event.invoiceCode ? <span key="ref" className="font-mono">{event.topupCode || event.invoiceCode}</span> : '—'],
        ['Khách liên quan', event.suggestedCustomerCode ? `${event.suggestedCustomerName} (${event.suggestedCustomerCode})` : '—'],
        ...(event.resolution ? [
          ['Đã xử lý', event.resolutionLabel],
          ...(event.resolvedCustomerCode ? [['Cộng vào ví', `${event.resolvedCustomerName} (${event.resolvedCustomerCode})`]] : []),
          ...(event.resolutionReference ? [['Mã GD chuyển trả', <span key="back" className="font-mono">{event.resolutionReference}</span>]] : []),
          ['Ghi chú', event.resolutionNote || '—'],
          ['Người xử lý', `${event.resolvedBy || '—'} · ${event.resolvedAt ? formatDateTime(event.resolvedAt, { seconds: false }) : ''}`],
        ] : []),
      ]} />
      {event.needsAction && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 space-y-2">
          <p className="text-sm text-amber-800">Khoản tiền này không khớp lệnh nạp hay đơn nào đang chờ. Hãy cộng vào ví khách hoặc chuyển trả lại.</p>
          <button type="button" onClick={() => { setViewingId(null); setResolving(event); }}
            className="px-3 py-2 rounded-lg bg-primary-600 text-white text-xs font-semibold hover:bg-primary-700">
            Xử lý giao dịch
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div className="list-body space-y-4">
      <div className="bg-white rounded-2xl border border-gray-100 p-4 flex flex-col md:flex-row md:flex-wrap gap-3 md:items-center">
        <SearchBox {...list.search} className="flex-1" placeholder="Tìm theo mã giao dịch ngân hàng, nội dung CK…" ariaLabel="Tìm giao dịch chuyển khoản" />
        <DateRangeFilter from={list.params.from} to={list.params.to} onChange={list.setParams} label="Ngày nhận" />
        <select value={list.params.open} onChange={(event) => list.setParams({ open: event.target.value })} aria-label="Xử lý" className={selectClass}>
          <option value="">Tất cả giao dịch</option>
          <option value="true">Cần xử lý</option>
        </select>
        <select value={list.params.result} onChange={(event) => list.setParams({ result: event.target.value })} aria-label="Kết quả" className={selectClass}>
          <option value="">Tất cả kết quả</option>
          {Object.entries(TRANSFER_RESULT).map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>
      <ListFrame list={list} emptyText="Chưa có giao dịch nào" head={(
        <>
          <th className={th}>Lệnh nạp / đơn</th><th className={`${th} text-right`}>Số tiền</th><th className={th}>Kết quả</th><th className={th}>Nhận lúc</th>
        </>
      )}>
        {list.result?.items.map((event) => {
          const result = TRANSFER_RESULT[event.result] || { label: event.result, className: 'bg-gray-100 text-gray-700' };
          return (
            <tr key={event.eventId} className="transition-colors hover:bg-warm-50/70">
              <td className="px-4 py-3">
                <CellStack primary={<span className="font-mono">{event.topupCode || event.invoiceCode || '—'}</span>}
                  secondary={event.suggestedCustomerName || event.content || null} />
              </td>
              <td className="px-4 py-3 text-right tabular-nums font-semibold"><MoneyText value={event.amount} /></td>
              <td className="px-4 py-3 space-y-1">
                <span className={`inline-flex items-center gap-1.5 whitespace-nowrap px-2.5 py-1 rounded-full text-xs font-semibold ${result.className}`}>
                  <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" aria-hidden="true" />{result.label}
                </span>
                {event.needsAction && <div><NeedsActionBadge /></div>}
                {event.resolution && <p className="text-xs text-emerald-700 inline-flex items-center gap-1"><CheckCircle2 className="w-3 h-3" />{event.resolutionLabel}</p>}
              </td>
              <td className="px-4 py-3"><DateCell value={event.receivedAt} /></td>
              <ViewDetailCell label={event.providerTransactionId} onClick={() => setViewingId(event.eventId)} />
            </tr>
          );
        })}
      </ListFrame>
      <DetailWindow open={Boolean(viewing)} onClose={() => setViewingId(null)}
        title={viewing ? formatCurrency(viewing.amount) : ''} description={viewing?.providerTransactionId}>
        {viewing && detailOf(viewing)}
      </DetailWindow>
      {resolving && <ResolveTransferModal key={resolving.eventId} transfer={resolving} onClose={() => setResolving(null)} onDone={(saved) => {
        setResolving(null);
        toast.success(saved?.resolutionLabel || 'Đã xử lý giao dịch');
        list.reload();
        onChanged();
      }} />}
    </div>
  );
};

/** /admin/wallet — "Ví & giao dịch": what waits (cards), withdrawal requests, top-up orders, incoming transfers. */
const WalletAdmin = () => {
  const [params, setParams] = useSearchParams();
  const tab = TABS.some((item) => item.id === params.get('tab')) ? params.get('tab') : 'withdrawals';
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState(null);

  const loadSummary = useCallback(() => {
    adminWalletApi.summary().then((data) => { setSummary(data); setError(null); }).catch(setError);
  }, []);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  // Only what is waiting shows up as a "to do" chip; each one opens its tab.
  const todo = summary ? [
    { label: 'Rút tiền chờ duyệt', value: summary.pendingWithdrawals, tab: 'withdrawals' },
    { label: 'Đã duyệt, chờ chuyển', value: summary.approvedWithdrawals, hint: formatCurrency(summary.waitingWithdrawalAmount), tab: 'withdrawals' },
    { label: 'Nạp sai số tiền', value: summary.mismatchTopups, tab: 'topups' },
    { label: 'Hoàn tiền chờ chuyển', value: summary.pendingRefunds, hint: formatCurrency(summary.pendingRefundAmount), tab: 'refunds' },
    { label: 'Chuyển khoản lạc', value: summary.openTransfers, hint: `${summary.unmatchedTransfers30Days} không khớp trong 30 ngày`, tab: 'transfers' },
  ].filter((item) => item.value > 0) : [];
  const currentTab = TABS.find((item) => item.id === tab);
  const currentGroup = GROUPS.find((item) => item.id === currentTab.group);
  const groupTabs = TABS.filter((item) => item.group === currentGroup.id);

  return (
    <div className="list-page space-y-5">
      <div>
        <h2 className="text-xl font-bold text-gray-900">Ví & giao dịch</h2>
        <p className="text-sm text-gray-500 mt-1">
          Duyệt rút tiền, xử lý lệnh nạp sai số tiền, đối soát và xử lý chuyển khoản lạc.
          {summary && <> Tổng số dư ví của khách: <strong className="text-gray-900">{formatCurrency(summary.totalWalletBalance)}</strong>.</>}
        </p>
      </div>
      {error ? <ErrorState title="Không tải được số liệu ví" message={error.message} onRetry={loadSummary} /> : (
        <section className="bg-white rounded-2xl border border-gray-100 p-4">
          <h3 className="text-sm font-bold text-gray-900 mb-3">Cần xử lý</h3>
          {todo.length === 0 ? (
            <p className="text-sm text-emerald-700">Không có việc nào cần xử lý lúc này.</p>
          ) : (
            <div className="flex flex-wrap gap-3">
              {todo.map((item) => (
                <button key={item.label} type="button" onClick={() => setParams(item.tab === 'withdrawals' ? {} : { tab: item.tab })}
                  className="flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-left hover:bg-amber-100 transition">
                  <span className="text-xl font-bold text-amber-700 tabular-nums">{item.value}</span>
                  <span>
                    <span className="block text-sm font-medium text-gray-800 flex items-center gap-1"><AlertTriangle className="w-3.5 h-3.5 text-amber-500" />{item.label}</span>
                    {item.hint && <span className="block text-xs text-gray-500">{item.hint}</span>}
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>
      )}
      <div className="space-y-2">
        <div role="tablist" aria-label="Nhóm giao dịch" className="flex gap-1 border-b border-gray-200 overflow-x-auto">
          {GROUPS.map(({ id, label, icon: Icon, first }) => (
            <button key={id} type="button" role="tab" aria-selected={currentGroup.id === id}
              onClick={() => setParams(first === 'withdrawals' ? {} : { tab: first })}
              className={`px-4 py-2.5 text-sm font-semibold inline-flex items-center gap-2 border-b-2 -mb-px whitespace-nowrap ${currentGroup.id === id ? 'border-primary-600 text-primary-700' : 'border-transparent text-gray-500 hover:text-gray-800'}`}>
              <Icon className="w-4 h-4" /> {label}
            </button>
          ))}
        </div>
        {groupTabs.length > 1 && (
          <div role="tablist" aria-label="Loại giao dịch" className="flex gap-2">
            {groupTabs.map(({ id, label }) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setParams(id === 'withdrawals' ? {} : { tab: id })}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap ${tab === id ? 'bg-primary-600 border-primary-600 text-white' : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'}`}>
                {label}
              </button>
            ))}
          </div>
        )}
      </div>
      {tab === 'withdrawals' && <WithdrawalsTab onChanged={loadSummary} />}
      {tab === 'topups' && <TopupsTab onChanged={loadSummary} />}
      {tab === 'returns' && <ReturnRequestsTab onChanged={loadSummary} />}
      {tab === 'refunds' && <RefundsTab onChanged={loadSummary} />}
      {tab === 'transfers' && <TransfersTab onChanged={loadSummary} />}
    </div>
  );
};

export default WalletAdmin;
