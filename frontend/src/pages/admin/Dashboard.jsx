import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, DollarSign, Download, Heart, Paintbrush, ShoppingBag, Ticket, TrendingDown, TrendingUp, Users, Clock, Wallet } from 'lucide-react';
import Loading from '../../components/shared/Loading';
import ErrorState from '../../components/shared/ErrorState';
import MoneyText from '../../components/shared/MoneyText';
import { adminDashboardApi } from '../../services/adminApi';
import adminWalletApi from '../../services/adminWalletApi';
import { formatCurrency } from '../../utils/formatCurrency';
import { formatDateTime } from '../../utils/formatDate';
import useToast from '../../hooks/useToast';
import RevenueChart from '../../components/admin/RevenueChart';

const RANGES = [
  { key: '7d', label: '7 ngày qua', previous: 'so với 7 ngày trước' },
  { key: '30d', label: '30 ngày qua', previous: 'so với 30 ngày trước' },
  { key: '12m', label: '12 tháng qua', previous: 'so với 12 tháng trước' },
  { key: 'custom', label: 'Chọn ngày', previous: 'so với kỳ liền trước' },
];
const MAX_CUSTOM_DAYS = 366; // same limit as the backend

/** yyyy-MM-dd of a date, in the browser's local time (what a date input holds). */
const isoDay = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const daysAgo = (count) => {
  const date = new Date();
  date.setDate(date.getDate() - count);
  return isoDay(date);
};

/** Why the two chosen days cannot be shown (null when they can). */
const customRangeError = (from, to, today) => {
  if (!from || !to) return 'Vui lòng chọn ngày bắt đầu và ngày kết thúc';
  if (from > to) return 'Ngày bắt đầu phải trước hoặc bằng ngày kết thúc';
  if (to > today) return 'Ngày kết thúc không được sau hôm nay';
  const days = (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1;
  return days > MAX_CUSTOM_DAYS ? `Chỉ xem được tối đa ${MAX_CUSTOM_DAYS} ngày một lần` : null;
};
const CHANNELS = [
  { key: 'all', label: 'Tất cả kênh' },
  { key: 'online', label: 'Bán hàng online' },
  { key: 'pos', label: 'Bán hàng tại quầy' },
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

/** A figure of the dashboard; with `to` the whole card opens that management page. */
const Card = ({ title, value, icon, color, children, to }) => {
  const body = (
    <>
      <div className="min-w-0">
        <p className="text-sm font-medium text-gray-500 mb-1">{title}</p>
        <div className="text-2xl font-bold text-gray-900 mb-2">{value}</div>
        {children}
      </div>
      <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${color}`}>{icon}</div>
    </>
  );
  const frame = 'bg-white rounded-2xl p-5 shadow-sm border border-gray-100 flex items-start justify-between gap-3';
  return to
    ? <Link to={to} className={`${frame} transition hover:shadow-md hover:border-gray-200`}>{body}</Link>
    : <div className={frame}>{body}</div>;
};

const PaymentBreakdownCard = ({ payments }) => {
  const cash = payments?.cash ?? 0;
  const bank = payments?.bankTransfer ?? 0;
  const total = cash + bank;
  const cashPercent = total > 0 ? (cash / total) * 100 : 50;
  const bankPercent = total > 0 ? (bank / total) * 100 : 50;

  const radius = 36;
  const circ = 2 * Math.PI * radius;
  const cashStroke = (cashPercent / 100) * circ;
  const cashOffset = 0;
  const bankOffset = -cashStroke;

  return (
    <section className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h3 className="text-lg font-bold text-gray-900">Tiền đã thu theo phương thức</h3>
          <p className="text-xs text-gray-500 mt-0.5">Thống kê tỷ trọng doanh thu theo hình thức thanh toán</p>
        </div>
        <div className="text-sm font-semibold text-gray-700 bg-gray-50 px-3 py-1.5 rounded-xl border border-gray-200 inline-flex items-center gap-2">
          <span>Tổng thu:</span>
          <span className="text-primary-600 font-bold"><MoneyText value={total} /></span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* Left: Donut Chart & Legend */}
        <div className="lg:col-span-5 flex flex-col sm:flex-row items-center justify-center gap-6 bg-gray-50/70 p-5 rounded-2xl border border-gray-100">
          <div className="relative w-36 h-36 flex items-center justify-center shrink-0">
            <svg className="w-36 h-36 transform -rotate-90" viewBox="0 0 100 100">
              <circle cx="50" cy="50" r={radius} fill="transparent" stroke="#e5e7eb" strokeWidth="16" />
              <circle cx="50" cy="50" r={radius} fill="transparent" stroke="#10b981" strokeWidth="16"
                strokeDasharray={`${cashStroke} ${circ}`} strokeDashoffset={cashOffset} />
              <circle cx="50" cy="50" r={radius} fill="transparent" stroke="#3b82f6" strokeWidth="16"
                strokeDasharray={`${circ - cashStroke} ${circ}`} strokeDashoffset={bankOffset} />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-[11px] font-medium text-gray-500">Tỷ trọng</span>
              <span className="text-xs font-bold text-gray-900">100%</span>
            </div>
          </div>
          <div className="space-y-3 w-full">
            <div className="flex items-center justify-between gap-3 text-sm">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-emerald-500 shrink-0" />
                <span className="text-gray-600 font-medium">Tiền mặt / COD</span>
              </div>
              <span className="font-bold text-emerald-700">{cashPercent.toFixed(1)}%</span>
            </div>
            <div className="flex items-center justify-between gap-3 text-sm">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-blue-500 shrink-0" />
                <span className="text-gray-600 font-medium">CK / VNPay</span>
              </div>
              <span className="font-bold text-blue-700">{bankPercent.toFixed(1)}%</span>
            </div>
          </div>
        </div>

        {/* Right: Detailed Statistical Table & Cards */}
        <div className="lg:col-span-7 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl bg-emerald-50/80 border border-emerald-100 p-4 transition hover:shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-emerald-800 uppercase tracking-wider">Tiền mặt / COD</span>
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              </div>
              <p className="text-xl font-bold text-emerald-700 mt-2"><MoneyText value={cash} /></p>
              <p className="text-xs text-emerald-600 mt-1">{cashPercent.toFixed(1)}% tổng doanh thu</p>
            </div>
            <div className="rounded-xl bg-blue-50/80 border border-blue-100 p-4 transition hover:shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-blue-800 uppercase tracking-wider">Chuyển khoản / VNPay</span>
                <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
              </div>
              <p className="text-xl font-bold text-blue-700 mt-2"><MoneyText value={bank} /></p>
              <p className="text-xs text-blue-600 mt-1">{bankPercent.toFixed(1)}% tổng doanh thu</p>
            </div>
          </div>

          {/* Statistical Table */}
          <div className="overflow-x-auto rounded-xl border border-gray-100">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 text-xs font-semibold text-gray-500 uppercase tracking-wider border-b border-gray-100">
                <tr>
                  <th className="px-4 py-2.5">Phương thức thanh toán</th>
                  <th className="px-4 py-2.5 text-right">Doanh thu (VNĐ)</th>
                  <th className="px-4 py-2.5 text-right">Tỷ trọng (%)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-gray-700 bg-white">
                <tr>
                  <td className="px-4 py-3 font-medium flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" /> Tiền mặt / COD
                  </td>
                  <td className="px-4 py-3 text-right font-bold text-gray-900"><MoneyText value={cash} /></td>
                  <td className="px-4 py-3 text-right font-semibold text-emerald-700">{cashPercent.toFixed(1)}%</td>
                </tr>
                <tr>
                  <td className="px-4 py-3 font-medium flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-blue-500" /> Chuyển khoản / VNPay
                  </td>
                  <td className="px-4 py-3 text-right font-bold text-gray-900"><MoneyText value={bank} /></td>
                  <td className="px-4 py-3 text-right font-semibold text-blue-700">{bankPercent.toFixed(1)}%</td>
                </tr>
                <tr className="bg-gray-50/50 font-bold">
                  <td className="px-4 py-3 text-gray-900">Tổng cộng</td>
                  <td className="px-4 py-3 text-right text-primary-600"><MoneyText value={total} /></td>
                  <td className="px-4 py-3 text-right text-gray-900">100.0%</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
};

/** LoveTee's own figures: what couples buy and what the Love Day vouchers cost. */
const CoupleRevenueCard = ({ couples, net }) => {
  const safeCouples = couples || { revenue: 0, invoices: 0, loveDayVoucherUses: 0, loveDayDiscount: 0 };
  const share = Number(net) > 0 ? (Number(safeCouples.revenue) / Number(net)) * 100 : 0;
  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
      <h3 className="font-bold text-gray-900 mb-4 flex items-center gap-2"><Heart className="w-5 h-5 text-primary-600" /> Cặp đôi & Love Day</h3>
      <p className="text-2xl font-bold text-gray-900"><MoneyText value={safeCouples.revenue} /></p>
      <p className="text-xs text-gray-500 mb-2">{safeCouples.invoices} hoá đơn · {share.toFixed(1).replace('.', ',')}% doanh thu thuần</p>
      <div className="h-2.5 bg-gray-100 rounded-full overflow-hidden mb-5">
        <div className="h-full bg-primary-600 rounded-full" style={{ width: `${Math.min(100, share)}%` }} />
      </div>
      <dl className="grid grid-cols-2 gap-3 text-sm">
        <div className="bg-gray-50 rounded-xl p-3">
          <dt className="text-xs text-gray-500">Lượt dùng voucher Love Day</dt>
          <dd className="font-bold text-gray-900 text-lg">{safeCouples.loveDayVoucherUses}</dd>
        </div>
        <div className="bg-gray-50 rounded-xl p-3">
          <dt className="text-xs text-gray-500">Tiền giảm Love Day</dt>
          <dd className="font-bold text-gray-900 text-lg"><MoneyText value={safeCouples.loveDayDiscount} /></dd>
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
  const [channel, setChannel] = useState('all');
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const today = isoDay(new Date());
  const [from, setFrom] = useState(() => daysAgo(6));
  const [to, setTo] = useState(() => isoDay(new Date()));
  const customError = range === 'custom' ? customRangeError(from, to, today) : null;
  const toast = useToast();

  const exportExcel = async () => {
    setExporting(true);
    try {
      await adminDashboardApi.exportExcel(range, channel, { from, to });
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
    adminDashboardApi.getOverview(range, channel, { signal, silent: true }, { from, to })
      .then(setData)
      .catch((err) => { if (!err?.aborted) setError(err); })
      .finally(() => { if (!signal?.aborted) setLoading(false); });
  }, [range, channel, from, to]);

  // Custom days that cannot be shown wait for a valid choice (the figures on screen stay)
  useEffect(() => {
    if (customError) return undefined;
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load, customError]);

  if (error && !data) return <ErrorState title="Không tải được số liệu tổng quan" message={error.message} onRetry={() => load()} />;
  if (!data) return <Loading text="Đang tải số liệu..." />;

  const { kpis } = data;
  const previous = RANGES.find((item) => item.key === data.range)?.previous || 'so với kỳ trước';
  const soldUnits = data.topProducts.reduce((sum, product) => sum + Number(product.quantity || 0), 0);
  const outOfStock = data.lowStock.filter((row) => row.available === 0).length;
  const voucherUses = data.topVouchers.reduce((sum, voucher) => sum + Number(voucher.uses || 0), 0);

  return (
    <div className={`space-y-6 ${loading ? 'opacity-70' : ''}`}>
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Tổng quan cửa hàng</h2>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2.5">
          <select value={range} onChange={(event) => setRange(event.target.value)} aria-label="Khoảng thời gian"
            className="bg-white border border-gray-200 rounded-xl px-3 py-2 text-sm">
            {RANGES.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
          </select>
          {range === 'custom' && (
            <div className="flex items-center gap-2 text-sm text-gray-500">
              <input type="date" value={from} max={to && to < today ? to : today} onChange={(event) => setFrom(event.target.value)}
                aria-label="Từ ngày" aria-invalid={Boolean(customError)}
                className="bg-white border border-gray-200 rounded-xl px-3 py-2 text-sm text-gray-900" />
              <span aria-hidden="true">–</span>
              <input type="date" value={to} min={from || undefined} max={today} onChange={(event) => setTo(event.target.value)}
                aria-label="Đến ngày" aria-invalid={Boolean(customError)}
                className="bg-white border border-gray-200 rounded-xl px-3 py-2 text-sm text-gray-900" />
            </div>
          )}
          <select value={channel} onChange={(event) => setChannel(event.target.value)} aria-label="Kênh bán hàng"
            className="bg-white border border-gray-200 rounded-xl px-3 py-2 text-sm">
            {CHANNELS.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
          </select>
          <button type="button" onClick={exportExcel} disabled={exporting}
            className="px-4 py-2 bg-white border border-gray-200 text-gray-700 rounded-xl text-sm font-medium flex items-center gap-2 hover:bg-gray-50 shadow-sm disabled:opacity-60">
            <Download className="w-4 h-4 text-gray-500" /> {exporting ? 'Đang xuất...' : 'Xuất Excel'}
          </button>
        </div>
      </div>

      {customError && <p role="alert" className="-mt-3 text-right text-sm text-red-600">{customError}</p>}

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

      <PaymentBreakdownCard payments={data.paymentBreakdown} />

      <RevenueChart />

      <WalletCard />

      <CoupleRevenueCard couples={data.coupleRevenue} net={data.netRevenue.net} />

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        <Card to="/admin/products" title="Sản phẩm bán chạy" value={data.topProducts.length}
          color="bg-primary-50" icon={<TrendingUp className="w-6 h-6 text-primary-600" />}>
          <p className="text-xs text-gray-500">Đã bán {soldUnits} sản phẩm trong kỳ</p>
        </Card>
        <Card to="/admin/inventory?filter=low" title="Cảnh báo số tồn" value={data.lowStock.length}
          color="bg-orange-50" icon={<AlertCircle className="w-6 h-6 text-orange-500" />}>
          <p className="text-xs text-gray-500">{outOfStock} SKU đã hết hàng</p>
        </Card>
        <Card to="/admin/vouchers" title="Voucher dùng nhiều" value={data.topVouchers.length}
          color="bg-green-50" icon={<Ticket className="w-6 h-6 text-green-500" />}>
          <p className="text-xs text-gray-500">{voucherUses} lượt dùng trong kỳ</p>
        </Card>
        <Card to="/admin/custom" title="Yêu cầu custom đang xử lý" value={kpis.openCustomInquiries}
          color="bg-purple-50" icon={<Paintbrush className="w-6 h-6 text-purple-500" />} />
        <Card to="/admin/invoices" title="Đơn hàng mới nhất" value={data.recentInvoices.length}
          color="bg-blue-50" icon={<ShoppingBag className="w-6 h-6 text-blue-500" />}>
          {data.recentInvoices[0] && (
            <p className="text-xs text-gray-500">Gần nhất {formatDateTime(data.recentInvoices[0].createdAt, { seconds: false })}</p>
          )}
        </Card>
      </div>
    </div>
  );
};

export default Dashboard;
