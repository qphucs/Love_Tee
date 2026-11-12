import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, Calculator, Clock, DollarSign, Download, Heart, Paintbrush, RotateCcw, ShoppingBag, Ticket, TrendingDown, TrendingUp, Truck, Users, Wallet } from 'lucide-react';
import Loading from '../../components/shared/Loading';
import ErrorState from '../../components/shared/ErrorState';
import MoneyText from '../../components/shared/MoneyText';
import { StatusBadge as InvoiceStatusBadge } from '../../components/invoices/InvoiceDrawer';
import { CHANNEL_LABELS } from '../../components/invoices/invoiceLabels';
import { adminDashboardApi } from '../../services/adminApi';
import adminWalletApi from '../../services/adminWalletApi';
import { formatCurrency } from '../../utils/formatCurrency';
import { formatDate, formatDateTime } from '../../utils/formatDate';
import useToast from '../../hooks/useToast';
import { checkAnniversaryMilestone } from '../../utils/milestoneChecker';
import { getSavedAnniversaryDate } from '../../components/loveday/LoveDayCounter';

const RANGES = [
  { key: '7d', label: '7 ngày qua', previous: 'so với 7 ngày trước' },
  { key: '30d', label: '30 ngày qua', previous: 'so với 30 ngày trước' },
  { key: '12m', label: '12 tháng qua', previous: 'so với 12 tháng trước' },
];

/** "+12,5%" against the previous period; null when there is nothing to compare with. */
const trendOf = (current, previous) => {
  const now = Number(current || 0);
  const before = Number(previous || 0);
  if (before === 0) return now === 0 ? 0 : null;
  return ((now - before) / before) * 100;
};

const Trend = ({ current, previous, label }) => {
  const value = trendOf(current, previous);
  if (value === null) return <p className="text-xs text-gray-500">Kỳ trước chưa có số liệu</p>;
  const up = value >= 0;
  const Icon = up ? TrendingUp : TrendingDown;
  return (
    <p className={`flex items-center text-xs font-medium gap-1 ${up ? 'text-green-600' : 'text-red-600'}`}>
      <Icon className="w-4 h-4" /> {up ? '+' : ''}{value.toFixed(1).replace('.', ',')}% {label}
    </p>
  );
};

const Card = ({ title, value, icon, color, children }) => (
  <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 flex items-start justify-between gap-3">
    <div className="min-w-0">
      <p className="text-sm font-medium text-gray-500 mb-1">{title}</p>
      <div className="text-2xl font-bold text-gray-900 mb-2">{value}</div>
      {children}
    </div>
    <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${color}`}>{icon}</div>
  </div>
);

/** yyyy-MM-dd of the last day of the month of a yyyy-MM-dd date. */
const endOfMonth = (date) => {
  const [year, month] = date.split('-').map(Number);
  const last = new Date(year, month, 0).getDate();
  return `${date.slice(0, 7)}-${String(last).padStart(2, '0')}`;
};

/**
 * The invoices behind one bar of the revenue chart: completed and paid on that day (month), of one channel, filtered on
 * the completion date like the revenue itself, so the list adds up to the bar.
 */
const invoicesOf = (point, channel, monthly) => {
  const params = new URLSearchParams({
    channel, status: 'completed', dateBy: 'completed', from: point.date, to: monthly ? endOfMonth(point.date) : point.date,
  });
  if (channel === 'online') params.set('payment', 'paid');
  return `/admin/invoices?${params}`;
};

/** Paid revenue per day / month, online and counter stacked; a click on a part opens its invoices. */
const RevenueChart = ({ points, monthly }) => {
  const navigate = useNavigate();
  const max = Math.max(1, ...points.map((point) => Number(point.online) + Number(point.pos)));
  const step = Math.ceil(points.length / 10); // at most ~10 labels under the bars
  return (
    <div>
      <div className="h-56 flex items-end gap-1 pb-2 border-b border-gray-100" role="img"
        aria-label={`Doanh thu theo ${points.length > 12 ? 'ngày' : 'kỳ'}: cao nhất ${formatCurrency(max)}`}>
        {points.map((point) => {
          const online = Number(point.online);
          const pos = Number(point.pos);
          return (
            <div key={point.date} className="flex-1 h-full flex flex-col justify-end group relative"
              title={`${point.label}: ${formatCurrency(online + pos)} (online ${formatCurrency(online)}, tại quầy ${formatCurrency(pos)}). Bấm để xem hoá đơn.`}>
              {online > 0 && (
                <button type="button" onClick={() => navigate(invoicesOf(point, 'online', monthly))}
                  aria-label={`Hoá đơn online ${point.label}: ${formatCurrency(online)}`}
                  className="w-full bg-primary-500 rounded-t hover:bg-primary-700 cursor-pointer" style={{ height: `${(online / max) * 100}%` }} />
              )}
              {pos > 0 && (
                <button type="button" onClick={() => navigate(invoicesOf(point, 'pos', monthly))}
                  aria-label={`Hoá đơn tại quầy ${point.label}: ${formatCurrency(pos)}`}
                  className={`w-full bg-pinky-300 hover:bg-pinky-200 cursor-pointer ${online > 0 ? '' : 'rounded-t'}`} style={{ height: `${(pos / max) * 100}%` }} />
              )}
            </div>
          );
        })}
      </div>
      <div className="flex gap-1 mt-2 text-[10px] text-gray-400">
        {points.map((point, index) => (
          <span key={point.date} className="flex-1 text-center truncate">{index % step === 0 ? point.label : ''}</span>
        ))}
      </div>
      <div className="flex flex-wrap gap-4 mt-3 text-xs text-gray-600">
        <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-primary-500" /> Online</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-pinky-300" /> Tại quầy</span>
        <span className="text-gray-400">Bấm vào cột để xem các hoá đơn tạo nên số đó.</span>
      </div>
    </div>
  );
};

/**
 * Net revenue calculation breakdown (Bảng phép tính doanh thu thuần).
 * Clean, modern financial waterfall layout with operators, item icons, breakdown percentages,
 * and a prominent Net Revenue highlight block.
 */
const NetRevenueCard = ({ net }) => {
  const goods = Number(net.goods) || 0;
  const shipping = Number(net.shipping) || 0;
  const gross = Number(net.gross) || (goods + shipping) || 1;
  const discounts = Number(net.discounts) || 0;
  const refunds = Number(net.refunds) || 0;
  const netAmount = Number(net.net) || (gross - discounts - refunds);
  const refundedCount = Number(net.refundedInvoices) || 0;

  const netPercent = Math.max(0, Math.min(100, Math.round((netAmount / gross) * 100)));
  const discountPercent = Math.max(0, Math.min(100, Math.round((discounts / gross) * 100)));
  const refundPercent = Math.max(0, Math.min(100, Math.round((refunds / gross) * 100)));

  const rows = [
    {
      id: 'goods',
      op: '+',
      opBg: 'bg-slate-100 text-slate-700 border border-slate-200/80',
      icon: ShoppingBag,
      label: 'Tiền hàng',
      subtitle: 'Doanh số bán sản phẩm',
      value: goods,
      pct: Math.round((goods / gross) * 100),
      type: 'base',
    },
    {
      id: 'shipping',
      op: '+',
      opBg: 'bg-emerald-50 text-emerald-700 border border-emerald-200/80',
      icon: Truck,
      label: 'Phí vận chuyển',
      subtitle: 'Khách thanh toán cước ship',
      value: shipping,
      pct: Math.round((shipping / gross) * 100),
      type: 'add',
    },
    {
      id: 'discounts',
      op: '−',
      opBg: 'bg-rose-50 text-rose-700 border border-rose-200/80',
      icon: Ticket,
      label: 'Giảm giá (voucher)',
      subtitle: 'Ưu đãi khuyến mãi & Love Day',
      value: discounts,
      pct: Math.round((discounts / gross) * 100),
      type: 'minus',
    },
    {
      id: 'refunds',
      op: '−',
      opBg: 'bg-amber-50 text-amber-700 border border-amber-200/80',
      icon: RotateCcw,
      label: 'Hoàn tiền',
      subtitle: `${refundedCount} hoá đơn hoàn trả`,
      value: refunds,
      pct: Math.round((refunds / gross) * 100),
      type: 'minus',
    },
  ];

  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm border border-warm-200/80 flex flex-col justify-between">
      <div>
        {/* Header with Title and Formula Tag */}
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-primary-50 text-primary-600 flex items-center justify-center font-bold">
              <Calculator className="w-4 h-4" />
            </span>
            <h3 className="font-bold text-warm-900 text-base">Doanh thu thuần</h3>
          </div>
          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-warm-100 text-warm-700 border border-warm-200/60 font-mono shrink-0">
            Gộp − Voucher − Hoàn
          </span>
        </div>

        <p className="text-xs text-warm-500 mb-4 leading-relaxed">
          Doanh thu gộp − giảm giá − hàng bán bị trả lại (hoàn tiền), theo ngày hoàn thành đơn.
        </p>

        {/* Visual Composition Stacked Bar */}
        <div className="mb-4 bg-warm-50/70 p-3 rounded-xl border border-warm-100">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="font-medium text-warm-600">Phân bổ tỷ trọng:</span>
            <span className="font-semibold text-primary-600">{netPercent}% thực thu</span>
          </div>
          <div className="h-2.5 w-full bg-warm-200/60 rounded-full overflow-hidden flex">
            <div
              style={{ width: `${netPercent}%` }}
              className="h-full bg-primary-600 transition-all duration-500 rounded-l-full"
              title={`Doanh thu thuần: ${netPercent}%`}
            />
            {discountPercent > 0 && (
              <div
                style={{ width: `${discountPercent}%` }}
                className="h-full bg-rose-400 transition-all duration-500"
                title={`Voucher: ${discountPercent}%`}
              />
            )}
            {refundPercent > 0 && (
              <div
                style={{ width: `${refundPercent}%` }}
                className="h-full bg-amber-400 transition-all duration-500 rounded-r-full"
                title={`Hoàn tiền: ${refundPercent}%`}
              />
            )}
          </div>
          <div className="flex items-center gap-4 mt-2 text-[11px] text-warm-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-primary-600" /> Thực thu ({netPercent}%)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-rose-400" /> Voucher ({discountPercent}%)
            </span>
            {refundPercent > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-amber-400" /> Hoàn tiền ({refundPercent}%)
              </span>
            )}
          </div>
        </div>

        {/* Breakdown Calculation Rows */}
        <div className="space-y-1.5 mb-4">
          {rows.map((row) => {
            const Icon = row.icon;
            return (
              <div
                key={row.id}
                className="flex items-center justify-between p-2 rounded-xl hover:bg-warm-50/80 transition-colors border border-transparent hover:border-warm-200/60"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {/* Operator badge */}
                  {row.op ? (
                    <span
                      className={`w-6 h-6 rounded-lg flex items-center justify-center font-mono font-bold text-xs shrink-0 ${row.opBg}`}
                    >
                      {row.op}
                    </span>
                  ) : (
                    <span className="w-6 h-6 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center font-mono font-bold text-[10px] shrink-0">
                      Gốc
                    </span>
                  )}

                  <div className="w-6 h-6 rounded-lg bg-warm-100/80 flex items-center justify-center text-warm-500 shrink-0">
                    <Icon className="w-3.5 h-3.5" />
                  </div>

                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-warm-900 truncate">
                      {row.label}
                    </p>
                    <p className="text-[11px] text-warm-500 truncate">{row.subtitle}</p>
                  </div>
                </div>

                <div className="text-right shrink-0 pl-3">
                  <p
                    className={`text-sm font-bold tabular-nums font-mono ${
                      row.type === 'minus' && row.value > 0
                        ? 'text-rose-600'
                        : row.type === 'add' && row.value > 0
                        ? 'text-emerald-600'
                        : 'text-warm-900'
                    }`}
                  >
                    {row.type === 'minus' && row.value > 0 ? '−' : row.type === 'add' && row.value > 0 ? '+' : ''}
                    <MoneyText value={row.value} />
                  </p>
                  <p className="text-[11px] text-warm-400 tabular-nums">
                    {row.pct > 0 ? `${row.pct}% tổng` : '0%'}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Prominent Net Revenue Result Box */}
      <div className="mt-1 rounded-xl bg-gradient-to-br from-primary-50/90 via-warm-50 to-pinky-50/60 p-3.5 border border-primary-200/80 shadow-2xs">
        <div className="flex items-center justify-between mb-1">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-lg bg-primary-600 text-white flex items-center justify-center font-bold font-mono text-xs shadow-xs">
              =
            </span>
            <span className="font-bold text-warm-900 text-sm">Doanh thu thuần</span>
          </div>
          <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-primary-100 text-primary-700 border border-primary-200/60">
            Giữ lại {netPercent}%
          </span>
        </div>

        <div className="flex items-baseline justify-between mt-1.5 pt-1.5 border-t border-primary-100/80">
          <span className="text-xs text-warm-600">Thực thu ghi nhận:</span>
          <span className="text-2xl font-extrabold text-primary-700 tabular-nums font-mono tracking-tight">
            <MoneyText value={netAmount} />
          </span>
        </div>
      </div>
    </div>
  );
};

/** LoveTee's own figures: what couples buy and what the Love Day vouchers cost. */
const CoupleRevenueCard = ({ couples, net }) => {
  const share = Number(net) > 0 ? (Number(couples.revenue) / Number(net)) * 100 : 0;
  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
      <h3 className="font-bold text-gray-900 mb-1 flex items-center gap-2"><Heart className="w-5 h-5 text-primary-600" /> Cặp đôi & Love Day</h3>
      <p className="text-xs text-gray-500 mb-4">Đơn của khách đang có cặp đôi (đã ghép đôi lúc đơn hoàn thành).</p>
      <p className="text-2xl font-bold text-gray-900"><MoneyText value={couples.revenue} /></p>
      <p className="text-xs text-gray-500 mb-2">{couples.invoices} hoá đơn · {share.toFixed(1).replace('.', ',')}% doanh thu thuần</p>
      <div className="h-2.5 bg-gray-100 rounded-full overflow-hidden mb-5">
        <div className="h-full bg-primary-600 rounded-full" style={{ width: `${Math.min(100, share)}%` }} />
      </div>
      <dl className="grid grid-cols-2 gap-3 text-sm">
        <div className="bg-gray-50 rounded-xl p-3">
          <dt className="text-xs text-gray-500">Lượt dùng voucher Love Day</dt>
          <dd className="font-bold text-gray-900 text-lg">{couples.loveDayVoucherUses}</dd>
        </div>
        <div className="bg-gray-50 rounded-xl p-3">
          <dt className="text-xs text-gray-500">Tiền giảm Love Day</dt>
          <dd className="font-bold text-gray-900 text-lg"><MoneyText value={couples.loveDayDiscount} /></dd>
        </div>
      </dl>
    </div>
  );
};

/** Ví LoveTee: withdrawal requests waiting for the admin and top-ups to settle (links to "Ví & giao dịch"). */
const WalletCard = () => {
  const [summary, setSummary] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    adminWalletApi.summary({ signal: controller.signal, silent: true }).then(setSummary).catch(() => {});
    return () => controller.abort();
  }, []);
  if (!summary) return null;
  const waiting = summary.pendingWithdrawals + summary.approvedWithdrawals;
  const urgent = waiting > 0 || summary.mismatchTopups > 0;
  return (
    <Link to="/admin/wallet" className={`flex flex-col sm:flex-row sm:items-center gap-4 rounded-2xl border p-5 bg-white hover:shadow-sm transition ${urgent ? 'border-amber-300' : 'border-gray-100'}`}>
      <span className={`w-12 h-12 rounded-xl flex items-center justify-center ${urgent ? 'bg-amber-50 text-amber-600' : 'bg-emerald-50 text-emerald-600'}`}>
        <Wallet className="w-6 h-6" />
      </span>
      <div className="flex-1">
        <p className="font-semibold text-gray-900">
          {waiting > 0 ? `${waiting} yêu cầu rút tiền đang chờ (${formatCurrency(summary.waitingWithdrawalAmount)})` : 'Không có yêu cầu rút tiền đang chờ'}
        </p>
        <p className="text-sm text-gray-500">
          {summary.pendingWithdrawals} chờ duyệt · {summary.approvedWithdrawals} đã duyệt chờ chuyển
          {summary.mismatchTopups > 0 ? ` · ${summary.mismatchTopups} lệnh nạp sai số tiền` : ''} · tổng số dư ví khách {formatCurrency(summary.totalWalletBalance)}
        </p>
      </div>
      <span className="text-sm font-semibold text-primary-600">Mở Ví & giao dịch</span>
    </Link>
  );
};

/** /admin — real figures of the one shop: online orders and counter sales together. */
const Dashboard = () => {
  const [range, setRange] = useState('7d');
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const toast = useToast();

  const exportExcel = async () => {
    setExporting(true);
    try {
      await adminDashboardApi.exportExcel(range);
      toast.success('Đã xuất báo cáo doanh thu ra Excel');
    } catch {
      // apiClient already showed the error
    } finally {
      setExporting(false);
    }
  };

  const load = useCallback((signal) => {
    setLoading(true);
    setError(null);
    adminDashboardApi.getOverview(range, { signal, silent: true })
      .then(setData)
      .catch((err) => { if (!err?.aborted) setError(err); })
      .finally(() => { if (!signal?.aborted) setLoading(false); });
  }, [range]);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  useEffect(() => {
    const savedDate = getSavedAnniversaryDate();
    if (savedDate) {
      checkAnniversaryMilestone(savedDate);
    }
  }, []);

  if (error && !data) return <ErrorState title="Không tải được số liệu tổng quan" message={error.message} onRetry={() => load()} />;
  if (!data) return <Loading text="Đang tải số liệu..." />;

  const { kpis } = data;
  const previous = RANGES.find((item) => item.key === data.range)?.previous || 'so với kỳ trước';
  const pending = data.onlineOrdersByStatus.find((item) => item.status === 'pending')?.count || 0;
  const maxStatus = Math.max(1, ...data.onlineOrdersByStatus.map((item) => item.count));

  return (
    <div className={`space-y-6 ${loading ? 'opacity-70' : ''}`}>
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Tổng quan cửa hàng</h2>
          <p className="text-sm text-gray-500 mt-1">
            Từ {formatDate(data.from)} đến {formatDate(data.to)}. Doanh thu tính đơn đã hoàn thành và đã thanh toán (online + tại quầy), theo ngày hoàn thành.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <select value={range} onChange={(event) => setRange(event.target.value)} aria-label="Khoảng thời gian"
            className="bg-white border border-gray-200 rounded-xl px-3 py-2 text-sm">
            {RANGES.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
          </select>
          <button type="button" onClick={exportExcel} disabled={exporting}
            className="px-4 py-2 bg-white border border-gray-200 text-gray-700 rounded-xl text-sm font-medium flex items-center gap-2 hover:bg-gray-50 shadow-sm disabled:opacity-60">
            <Download className="w-4 h-4 text-gray-500" /> {exporting ? 'Đang xuất...' : 'Xuất Excel'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Card title="Doanh thu thuần" value={<MoneyText value={kpis.revenue} />} color="bg-green-50" icon={<DollarSign className="w-6 h-6 text-green-500" />}>
          <Trend current={kpis.revenue} previous={kpis.previousRevenue} label={previous} />
        </Card>
        <Card title="Số đơn (không tính huỷ)" value={kpis.orders} color="bg-blue-50" icon={<ShoppingBag className="w-6 h-6 text-blue-500" />}>
          <Trend current={kpis.orders} previous={kpis.previousOrders} label={previous} />
        </Card>
        <Card title="Đơn online chờ xác nhận" value={kpis.pendingOnlineOrders} color="bg-amber-50" icon={<Clock className="w-6 h-6 text-amber-500" />}>
          <Link to="/admin/invoices?status=pending&channel=online" className="text-xs font-medium text-primary-600 hover:underline">Xử lý ngay</Link>
        </Card>
        <Card title="Cặp đôi mới" value={kpis.newCouples} color="bg-pink-50" icon={<Users className="w-6 h-6 text-pink-500" />}>
          <Trend current={kpis.newCouples} previous={kpis.previousNewCouples} label={previous} />
        </Card>
      </div>

      <WalletCard />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <NetRevenueCard net={data.netRevenue} />
        <CoupleRevenueCard couples={data.coupleRevenue} net={data.netRevenue.net} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
          <h3 className="font-bold text-gray-900 mb-4">Doanh thu theo {data.range === '12m' ? 'tháng' : 'ngày'}</h3>
          <RevenueChart points={data.revenue} monthly={data.range === '12m'} />
        </div>

        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
          <h3 className="font-bold text-gray-900 mb-4">Đơn online theo trạng thái</h3>
          <ul className="space-y-2.5 text-sm">
            {data.onlineOrdersByStatus.map((item) => (
              <li key={item.status}>
                <Link to={`/admin/invoices?status=${item.status}&channel=online`} className="block hover:bg-gray-50 rounded-lg -mx-2 px-2 py-1">
                  <div className="flex justify-between"><span className="text-gray-600">{item.label}</span><span className="font-semibold text-gray-900">{item.count}</span></div>
                  <div className="h-1.5 bg-gray-100 rounded-full mt-1"><div className="h-1.5 bg-primary-400 rounded-full" style={{ width: `${(item.count / maxStatus) * 100}%` }} /></div>
                </Link>
              </li>
            ))}
          </ul>
          {pending > 0 && <p className="mt-3 text-xs text-amber-700">{pending} đơn đang giữ hàng đang có cho tới khi xác nhận.</p>}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
          <h3 className="font-bold text-gray-900 mb-1">Sản phẩm bán chạy</h3>
          <p className="text-xs text-gray-500 mb-4">Đơn đã hoàn thành trong kỳ. Tiền hàng tính trước giảm giá và phí ship.</p>
          {data.topProducts.length === 0 ? <p className="text-sm text-gray-500">Chưa có sản phẩm nào được bán trong kỳ.</p> : (
            <ol className="space-y-3 text-sm">
              {data.topProducts.map((product, index) => (
                <li key={product.productId} className="flex items-center gap-3">
                  <span className="w-6 h-6 rounded-full bg-primary-50 text-primary-600 text-xs font-bold flex items-center justify-center shrink-0">{index + 1}</span>
                  <Link to={`/admin/products/${product.productId}/edit`} className="flex-1 min-w-0 hover:text-primary-600">
                    <p className="font-medium text-gray-900 truncate">{product.productName}</p>
                    <p className="text-xs text-gray-500">{product.quantity} sản phẩm · <MoneyText value={product.revenue} /></p>
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </div>

        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
          <h3 className="font-bold text-gray-900 mb-1 flex items-center gap-2"><AlertCircle className="w-5 h-5 text-orange-500" /> Cảnh báo số tồn</h3>
          <p className="text-xs text-gray-500 mb-4">SKU đang bán chỉ còn tối đa 5 sản phẩm có thể bán.</p>
          {data.lowStock.length === 0 ? <p className="text-sm text-gray-500">Không có SKU nào sắp hết.</p> : (
            <ul className="space-y-3 text-sm">
              {data.lowStock.map((row) => (
                <li key={row.variantId} className="flex justify-between items-center gap-2 pb-2 border-b border-gray-50 last:border-0">
                  <span className="min-w-0">
                    <span className="block font-medium text-gray-700 truncate">{row.productName}</span>
                    <span className="block text-xs text-gray-500 font-mono">{row.sku} · {row.size}/{row.color}{row.reserved > 0 ? ` · giữ ${row.reserved}` : ''}</span>
                  </span>
                  <span className={`text-xs px-2 py-1 rounded font-bold whitespace-nowrap ${row.available === 0 ? 'bg-red-100 text-red-600' : 'bg-orange-100 text-orange-600'}`}>
                    {row.available === 0 ? 'Hết' : `Còn ${row.available}`}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <Link to="/admin/inventory?filter=low" className="block mt-4 text-sm font-medium text-primary-600 hover:text-primary-700">Xem xuất nhập tồn</Link>
        </div>

        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 space-y-6">
          <div>
            <h3 className="font-bold text-gray-900 mb-4 flex items-center gap-2"><Ticket className="w-5 h-5 text-green-500" /> Voucher dùng nhiều</h3>
            {data.topVouchers.length === 0 ? <p className="text-sm text-gray-500">Chưa có voucher nào được dùng trong kỳ.</p> : (
              <ul className="space-y-3 text-sm">
                {data.topVouchers.map((voucher) => (
                  <li key={voucher.code} className="flex justify-between items-center gap-2">
                    <span className="min-w-0"><span className="block font-bold text-gray-900 font-mono">{voucher.code}</span>
                      <span className="block text-xs text-gray-500 truncate">{voucher.title} · {voucher.uses} lượt</span></span>
                    <span className="text-sm font-medium text-green-600 whitespace-nowrap">-<MoneyText value={voucher.totalDiscount} /></span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="border-t border-gray-100 pt-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-purple-50 flex items-center justify-center"><Paintbrush className="w-5 h-5 text-purple-500" /></div>
            <div className="text-sm">
              <p className="text-gray-500">Yêu cầu custom đang xử lý</p>
              <Link to="/admin/custom" className="font-bold text-gray-900 hover:text-primary-600">{kpis.openCustomInquiries}</Link>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="p-6 border-b border-gray-100 flex justify-between items-center">
          <h3 className="font-bold text-gray-900">Đơn hàng mới nhất</h3>
          <Link to="/admin/invoices" className="text-sm font-medium text-primary-600">Xem tất cả</Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm min-w-[640px]">
            <thead className="bg-gray-50 text-gray-500">
              <tr>
                <th className="px-6 py-3 font-medium">ID</th>
                <th className="px-6 py-3 font-medium">Khách hàng</th>
                <th className="px-6 py-3 font-medium">Ngày đặt</th>
                <th className="px-6 py-3 font-medium text-right">Tổng tiền</th>
                <th className="px-6 py-3 font-medium">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {data.recentInvoices.map((invoice) => (
                <tr key={invoice.invoiceId} className="hover:bg-gray-50">
                  <td className="px-6 py-3">
                    <Link to={`/admin/invoices?id=${invoice.invoiceId}`} className="font-mono text-xs text-primary-600 hover:underline">{invoice.invoiceCode}</Link>
                    <p className="text-xs text-gray-500">{CHANNEL_LABELS[invoice.channel] || invoice.channel}</p>
                  </td>
                  <td className="px-6 py-3 text-gray-600">{invoice.customerName || 'Khách lẻ'}</td>
                  <td className="px-6 py-3 text-gray-600">{formatDateTime(invoice.createdAt, { seconds: false })}</td>
                  <td className="px-6 py-3 text-right font-medium text-gray-900"><MoneyText value={invoice.grandTotal} /></td>
                  <td className="px-6 py-3"><InvoiceStatusBadge status={invoice.invoiceStatus} label={invoice.invoiceStatusLabel} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
