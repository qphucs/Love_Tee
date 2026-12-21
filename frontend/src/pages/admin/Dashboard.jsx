import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { DollarSign, Download, ShoppingBag, TrendingDown, TrendingUp, Users } from 'lucide-react';
import Loading from '../../components/shared/Loading';
import ErrorState from '../../components/shared/ErrorState';
import MoneyText from '../../components/shared/MoneyText';
import { adminDashboardApi } from '../../services/adminApi';
import adminWalletApi from '../../services/adminWalletApi';
import { formatCurrency } from '../../utils/formatCurrency';
import { formatDateTime } from '../../utils/formatDate';
import useToast from '../../hooks/useToast';
import RowActions from '../../components/shared/RowActions';

const RANGES = [
  { key: '7d', label: '7 ngày qua', previous: 'so với 7 ngày trước' },
  { key: '30d', label: '30 ngày qua', previous: 'so với 30 ngày trước' },
  { key: '12m', label: '12 tháng qua', previous: 'so với 12 tháng trước' },
  { key: 'custom', label: 'Khoảng tự chọn', previous: 'so với kỳ liền trước' },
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

/** A figure of the dashboard. */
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

/** White card with a title, an optional action link and its chart / list. */
const Panel = ({ title, subtitle, action, children, className = '' }) => (
  <section className={`bg-white rounded-2xl p-5 shadow-sm border border-gray-100 ${className}`}>
    <div className="flex items-start justify-between gap-3 mb-4">
      <div className="min-w-0">
        <h3 className="font-bold text-gray-900">{title}</h3>
        {subtitle && <p className="text-xs text-gray-500 mt-0.5">{subtitle}</p>}
      </div>
      {action}
    </div>
    {children}
  </section>
);

const EmptyChart = ({ text }) => <p className="py-10 text-center text-sm text-gray-400">{text}</p>;

/** Work the admin must do now: only the items that have something waiting. */
const ActionsCard = ({ items }) => (
  <section className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
    <h3 className="font-bold text-gray-900 mb-3">Cần xử lý</h3>
    {items.length === 0 ? (
      <p className="text-sm text-emerald-700">Không có việc nào cần xử lý lúc này.</p>
    ) : (
      <div className="flex flex-wrap gap-3">
        {items.map((item) => (
          <Link key={item.label} to={item.to}
            className="flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 hover:bg-amber-100 transition">
            <span className="text-2xl font-bold text-amber-700 tabular-nums">{item.count}</span>
            <span className="text-sm font-medium text-gray-800">{item.label}</span>
          </Link>
        ))}
      </div>
    )}
  </section>
);

/** Stacked bars: online + counter sales of each day (or month). */
const RevenueChart = ({ points = [], range }) => {
  const totalOnline = points.reduce((sum, point) => sum + Number(point.online || 0), 0);
  const totalPos = points.reduce((sum, point) => sum + Number(point.pos || 0), 0);
  const total = totalOnline + totalPos;
  const max = Math.max(...points.map((point) => Number(point.online || 0) + Number(point.pos || 0)), 1);
  const labelStep = points.length > 20 ? Math.ceil(points.length / 10) : 1;
  return (
    <Panel title="Doanh thu theo thời gian" subtitle={range === '12m' ? 'Theo tháng' : 'Theo ngày'}
      action={<span className="text-sm font-semibold text-gray-900">{formatCurrency(total)}</span>}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500 mb-3">
        <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-gray-800" /> Online {formatCurrency(totalOnline)}</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-blue-600" /> Tại quầy {formatCurrency(totalPos)}</span>
      </div>
      {points.length === 0 ? <EmptyChart text="Chưa có số liệu doanh thu" /> : (
        <>
          <div className="flex h-52 items-end gap-1">
            {points.map((point) => {
              const online = Number(point.online || 0);
              const pos = Number(point.pos || 0);
              const value = online + pos;
              const height = value === 0 ? 0 : Math.max((value / max) * 100, 2);
              return (
                <div key={point.date} className="flex h-full flex-1 flex-col justify-end"
                  title={`${point.label}: ${formatCurrency(value)} (online ${formatCurrency(online)}, tại quầy ${formatCurrency(pos)})`}>
                  <div className="flex w-full flex-col overflow-hidden rounded-md" style={{ height: `${height}%` }}>
                    {pos > 0 && <div className="w-full bg-blue-600" style={{ height: `${(pos / value) * 100}%` }} />}
                    {online > 0 && <div className="w-full bg-gray-800" style={{ height: `${(online / value) * 100}%` }} />}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-2 flex gap-1">
            {points.map((point, index) => (
              <span key={point.date} className="flex-1 truncate text-center text-[10px] text-warm-400">
                {index % labelStep === 0 ? point.label : ''}
              </span>
            ))}
          </div>
          {total === 0 && <p className="mt-2 text-center text-xs text-gray-400">Chưa có doanh thu trong kỳ</p>}
        </>
      )}
    </Panel>
  );
};

/** Best sellers of the period, ranked by quantity sold. */
const TopProductsChart = ({ items = [] }) => {
  const max = Math.max(...items.map((item) => Number(item.quantity || 0)), 1);
  return (
    <Panel title="Sản phẩm bán chạy" subtitle="Top 5 theo số lượng đã bán"
      action={<Link to="/admin/products" className="text-xs font-semibold text-primary-600 hover:underline">Xem sản phẩm</Link>}>
      {items.length === 0 ? <EmptyChart text="Chưa bán được sản phẩm nào trong kỳ" /> : (
        <ul className="space-y-3">
          {items.map((product, index) => (
            <li key={product.productId}>
              <div className="flex items-center justify-between gap-3 text-sm">
                <Link to={`/admin/products/${product.productId}/edit`} className="min-w-0 truncate font-medium text-gray-800 hover:text-primary-600">
                  <span className="mr-1.5 text-gray-400">{index + 1}.</span>{product.productName}
                </Link>
                <span className="shrink-0 text-xs text-gray-500">{product.quantity} áo · {formatCurrency(product.revenue)}</span>
              </div>
              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-gray-100">
                <div className="h-full rounded-full bg-primary-500" style={{ width: `${(Number(product.quantity || 0) / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
};

/** The last invoices of the shop. */
const RecentInvoicesTable = ({ items = [] }) => {
  const navigate = useNavigate();
  return (
  <Panel title="Đơn hàng mới nhất" subtitle="5 đơn gần nhất" action={<Link to="/admin/invoices" className="text-xs font-semibold text-primary-600 hover:underline">Xem tất cả</Link>}>
    {items.length === 0 ? <EmptyChart text="Chưa có đơn hàng" /> : (
      <div className="overflow-x-auto">
        <table className="w-full whitespace-nowrap text-left text-sm">
          <thead className="bg-gray-50 text-xs text-gray-500">
            <tr>
              <th className="px-3 py-2 font-medium">STT</th>
              <th className="px-3 py-2 font-medium">Mã đơn</th>
              <th className="px-3 py-2 font-medium">Khách hàng</th>
              <th className="px-3 py-2 font-medium">Kênh</th>
              <th className="px-3 py-2 font-medium">Trạng thái</th>
              <th className="px-3 py-2 font-medium text-right">Tổng tiền</th>
              <th className="px-3 py-2 font-medium text-right">Thời gian</th>
              <th className="px-3 py-2 font-medium text-right">Chức năng</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {items.map((invoice, index) => (
              <tr key={invoice.invoiceId} className="hover:bg-gray-50">
                <td className="px-3 py-2.5 text-gray-500 tabular-nums">{index + 1}</td>
                <td className="px-3 py-2.5 font-medium text-gray-800">{invoice.invoiceCode}</td>
                <td className="px-3 py-2.5 text-gray-600">{invoice.customerName || 'Khách lẻ'}</td>
                <td className="px-3 py-2.5 text-gray-600">{invoice.channel === 'online' ? 'Online' : 'Tại quầy'}</td>
                <td className="px-3 py-2.5"><span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-600">{invoice.invoiceStatusLabel}</span></td>
                <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-gray-900">{formatCurrency(invoice.grandTotal)}</td>
                <td className="px-3 py-2.5 text-right text-xs text-gray-500">{formatDateTime(invoice.createdAt, { seconds: false })}</td>
                <td className="px-3 py-2.5">
                  <RowActions onDetail={() => navigate(`/admin/invoices?keyword=${encodeURIComponent(invoice.invoiceCode)}`)} label={invoice.invoiceCode} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )}
  </Panel>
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
  const [wallet, setWallet] = useState(null);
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

  // Wallet withdrawals and top-ups waiting for the admin
  useEffect(() => {
    const controller = new AbortController();
    adminWalletApi.summary({ signal: controller.signal, silent: true }).then(setWallet).catch(() => {});
    return () => controller.abort();
  }, []);

  if (error && !data) return <ErrorState title="Không tải được số liệu tổng quan" message={error.message} onRetry={() => load()} />;
  if (!data) return <Loading text="Đang tải số liệu..." />;

  const { kpis } = data;
  const previous = RANGES.find((item) => item.key === data.range)?.previous || 'so với kỳ trước';

  // The two date boxes show the period on screen; changing one of them makes it a custom period.
  const shownFrom = range === 'custom' ? from : (data.from || '');
  const shownTo = range === 'custom' ? to : (data.to || '');
  const pickFrom = (value) => { setFrom(value); setTo(shownTo); setRange('custom'); };
  const pickTo = (value) => { setFrom(shownFrom); setTo(value); setRange('custom'); };

  const outOfStock = data.lowStock.filter((item) => item.available === 0).length;
  const withdrawalsWaiting = wallet ? wallet.pendingWithdrawals + wallet.approvedWithdrawals : 0;
  const actions = [
    { label: 'Đơn online chờ xác nhận', count: kpis.pendingOnlineOrders, to: '/admin/invoices?status=pending&channel=online' },
    { label: 'Yêu cầu rút tiền chờ xử lý', count: withdrawalsWaiting, to: '/admin/wallet' },
    { label: 'Lệnh nạp sai số tiền', count: wallet?.mismatchTopups || 0, to: '/admin/wallet' },
    { label: 'Custom chờ phản hồi', count: kpis.openCustomInquiries, to: '/admin/custom' },
    { label: 'Sản phẩm hết hàng', count: outOfStock, to: '/admin/inventory?filter=low' },
  ].filter((item) => item.count > 0);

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
          <div className="flex items-center gap-2 text-sm text-gray-500">
            <input type="date" value={shownFrom} max={shownTo && shownTo < today ? shownTo : today} onChange={(event) => pickFrom(event.target.value)}
              aria-label="Từ ngày" aria-invalid={Boolean(customError)}
              className="bg-white border border-gray-200 rounded-xl px-3 py-2 text-sm text-gray-900" />
            <span aria-hidden="true">–</span>
            <input type="date" value={shownTo} min={shownFrom || undefined} max={today} onChange={(event) => pickTo(event.target.value)}
              aria-label="Đến ngày" aria-invalid={Boolean(customError)}
              className="bg-white border border-gray-200 rounded-xl px-3 py-2 text-sm text-gray-900" />
          </div>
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

      <ActionsCard items={actions} />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card title="Doanh thu thuần" value={<MoneyText value={kpis.revenue} />} color="bg-green-50" icon={<DollarSign className="w-6 h-6 text-green-500" />}>
          <Trend current={kpis.revenue} previous={kpis.previousRevenue} label={previous} />
        </Card>
        <Card title="Số đơn (không tính huỷ)" value={kpis.orders} color="bg-blue-50" icon={<ShoppingBag className="w-6 h-6 text-blue-500" />}>
          <Trend current={kpis.orders} previous={kpis.previousOrders} label={previous} />
        </Card>
        <Card title="Cặp đôi mới" value={kpis.newCouples} color="bg-pink-50" icon={<Users className="w-6 h-6 text-pink-500" />}>
          <Trend current={kpis.newCouples} previous={kpis.previousNewCouples} label={previous} />
        </Card>
      </div>

      <RevenueChart points={data.revenue} range={data.range} />

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        <div className="lg:col-span-2">
          <TopProductsChart items={data.topProducts.slice(0, 5)} />
        </div>
        <div className="lg:col-span-3">
          <RecentInvoicesTable items={data.recentInvoices.slice(0, 5)} />
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
