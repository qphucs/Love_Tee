import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowDownLeft, ArrowUpRight, ChevronRight, History } from 'lucide-react';
import { Button, Card, EmptyState, Input, PAGE_SIZES, Pagination, Select, Skeleton, Tabs } from '../../components/ui';
import ErrorState from '../../components/shared/ErrorState';
import { TopupBadge, TransactionRow, WithdrawalBadge } from '../../components/wallet/walletUi';
import { TRANSACTION_TYPES } from '../../components/wallet/walletConstants';
import useConfirm from '../../hooks/useConfirm';
import useToast from '../../hooks/useToast';
import formatCurrency from '../../utils/formatCurrency';
import { formatDateTime } from '../../utils/formatDate';
import { walletApi } from '../../services/walletApi';

const TABS = [
  { id: 'transactions', label: 'Giao dịch' },
  { id: 'topups', label: 'Lệnh nạp' },
  { id: 'withdrawals', label: 'Yêu cầu rút' },
];

/** One paged list: loads `fetchPage(page, size)` and renders rows; reload() after an action. */
const usePaged = (fetchPage) => {
  const [page, setPage] = useState(0);
  const [size, setSizeState] = useState(PAGE_SIZES[0]);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const reload = useCallback(() => {
    setError(null);
    fetchPage(page, size).then(setResult).catch(setError);
  }, [fetchPage, page, size]);
  useEffect(() => {
    reload();
  }, [reload]);
  const setSize = useCallback((value) => { setSizeState(value); setPage(0); }, []);
  return { page, setPage, setSize, result, error, reload };
};

const ListSkeleton = () => <div className="space-y-3 p-4">{[0, 1, 2, 3].map((key) => <Skeleton key={key} height="44px" />)}</div>;

const TransactionsTab = () => {
  const [type, setType] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const fetchPage = useCallback((page, size) => walletApi.transactions({ type, from, to, page, size }), [type, from, to]);
  const { setPage, setSize, result, error, reload } = usePaged(fetchPage);
  const filter = (setter) => (event) => { setter(event.target.value); setPage(0); };

  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 border-b border-warm-100">
        <Select label="Loại giao dịch" value={type} onChange={filter(setType)}
          options={[{ value: '', label: 'Tất cả' }, ...TRANSACTION_TYPES.map(({ value, label }) => ({ value, label }))]} />
        <Input label="Từ ngày" type="date" value={from} max={to || undefined} onChange={filter(setFrom)} />
        <Input label="Đến ngày" type="date" value={to} min={from || undefined} onChange={filter(setTo)} />
      </div>
      {error ? <div className="p-4"><ErrorState title="Không tải được lịch sử" message={error.message} onRetry={reload} /></div>
        : !result ? <ListSkeleton />
          : result.items.length === 0 ? (
            <EmptyState icon={History} title="Không có giao dịch"
              description={type || from || to ? 'Không có giao dịch nào khớp bộ lọc.' : 'Tất cả khoản tiền vào và ra khỏi ví sẽ hiện ở đây.'} />
          ) : (
            <ul className="px-4 divide-y divide-warm-100">
              {result.items.map((transaction) => <TransactionRow key={transaction.transactionId} transaction={transaction} />)}
            </ul>
          )}
      {result && <Pagination page={result.page} size={result.size} totalItems={result.totalItems} totalPages={result.totalPages} onPageChange={setPage} onSizeChange={setSize} />}
    </>
  );
};

const TopupsTab = () => {
  const fetchPage = useCallback((page, size) => walletApi.topups({ page, size }), []);
  const { setPage, setSize, result, error, reload } = usePaged(fetchPage);
  if (error) return <div className="p-4"><ErrorState title="Không tải được lệnh nạp" message={error.message} onRetry={reload} /></div>;
  if (!result) return <ListSkeleton />;
  if (result.items.length === 0) {
    return <EmptyState icon={ArrowDownLeft} title="Chưa có lệnh nạp" description="Nạp tiền để thanh toán đơn hàng trong một chạm."
      action={<Link to="/me/wallet/topup"><Button>Nạp tiền</Button></Link>} />;
  }
  return (
    <>
      <ul className="px-4 divide-y divide-warm-100">
        {result.items.map((topup) => (
          <li key={topup.topupId}>
            <Link to={`/me/wallet/topups/${topup.topupId}`} className="flex items-center gap-3 py-3 group">
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-warm-900"><span className="font-mono">{topup.topupCode}</span> · {formatCurrency(topup.amount)}</p>
                <p className="text-xs text-warm-500">{formatDateTime(topup.createdAt, { seconds: false })}{topup.latePayment ? ' · tiền về sau hạn' : ''}</p>
              </div>
              <TopupBadge topup={topup} />
              <ChevronRight className="w-4 h-4 text-warm-400 group-hover:text-primary-500" />
            </Link>
          </li>
        ))}
      </ul>
      <Pagination page={result.page} size={result.size} totalItems={result.totalItems} totalPages={result.totalPages} onPageChange={setPage} onSizeChange={setSize} />
    </>
  );
};

const WithdrawalsTab = () => {
  const confirm = useConfirm();
  const toast = useToast();
  const fetchPage = useCallback((page, size) => walletApi.withdrawals({ page, size }), []);
  const { setPage, setSize, result, error, reload } = usePaged(fetchPage);
  if (error) return <div className="p-4"><ErrorState title="Không tải được yêu cầu rút" message={error.message} onRetry={reload} /></div>;
  if (!result) return <ListSkeleton />;
  if (result.items.length === 0) {
    return <EmptyState icon={ArrowUpRight} title="Chưa có yêu cầu rút" description="Rút tiền từ ví về tài khoản ngân hàng đứng tên bạn."
      action={<Link to="/me/wallet/withdraw"><Button variant="outline">Rút tiền</Button></Link>} />;
  }
  const cancel = (withdrawal) => confirm({
    title: `Huỷ yêu cầu rút ${withdrawal.withdrawalCode}?`,
    message: `${formatCurrency(withdrawal.amount)} sẽ được hoàn lại vào ví ngay.`,
    confirmText: 'Huỷ yêu cầu',
    tone: 'danger',
    onConfirm: async () => {
      await walletApi.cancelWithdrawal(withdrawal.withdrawalId);
      toast.success('Đã huỷ yêu cầu rút, tiền đã về ví');
      reload();
    },
  });
  return (
    <>
      <ul className="px-4 divide-y divide-warm-100">
        {result.items.map((withdrawal) => (
          <li key={withdrawal.withdrawalId} className="py-3 flex flex-col sm:flex-row sm:items-center gap-2">
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-warm-900"><span className="font-mono">{withdrawal.withdrawalCode}</span> · {formatCurrency(withdrawal.amount)}</p>
              <p className="text-xs text-warm-500">
                {withdrawal.bankName} {withdrawal.accountNumberMasked} · {formatDateTime(withdrawal.createdAt, { seconds: false })}
                {withdrawal.transferReference ? ` · mã GD ${withdrawal.transferReference}` : ''}
              </p>
              {withdrawal.rejectReason && <p className="text-xs text-danger-600 mt-0.5">Lý do: {withdrawal.rejectReason}</p>}
            </div>
            <div className="flex items-center gap-2">
              <WithdrawalBadge withdrawal={withdrawal} />
              {withdrawal.status === 'pending' && (
                <Button size="sm" variant="ghost" className="text-danger-600 hover:bg-danger-50" onClick={() => cancel(withdrawal)}>Huỷ</Button>
              )}
            </div>
          </li>
        ))}
      </ul>
      <Pagination page={result.page} size={result.size} totalItems={result.totalItems} totalPages={result.totalPages} onPageChange={setPage} onSizeChange={setSize} />
    </>
  );
};

/** /me/wallet/history — every movement of the wallet, the top-up orders and the withdrawal requests. */
const WalletHistoryPage = () => {
  const [params, setParams] = useSearchParams();
  const tab = TABS.some((item) => item.id === params.get('tab')) ? params.get('tab') : 'transactions';
  return (
    <div className="space-y-5">
      <Link to="/me/wallet" className="inline-flex items-center gap-1 text-sm text-warm-600 hover:text-primary-600">
        <ArrowLeft className="w-4 h-4" /> Ví LoveTee
      </Link>
      <h2 className="text-2xl font-bold text-warm-900">Lịch sử ví</h2>
      <Card>
        <Tabs tabs={TABS} activeId={tab} onChange={(id) => setParams(id === 'transactions' ? {} : { tab: id }, { replace: true })} className="px-2" />
        {tab === 'transactions' && <TransactionsTab />}
        {tab === 'topups' && <TopupsTab />}
        {tab === 'withdrawals' && <WithdrawalsTab />}
      </Card>
    </div>
  );
};

export default WalletHistoryPage;
