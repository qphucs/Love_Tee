import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowDownLeft, ArrowUpRight, BarChart3, ChevronRight, Clock, History, Landmark, Wallet } from 'lucide-react';
import { Button, Card, EmptyState, Skeleton } from '../../components/ui';
import ErrorState from '../../components/shared/ErrorState';
import { TransactionRow } from '../../components/wallet/walletUi';
import formatCurrency from '../../utils/formatCurrency';
import { walletApi } from '../../services/walletApi';

/** /me/wallet — balance, the two main actions, what is waiting, and the latest movements. */
const WalletPage = () => {
  const reduceMotion = useReducedMotion();
  const [wallet, setWallet] = useState(null);
  const [recent, setRecent] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(() => {
    setError(null);
    Promise.all([walletApi.overview(), walletApi.transactions({ size: 5 })])
      .then(([overview, page]) => {
        setWallet(overview);
        setRecent(page.items);
      })
      .catch(setError);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (error) return <ErrorState title="Không tải được Ví LoveTee" message={error.message} onRetry={load} />;

  return (
    <div className="space-y-5">
      <header>
        <h2 className="text-2xl font-bold text-warm-900">Ví LoveTee</h2>
        <p className="text-sm text-warm-600 mt-1">Nạp tiền một lần, thanh toán đơn áo đôi trong một chạm; rút về tài khoản ngân hàng của bạn bất cứ lúc nào.</p>
      </header>

      <motion.section initial={reduceMotion ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
        className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary-600 via-primary-500 to-primary-400 text-white p-6 sm:p-8 shadow-lg shadow-primary-200/60">
        <Wallet className="absolute -right-6 -bottom-6 w-40 h-40 text-white/10" aria-hidden="true" />
        <p className="text-sm font-medium text-white/85">Số dư khả dụng</p>
        {wallet ? (
          <p className="mt-1 text-4xl sm:text-5xl font-bold tabular-nums tracking-tight" aria-live="polite">{formatCurrency(wallet.balance)}</p>
        ) : <Skeleton height="48px" width="60%" className="mt-2 bg-white/30" />}
        {wallet?.demoMode && (
          <p className="mt-2 inline-flex text-xs font-semibold bg-white/20 rounded-full px-2.5 py-1">Chế độ demo: tiền nạp được giả lập</p>
        )}
        <div className="mt-6 flex flex-wrap gap-3 relative">
          <Link to="/me/wallet/topup"
            className="inline-flex items-center gap-2 h-12 px-6 rounded-xl bg-white text-primary-700 font-semibold shadow-sm hover:bg-primary-50 transition">
            <ArrowDownLeft className="w-5 h-5" /> Nạp tiền
          </Link>
          <Link to="/me/wallet/withdraw"
            className="inline-flex items-center gap-2 h-12 px-6 rounded-xl bg-white/15 text-white font-semibold ring-1 ring-white/40 hover:bg-white/25 transition">
            <ArrowUpRight className="w-5 h-5" /> Rút tiền
          </Link>
        </div>
      </motion.section>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[
          { label: 'Đã nạp', value: wallet && formatCurrency(wallet.totalTopup) },
          { label: 'Đã rút về ngân hàng', value: wallet && formatCurrency(wallet.totalWithdrawn) },
          {
            label: 'Đang chờ rút',
            value: wallet && (wallet.pendingWithdrawalCount
              ? `${formatCurrency(wallet.pendingWithdrawalAmount)} · ${wallet.pendingWithdrawalCount} yêu cầu` : 'Không có'),
          },
        ].map((stat) => (
          <Card key={stat.label} padding="sm">
            <p className="text-xs font-medium text-warm-500">{stat.label}</p>
            {stat.value ? <p className="mt-1 text-lg font-bold text-warm-900 tabular-nums">{stat.value}</p> : <Skeleton height="24px" width="70%" className="mt-1" />}
          </Card>
        ))}
      </div>

      {wallet?.pendingTopupCount > 0 && (
        <Link to="/me/wallet/history?tab=topups"
          className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-900 hover:bg-amber-100/70 transition">
          <Clock className="w-5 h-5 shrink-0" />
          <span className="flex-1 text-sm font-medium">Bạn có {wallet.pendingTopupCount} lệnh nạp đang chờ chuyển khoản</span>
          <ChevronRight className="w-4 h-4" />
        </Link>
      )}

      <Card padding="md">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-lg font-bold text-warm-900">Giao dịch gần đây</h3>
          <Link to="/me/wallet/history" className="text-sm font-semibold text-primary-600 hover:text-primary-700 inline-flex items-center gap-1">
            <History className="w-4 h-4" /> Xem tất cả
          </Link>
        </div>
        {!recent ? (
          <div className="mt-3 space-y-3">{[0, 1, 2].map((key) => <Skeleton key={key} height="44px" />)}</div>
        ) : recent.length === 0 ? (
          <EmptyState icon={Wallet} title="Ví còn trống"
            description="Nạp tiền vào ví để thanh toán đơn áo đôi nhanh hơn: không cần chờ shipper thu tiền, hoàn tiền về ví ngay khi đơn bị huỷ."
            action={<Link to="/me/wallet/topup"><Button icon={ArrowDownLeft}>Nạp tiền lần đầu</Button></Link>} />
        ) : (
          <ul className="mt-2 divide-y divide-warm-100">
            {recent.map((transaction) => <TransactionRow key={transaction.transactionId} transaction={transaction} />)}
          </ul>
        )}
      </Card>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Link to="/me/bank-accounts" className="group flex items-center gap-3 rounded-2xl bg-white border border-warm-200/80 p-4 hover:border-primary-200 hover:shadow-sm transition">
          <span className="w-10 h-10 rounded-xl bg-primary-50 text-primary-600 flex items-center justify-center"><Landmark className="w-5 h-5" /></span>
          <span className="flex-1">
            <span className="block font-medium text-warm-900">Tài khoản ngân hàng</span>
            <span className="block text-xs text-warm-500">Nơi nhận tiền khi bạn rút</span>
          </span>
          <ChevronRight className="w-4 h-4 text-warm-400 group-hover:text-primary-500" />
        </Link>
        <Link to="/me/spending" className="group flex items-center gap-3 rounded-2xl bg-white border border-warm-200/80 p-4 hover:border-primary-200 hover:shadow-sm transition">
          <span className="w-10 h-10 rounded-xl bg-primary-50 text-primary-600 flex items-center justify-center"><BarChart3 className="w-5 h-5" /></span>
          <span className="flex-1">
            <span className="block font-medium text-warm-900">Thống kê chi tiêu</span>
            <span className="block text-xs text-warm-500">Bạn đã chi bao nhiêu cho LoveTee</span>
          </span>
          <ChevronRight className="w-4 h-4 text-warm-400 group-hover:text-primary-500" />
        </Link>
      </div>
    </div>
  );
};

export default WalletPage;
