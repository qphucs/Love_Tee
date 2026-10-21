import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, ShoppingBag, Table2 } from 'lucide-react';
import { Button, Card, EmptyState, Input, Skeleton } from '../../components/ui';
import ErrorState from '../../components/shared/ErrorState';
import formatCurrency from '../../utils/formatCurrency';
import { walletApi } from '../../services/walletApi';

const iso = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const PRESETS = [
  { id: '12m', label: '12 tháng', range: () => { const to = new Date(); const from = new Date(to.getFullYear(), to.getMonth() - 11, 1); return { from: iso(from), to: iso(to) }; } },
  { id: 'year', label: 'Năm nay', range: () => { const to = new Date(); return { from: `${to.getFullYear()}-01-01`, to: iso(to) }; } },
  { id: 'all', label: 'Từ trước đến nay', range: () => ({ from: '', to: '' }) },
];

/** "2026-10" → "T10/26". */
const monthLabel = (month) => `T${Number(month.slice(5))}/${month.slice(2, 4)}`;

/** Short axis money: 1.250.000 → "1,3tr", 450.000 → "450k". */
const shortMoney = (value) => {
  if (value >= 1_000_000) return `${(value / 1_000_000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}tr`;
  if (value >= 1_000) return `${Math.round(value / 1_000)}k`;
  return String(value);
};

/** A "nice" top of the axis (1, 2, 2.5, 5 × 10^n) so the grid lines land on round values. */
const niceMax = (value) => {
  if (value <= 0) return 100_000;
  const power = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 2.5, 5, 10].find((candidate) => candidate * power >= value);
  return step * power;
};

/** Spending per month, one series: bars anchored on the baseline, value on hover / focus, table view for the same data. */
const MonthlyChart = ({ months }) => {
  const [active, setActive] = useState(null);
  const [asTable, setAsTable] = useState(false);
  const top = niceMax(Math.max(...months.map((point) => Number(point.amount))));
  const grid = [top, top / 2, 0];

  return (
    <Card padding="md">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-lg font-bold text-warm-900">Chi tiêu theo tháng</h3>
        <Button size="sm" variant="ghost" icon={asTable ? BarChart3 : Table2} onClick={() => setAsTable((value) => !value)}>
          {asTable ? 'Xem biểu đồ' : 'Xem dạng bảng'}
        </Button>
      </div>
      {asTable ? (
        <table className="mt-4 w-full text-sm">
          <thead><tr className="text-left text-warm-500 border-b border-warm-100"><th className="py-2 font-medium">Tháng</th><th className="py-2 font-medium text-right">Số đơn</th><th className="py-2 font-medium text-right">Chi tiêu</th></tr></thead>
          <tbody>
            {months.map((point) => (
              <tr key={point.month} className="border-b border-warm-50">
                <td className="py-2 text-warm-800">{monthLabel(point.month)}</td>
                <td className="py-2 text-right tabular-nums text-warm-700">{point.orders}</td>
                <td className="py-2 text-right tabular-nums font-semibold text-warm-900">{formatCurrency(point.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="mt-4 relative" onMouseLeave={() => setActive(null)}>
          <div className="relative h-56 ml-10">
            {grid.map((value) => (
              <div key={value} className="absolute inset-x-0 border-t border-warm-100" style={{ bottom: `${(value / top) * 100}%` }}>
                <span className="absolute -left-10 -translate-y-1/2 w-9 text-right text-[11px] text-warm-500 tabular-nums">{shortMoney(value)}</span>
              </div>
            ))}
            <div className="absolute inset-0 flex items-end gap-[2px]">
              {months.map((point, index) => {
                const amount = Number(point.amount);
                const height = amount > 0 ? Math.max((amount / top) * 100, 1.5) : 0;
                return (
                  <button key={point.month} type="button" onMouseEnter={() => setActive(index)} onFocus={() => setActive(index)} onBlur={() => setActive(null)}
                    aria-label={`${monthLabel(point.month)}: ${formatCurrency(amount)}, ${point.orders} đơn`}
                    className="relative flex-1 h-full flex items-end justify-center rounded-t-[4px] focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-300">
                    <span className={`w-full max-w-[28px] rounded-t-[4px] transition-colors ${active === index ? 'bg-primary-700' : 'bg-primary-600'}`}
                      style={{ height: `${height}%` }} />
                  </button>
                );
              })}
            </div>
            {active !== null && (
              <div role="status" className="pointer-events-none absolute -top-2 z-10 -translate-x-1/2 -translate-y-full rounded-xl bg-warm-900 text-white px-3 py-2 text-xs shadow-lg whitespace-nowrap"
                style={{ left: `${((active + 0.5) / months.length) * 100}%` }}>
                <p className="font-semibold">{monthLabel(months[active].month)}</p>
                <p className="tabular-nums">{formatCurrency(months[active].amount)} · {months[active].orders} đơn</p>
              </div>
            )}
          </div>
          <div className="ml-10 mt-2 flex gap-[2px]">
            {months.map((point, index) => (
              <span key={point.month} className={`flex-1 text-center text-[11px] text-warm-500 ${index % 2 ? 'hidden sm:block' : ''}`}>
                {monthLabel(point.month).split('/')[0]}
              </span>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
};

/** /me/spending — what the customer spent at LoveTee (paid orders only; top-ups and withdrawals are not spending). */
const SpendingPage = () => {
  const [preset, setPreset] = useState('12m');
  const [range, setRange] = useState(() => PRESETS[0].range());
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(() => {
    setError(null);
    setData(null);
    walletApi.spending(range).then(setData).catch(setError);
  }, [range]);

  useEffect(() => {
    load();
  }, [load]);

  const choose = (item) => {
    setPreset(item.id);
    setRange(item.range());
  };
  const custom = (key) => (event) => {
    setPreset('custom');
    setRange((current) => ({ ...current, [key]: event.target.value }));
  };

  const methodTop = useMemo(() => Math.max(1, ...(data?.methods || []).map((item) => Number(item.amount))), [data]);

  return (
    <div className="space-y-5">
      <header>
        <h2 className="text-2xl font-bold text-warm-900">Thống kê chi tiêu</h2>
        <p className="text-sm text-warm-600 mt-1">Tính trên đơn đã thanh toán đủ, không tính đơn huỷ / hoàn tiền; nạp và rút ví không phải chi tiêu.</p>
      </header>

      <div className="flex flex-col lg:flex-row lg:items-end gap-3">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Khoảng thời gian">
          {PRESETS.map((item) => (
            <button key={item.id} type="button" onClick={() => choose(item)} aria-pressed={preset === item.id}
              className={`h-10 px-4 rounded-xl border text-sm font-semibold transition ${preset === item.id
                ? 'border-primary-400 bg-primary-50 text-primary-700' : 'border-warm-200 text-warm-700 hover:border-primary-200'}`}>
              {item.label}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3 lg:ml-auto lg:w-80">
          <Input label="Từ ngày" type="date" value={range.from} max={range.to || undefined} onChange={custom('from')} />
          <Input label="Đến ngày" type="date" value={range.to} min={range.from || undefined} onChange={custom('to')} />
        </div>
      </div>

      {error ? <ErrorState title="Không tải được thống kê" message={error.message} onRetry={load} /> : !data ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{[0, 1, 2, 3].map((key) => <Card key={key} padding="sm"><Skeleton height="48px" /></Card>)}</div>
      ) : data.orderCount === 0 ? (
        <EmptyState icon={ShoppingBag} title="Chưa có đơn nào được tính"
          description="Khi đơn áo đôi của bạn được thanh toán đủ, tổng chi, số đơn và số tiền tiết kiệm nhờ voucher sẽ hiện ở đây."
          action={<Link to="/products"><Button>Khám phá áo đôi</Button></Link>} />
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { label: 'Tổng chi', value: formatCurrency(data.totalSpent) },
              { label: 'Số đơn', value: data.orderCount },
              { label: 'Trung bình mỗi đơn', value: formatCurrency(data.averageOrder) },
              { label: 'Tiết kiệm nhờ voucher', value: formatCurrency(data.voucherSavings) },
            ].map((stat) => (
              <Card key={stat.label} padding="sm">
                <p className="text-xs font-medium text-warm-500">{stat.label}</p>
                <p className="mt-1 text-xl font-bold text-warm-900 tabular-nums">{stat.value}</p>
              </Card>
            ))}
          </div>

          <MonthlyChart months={data.months} />

          <Card padding="md">
            <h3 className="text-lg font-bold text-warm-900">Theo phương thức thanh toán</h3>
            <ul className="mt-4 space-y-3">
              {data.methods.map((method) => (
                <li key={method.method}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="font-medium text-warm-800">{method.label}</span>
                    <span className="tabular-nums text-warm-700"><strong className="text-warm-900">{formatCurrency(method.amount)}</strong> · {method.percent}%</span>
                  </div>
                  <div className="mt-1.5 h-2 rounded-full bg-warm-100 overflow-hidden" aria-hidden="true">
                    <div className="h-full rounded-full bg-primary-600" style={{ width: `${(Number(method.amount) / methodTop) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        </>
      )}
    </div>
  );
};

export default SpendingPage;
