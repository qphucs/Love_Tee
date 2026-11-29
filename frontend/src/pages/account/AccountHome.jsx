import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, Award, Bell, ChevronRight, Gift, Heart, Lightbulb, Package, Paintbrush, Ticket, Wallet } from 'lucide-react';
import { Card, Skeleton } from '../../components/ui';
import ErrorState from '../../components/shared/ErrorState';
import useAuth from '../../hooks/useAuth';
import { myOverviewApi } from '../../services/myAccountApi';
import formatCurrency from '../../utils/formatCurrency';
import { formatDate, formatDateTime } from '../../utils/formatDate';
import { INVOICE_STATUS } from '../../utils/invoiceStatus';

const greeting = () => {
  const hour = new Date().getHours();
  if (hour < 11) return 'Chào buổi sáng';
  if (hour < 14) return 'Chào buổi trưa';
  if (hour < 18) return 'Chào buổi chiều';
  return 'Chào buổi tối';
};

const ORDER_STEPS = [
  { key: 'pending', label: 'Chờ xác nhận' },
  { key: 'processing', label: 'Đang xử lý' },
  { key: 'shipping', label: 'Đang giao' },
  { key: 'completed', label: 'Hoàn thành' },
];

const Tile = ({ to, icon: Icon, label, value, hint }) => (
  <Link to={to} className="group rounded-2xl bg-white border border-warm-200/80 p-4 hover:border-primary-200 hover:shadow-sm transition">
    <span className="flex items-center gap-2 text-sm font-medium text-warm-600">
      <Icon className="w-4 h-4 text-primary-500" /> {label}
    </span>
    <span className="mt-2 block text-2xl font-bold text-warm-900 tabular-nums">{value}</span>
    {hint && <span className="mt-0.5 block text-xs text-warm-500">{hint}</span>}
  </Link>
);

const CoupleBlock = ({ couple }) => {
  if (couple.state === 'active') {
    return (
      <Link to="/me/couple" className="flex items-center gap-4 rounded-2xl bg-gradient-to-br from-primary-50 to-pinky-50 border border-primary-100 p-4 hover:shadow-sm transition">
        <Heart className="w-10 h-10 text-primary-500 fill-primary-200 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-warm-900 truncate">{couple.coupleName} · {couple.loveDays} ngày bên nhau</p>
          <p className="text-sm text-warm-600 truncate">
            Cùng {couple.partnerName}{couple.nextMilestoneName ? ` · còn ${couple.nextMilestoneDaysLeft} ngày tới ${couple.nextMilestoneName}` : ''}
          </p>
        </div>
        <ChevronRight className="w-4 h-4 text-warm-400" />
      </Link>
    );
  }
  const text = couple.state === 'invited'
    ? `Đang chờ ${couple.partnerName || 'người ấy'} chấp nhận lời mời “${couple.coupleName}”`
    : couple.state === 'received'
      ? `Bạn có ${couple.invitationsWaiting} lời mời ghép đôi đang chờ trả lời`
      : 'Ghép đôi bằng ID LoveTee để đếm ngày yêu và nhận quà cột mốc';
  return (
    <Link to="/me/couple" className="flex items-center gap-4 rounded-2xl border border-dashed border-primary-200 p-4 hover:bg-primary-50/40 transition">
      <Heart className="w-10 h-10 text-primary-400 shrink-0" />
      <p className="flex-1 text-sm font-medium text-warm-800">{text}</p>
      <ArrowRight className="w-4 h-4 text-primary-500" />
    </Link>
  );
};

const LoyaltyBlock = ({ loyalty, fallbackPoints = 0 }) => {
  const points = loyalty?.totalPoints ?? fallbackPoints ?? 0;
  const claimable = loyalty?.claimableCount ?? 0;
  return (
    <Link to="/me/points" className="flex items-center gap-4 rounded-2xl bg-white border border-warm-200/80 p-4 hover:border-primary-200 hover:shadow-sm transition">
      <span className="w-10 h-10 rounded-xl bg-primary-50 text-primary-600 flex items-center justify-center shrink-0">
        <Award className="w-5 h-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-warm-900 tabular-nums">
          {Number(points).toLocaleString('vi-VN')} điểm tích lũy{loyalty?.tierName ? ` · ${loyalty.tierName}` : ''}
        </p>
        <p className="text-sm text-warm-600 truncate">
          {claimable > 0
            ? `Có ${claimable} nhiệm vụ đã hoàn thành chờ nhận thưởng`
            : !loyalty?.checkedInToday
              ? 'Điểm danh hôm nay để nhận +10 điểm thưởng'
              : 'Mua đơn hàng mới để tích 1 điểm / 10.000 ₫'}
        </p>
      </div>
      <ChevronRight className="w-4 h-4 text-warm-400 shrink-0" />
    </Link>
  );
};

/** /me — "Tổng quan": greeting, the numbers that matter, latest orders, couple and what to do next. */
const AccountHome = () => {
  const { user } = useAuth();
  const reduceMotion = useReducedMotion();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(() => {
    setError(null);
    myOverviewApi.get().then(setData).catch(setError);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-5">
      <header>
        <h2 className="text-2xl font-bold text-warm-900">{greeting()}, {user?.fullName?.split(' ').slice(-1)[0] || 'bạn'}!</h2>
        <p className="text-sm text-warm-600 mt-1">
          {data?.profile?.memberSince ? `Thành viên LoveTee từ ${formatDate(data.profile.memberSince)}.` : 'Tất cả về tài khoản của bạn ở một chỗ.'}
        </p>
      </header>

      {error ? <ErrorState title="Không tải được tổng quan" message={error.message} onRetry={load} /> : !data ? (
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">{[0, 1, 2, 3].map((key) => <Card key={key} padding="sm"><Skeleton height="64px" /></Card>)}</div>
      ) : (
        <motion.div initial={reduceMotion ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
            <Tile to="/me/wallet" icon={Wallet} label="Ví LoveTee" value={formatCurrency(data.wallet.balance)}
              hint={data.wallet.pendingWithdrawals ? `${data.wallet.pendingWithdrawals} yêu cầu rút đang chờ` : 'Nạp, rút, thanh toán'} />
            <Tile to="/me/vouchers" icon={Ticket} label="Voucher" value={data.vouchers.available}
              hint={data.vouchers.expiringSoon ? `${data.vouchers.expiringSoon} sắp hết hạn trong 7 ngày` : 'Đang dùng được'} />
            <Tile to="/me/notifications" icon={Bell} label="Thông báo" value={data.unreadNotifications} hint="Chưa đọc" />
            <Tile to="/me/custom" icon={Paintbrush} label="Áo custom" value={data.openCustomInquiries} hint="Yêu cầu chờ xác nhận" />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <LoyaltyBlock loyalty={data.loyalty} fallbackPoints={user?.totalPoints} />
            <CoupleBlock couple={data.couple} />
          </div>

          <Card padding="md">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-lg font-bold text-warm-900">Đơn mua</h3>
              <Link to="/me/orders" className="text-sm font-semibold text-primary-600 hover:text-primary-700">Xem tất cả</Link>
            </div>
            <div className="mt-3 grid grid-cols-4 gap-2">
              {ORDER_STEPS.map((step) => (
                <Link key={step.key} to={`/me/orders?tab=${step.key}`}
                  className="rounded-xl bg-warm-50 hover:bg-primary-50 p-3 text-center transition">
                  <span className="block text-xl font-bold text-warm-900 tabular-nums">{data.orders.counts[step.key]}</span>
                  <span className="block text-[11px] sm:text-xs text-warm-600">{step.label}</span>
                </Link>
              ))}
            </div>
            {data.orders.recent.length > 0 ? (
              <ul className="mt-4 divide-y divide-warm-100">
                {data.orders.recent.map((order) => (
                  <li key={order.invoiceId}>
                    <Link to={`/me/orders/${order.invoiceId}`} className="flex items-center gap-3 py-3 group">
                      <Package className="w-5 h-5 text-warm-400 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-warm-900 truncate">
                          <span className="font-mono">{order.invoiceCode}</span> · {order.lines[0]?.productName}{order.lines.length + order.moreLines > 1 ? ' …' : ''}
                        </p>
                        <p className="text-xs text-warm-500">{formatDateTime(order.createdAt, { seconds: false })} · {formatCurrency(order.grandTotal)}</p>
                      </div>
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${(INVOICE_STATUS[order.invoiceStatus] || INVOICE_STATUS.pending).badge}`}>
                        {order.statusLabel}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 text-sm text-warm-600">Chưa có đơn nào. <Link to="/products" className="text-primary-600 font-semibold hover:underline">Chọn áo đôi đầu tiên</Link></p>
            )}
          </Card>

          {data.suggestions.length > 0 && (
            <Card padding="md">
              <h3 className="text-lg font-bold text-warm-900 inline-flex items-center gap-2"><Lightbulb className="w-5 h-5 text-amber-500" /> Gợi ý cho bạn</h3>
              <ul className="mt-3 grid grid-cols-1 md:grid-cols-3 gap-3">
                {data.suggestions.map((item) => (
                  <li key={item.key}>
                    <Link to={item.to} className="block h-full rounded-xl border border-warm-200/80 p-3 hover:border-primary-200 hover:bg-primary-50/30 transition">
                      <span className="font-semibold text-warm-900 inline-flex items-center gap-1.5"><Gift className="w-4 h-4 text-primary-500" /> {item.title}</span>
                      <span className="mt-1 block text-xs text-warm-600 leading-relaxed">{item.description}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </motion.div>
      )}
    </div>
  );
};

export default AccountHome;
