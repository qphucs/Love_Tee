import { useEffect, useState } from 'react';
import { ClipboardList, Download, Loader2 } from 'lucide-react';
import Loading from '../shared/Loading';
import ErrorState from '../shared/ErrorState';
import Pagination from '../shared/Pagination';
import SearchBox from '../shared/SearchBox';
import NoResults from '../shared/NoResults';
import Highlight from '../shared/Highlight';
import { inventoryApi } from '../../services/storeApi';
import { getCategories } from '../../services/productApi';
import useListQuery from '../../hooks/useListQuery';
import useToast from '../../hooks/useToast';
import { toCategoryTree, categoryOptionLabel } from '../../utils/categoryTree';
import { formatNumber } from '../../utils/numberFormat';

const pad = (value) => String(value).padStart(2, '0');
/** yyyy-MM-dd of a date in the browser's own day (never UTC: the report is by the shop's days). */
const iso = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const addDays = (date, days) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

const RANGES = [
  { key: 'today', label: 'Hôm nay', get: (today) => [today, today] },
  { key: '7d', label: '7 ngày qua', get: (today) => [addDays(today, -6), today] },
  { key: 'month', label: 'Tháng này', get: (today) => [new Date(today.getFullYear(), today.getMonth(), 1), today] },
  { key: 'lastMonth', label: 'Tháng trước', get: (today) => [new Date(today.getFullYear(), today.getMonth() - 1, 1), new Date(today.getFullYear(), today.getMonth(), 0)] },
  { key: 'year', label: 'Năm nay', get: (today) => [new Date(today.getFullYear(), 0, 1), today] },
];

/** A quantity: 0 is dimmed, signed quantities (stocktake) are green / red. */
const Qty = ({ value, tone = 'neutral', signed = false }) => {
  if (!value) return <span className="text-gray-300">0</span>;
  const color = signed ? (value > 0 ? 'text-emerald-600' : 'text-red-600')
    : tone === 'in' ? 'text-emerald-600' : tone === 'out' ? 'text-red-600' : 'text-gray-900';
  return <span className={color}>{signed && value > 0 ? '+' : ''}{formatNumber(value)}</span>;
};

const SummaryCard = ({ label, value, detail, tone = 'text-gray-900' }) => (
  <div className="bg-white rounded-2xl border border-gray-100 p-4">
    <p className="text-xs font-medium text-gray-500">{label}</p>
    <p className={`text-2xl font-bold mt-1 ${tone}`}>{formatNumber(value)}</p>
    {detail && <p className="text-xs text-gray-500 mt-1">{detail}</p>}
  </div>
);

/**
 * "Báo cáo" of Xuất nhập tồn: for a period (whole days) the stock at the start, what came in (receipts, stock put back by
 * cancelled orders), what went out (sales, issues, disposals) and the stocktake adjustments of every SKU, and the stock at
 * the end, added up from the stock ledger. Totals are of the whole filtered report, not of the page. The table can be
 * downloaded as a CSV that opens in Excel. onHistory(row) opens the history of a SKU.
 */
const ReportTab = ({ onHistory }) => {
  const reportList = useListQuery({
    defaults: { from: '', to: '', category: '', all: '' },
    prefix: 'rep',
    fetcher: ({ keyword: listKeyword, from, to, category, all, page, size }, options) => inventoryApi.getReport({
      keyword: listKeyword, fromDate: from, toDate: to, categoryId: category, includeEmpty: all ? true : undefined, page, size,
    }, options),
  });
  const { params, setParams, setPage, setSize, result, loading, error, keyword, reload } = reportList;
  const [categories, setCategories] = useState([]);
  const [downloading, setDownloading] = useState(false);
  const toast = useToast();

  useEffect(() => {
    getCategories().then(setCategories).catch(() => setCategories([]));
  }, []);

  // the period the backend used (this month until today when nothing was chosen)
  const from = params.from || result?.fromDate || '';
  const to = params.to || result?.toDate || '';
  const totals = result?.totals;
  const items = result?.items || [];
  const today = new Date();

  const download = async () => {
    setDownloading(true);
    try {
      const { blob, fileName } = await inventoryApi.downloadReport({
        keyword, fromDate: params.from, toDate: params.to, categoryId: params.category, includeEmpty: params.all ? true : undefined,
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName || 'xuat-nhap-ton.csv';
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast.success('Đã tải báo cáo xuất nhập tồn');
    } catch {
      // apiClient showed the reason (for instance: too many SKUs, narrow the filters)
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-gray-100 p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-gray-500 mr-1">Kỳ báo cáo:</span>
          {RANGES.map((range) => {
            const [start, end] = range.get(today).map(iso);
            const active = from === start && to === end;
            return (
              <button key={range.key} type="button" aria-pressed={active} onClick={() => setParams({ from: start, to: end })}
                className={`px-3 py-1.5 rounded-full text-sm border ${active ? 'bg-primary-600 border-primary-600 text-white' : 'bg-white border-gray-200 text-gray-600 hover:border-primary-300'}`}>
                {range.label}
              </button>
            );
          })}
          <label className="flex items-center gap-2 text-sm text-gray-500 ml-auto">Từ
            <input type="date" value={from} max={to || undefined} onChange={(event) => setParams({ from: event.target.value })}
              className="px-2 py-1.5 border border-gray-200 rounded-lg" aria-label="Từ ngày" />
          </label>
          <label className="flex items-center gap-2 text-sm text-gray-500">đến
            <input type="date" value={to} min={from || undefined} onChange={(event) => setParams({ to: event.target.value })}
              className="px-2 py-1.5 border border-gray-200 rounded-lg" aria-label="Đến ngày" />
          </label>
        </div>
        <div className="flex flex-col lg:flex-row gap-3 lg:items-center">
          <SearchBox {...reportList.search} className="flex-1" placeholder="Tìm theo tên, ID, SKU…" ariaLabel="Tìm sản phẩm trong báo cáo" />
          <select value={params.category} onChange={(event) => setParams({ category: event.target.value })} aria-label="Lọc theo danh mục"
            className="px-3 py-2 border border-gray-200 rounded-xl bg-white text-sm">
            <option value="">Mọi danh mục</option>
            {toCategoryTree(categories).map((category) => (
              <option key={category.categoryId} value={category.categoryId}>{categoryOptionLabel(category)}</option>
            ))}
          </select>
          <label className="flex items-center gap-2 text-sm text-gray-600 whitespace-nowrap">
            <input type="checkbox" checked={Boolean(params.all)} onChange={(event) => setParams({ all: event.target.checked ? '1' : '' })} />
            Cả SKU không phát sinh
          </label>
          <button type="button" onClick={download} disabled={downloading || loading || !totals?.skuCount}
            className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-medium inline-flex items-center justify-center gap-2 hover:bg-emerald-700 disabled:opacity-50">
            {downloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />} Tải Excel (CSV)
          </button>
        </div>
      </div>

      {totals && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <SummaryCard label="Tồn đầu kỳ" value={totals.opening} detail={`${formatNumber(totals.skuCount)} SKU trong báo cáo`} />
          <SummaryCard label="Nhập trong kỳ" value={totals.received + totals.returned} tone="text-emerald-600"
            detail={`Nhập hàng ${formatNumber(totals.received)} · Hàng trả về ${formatNumber(totals.returned)}`} />
          <SummaryCard label="Xuất trong kỳ" value={totals.sold + totals.otherOut} tone="text-red-600"
            detail={`Bán ${formatNumber(totals.sold)} · Xuất khác ${formatNumber(totals.otherOut)}`} />
          <SummaryCard label="Tồn cuối kỳ" value={totals.closing}
            detail={totals.adjustment ? `Kiểm kê ${totals.adjustment > 0 ? '+' : ''}${formatNumber(totals.adjustment)}` : 'Không có điều chỉnh kiểm kê'} />
        </div>
      )}

      <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
        {loading && !result ? <Loading text="Đang lập báo cáo..." /> : error ? (
          <div className="p-4"><ErrorState title="Không lập được báo cáo" message={error.message} onRetry={reload} /></div>
        ) : items.length === 0 ? (
          <NoResults keyword={keyword} emptyText="Không có sản phẩm nào phát sinh trong kỳ này" icon={ClipboardList} onClear={reportList.search.onClear} />
        ) : (
          <div className={`overflow-x-auto ${loading ? 'opacity-60' : ''}`}>
            <table className="w-full text-sm min-w-[880px]">
              <thead className="bg-gray-50 text-gray-500 text-left">
                <tr>
                  <th className="px-4 py-3 font-medium">ID</th>
                  <th className="px-4 py-3 font-medium">Sản phẩm</th>
                  <th className="px-3 py-3 font-medium text-right">Tồn đầu kỳ</th>
                  <th className="px-3 py-3 font-medium text-right">Nhập hàng</th>
                  <th className="px-3 py-3 font-medium text-right" title="Hàng trả về khi huỷ đơn, hoàn tiền hoặc khách trả tại quầy">Hàng trả về</th>
                  <th className="px-3 py-3 font-medium text-right">Xuất bán</th>
                  <th className="px-3 py-3 font-medium text-right" title="Xuất hàng, xuất huỷ, ngừng kinh doanh">Xuất khác</th>
                  <th className="px-3 py-3 font-medium text-right" title="Chênh lệch của phiếu kiểm kê">Kiểm kê</th>
                  <th className="px-4 py-3 font-medium text-right">Tồn cuối kỳ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {items.map((row) => (
                  <tr key={row.variantId} className="hover:bg-gray-50">
                    <td className="px-4 py-3">
                      <button type="button" onClick={() => onHistory?.(row)} className="font-mono text-xs text-primary-600 hover:underline text-left"
                        title="Xem lịch sử xuất nhập của SKU này"><Highlight text={row.sku} keyword={keyword} /></button>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-xs text-gray-500"><Highlight text={row.productName} keyword={keyword} /> · {row.size}/{row.color}</p>
                    </td>
                    <td className="px-3 py-3 text-right"><Qty value={row.opening} /></td>
                    <td className="px-3 py-3 text-right"><Qty value={row.received} tone="in" /></td>
                    <td className="px-3 py-3 text-right"><Qty value={row.returned} tone="in" /></td>
                    <td className="px-3 py-3 text-right"><Qty value={row.sold} tone="out" /></td>
                    <td className="px-3 py-3 text-right"><Qty value={row.otherOut} tone="out" /></td>
                    <td className="px-3 py-3 text-right"><Qty value={row.adjustment} signed /></td>
                    <td className="px-4 py-3 text-right font-semibold text-gray-900">{formatNumber(row.closing)}</td>
                  </tr>
                ))}
              </tbody>
              {totals && (
                <tfoot className="bg-gray-50 font-semibold text-gray-900 border-t border-gray-200">
                  <tr>
                    <td className="px-4 py-3">Tổng cộng ({formatNumber(totals.skuCount)} SKU)</td>
                    <td className="px-3 py-3 text-right">{formatNumber(totals.opening)}</td>
                    <td className="px-3 py-3 text-right">{formatNumber(totals.received)}</td>
                    <td className="px-3 py-3 text-right">{formatNumber(totals.returned)}</td>
                    <td className="px-3 py-3 text-right">{formatNumber(totals.sold)}</td>
                    <td className="px-3 py-3 text-right">{formatNumber(totals.otherOut)}</td>
                    <td className="px-3 py-3 text-right">{totals.adjustment > 0 ? '+' : ''}{formatNumber(totals.adjustment)}</td>
                    <td className="px-4 py-3 text-right">{formatNumber(totals.closing)}</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
        {result && !error && (
          <Pagination page={result.page} size={result.size} totalItems={result.totalItems} totalPages={result.totalPages}
            onPageChange={setPage} onSizeChange={setSize} />
        )}
      </div>

      <p className="text-xs text-gray-500">
        Tồn cuối kỳ = Tồn đầu kỳ + Nhập hàng + Hàng trả về − Xuất bán − Xuất khác ± Kiểm kê. Số liệu cộng từ lịch sử xuất nhập nên luôn khớp với số tồn hiện tại.
        Mặc định chỉ hiện SKU có tồn hoặc có phát sinh trong kỳ.
      </p>
    </div>
  );
};

export default ReportTab;
