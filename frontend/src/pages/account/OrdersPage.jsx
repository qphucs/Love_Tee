import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowUpDown, ChevronRight, Package, Paintbrush, RotateCcw, ShoppingBag, Store, Wallet, XCircle } from 'lucide-react';
import { Button, Card, EmptyState, Select, Skeleton, Tabs } from '../../components/ui';
import ErrorState from '../../components/shared/ErrorState';
import Pagination from '../../components/shared/Pagination';
import SearchBox from '../../components/shared/SearchBox';
import useConfirm from '../../hooks/useConfirm';
import useListQuery from '../../hooks/useListQuery';
import useReorder from '../../hooks/useReorder';
import useToast from '../../hooks/useToast';
import { assetUrl } from '../../services/apiClient';
import { invoiceApi } from '../../services/invoiceApi';
import { myOrdersApi } from '../../services/myAccountApi';
import formatCurrency from '../../utils/formatCurrency';
import { formatDateTime } from '../../utils/formatDate';
import { INVOICE_STATUS } from '../../utils/invoiceStatus';
import { CUSTOMER_CANCEL_REASONS } from '../../utils/cancelReasons';

const TABS = [
  { id: 'all', label: 'Tất cả' },
  { id: 'pending', label: 'Chờ xác nhận' },
  { id: 'processing', label: 'Đang xử lý' },
  { id: 'shipping', label: 'Đang giao' },
  { id: 'completed', label: 'Hoàn thành' },
  { id: 'cancelled', label: 'Đã huỷ' },
];

const SORT_OPTIONS = [
  { value: 'newest', label: 'Mới nhất' },
  { value: 'oldest', label: 'Cũ nhất' },
  { value: 'name_asc', label: 'Tên sản phẩm (A-Z)' },
  { value: 'name_desc', label: 'Tên sản phẩm (Z-A)' },
  { value: 'price_desc', label: 'Giá trị cao nhất' },
  { value: 'price_asc', label: 'Giá trị thấp nhất' },
];


const METHOD_LABEL = { cod: 'Thanh toán khi nhận hàng', bank_transfer: 'Chuyển khoản', wallet: 'Ví LoveTee', cash: 'Tiền mặt tại quầy', card_pos: 'Quẹt thẻ' };

/** One order: status, first lines with their pictures, total (and the wallet part), actions. */
const OrderCard = ({ order, index, onCancel, onReorder }) => {
  const reduceMotion = useReducedMotion();
  const status = INVOICE_STATUS[order.invoiceStatus] || INVOICE_STATUS.pending;
  const wallet = Number(order.walletAmount) || 0;
  return (
    <motion.li initial={reduceMotion ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index, 6) * 0.03 }}
      className="bg-white rounded-2xl border border-warm-200/80 overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 px-4 py-3 border-b border-warm-100">
        {order.invoiceChannel === 'pos' ? <Store className="w-4 h-4 text-warm-500" /> : <Package className="w-4 h-4 text-warm-500" />}
        <span className="font-mono font-semibold text-warm-900">{order.invoiceCode}</span>
        <span className="text-xs text-warm-500">{formatDateTime(order.createdAt, { seconds: false })}{order.invoiceChannel === 'pos' ? ' · tại quầy' : ''}</span>
        <span className={`ml-auto px-2.5 py-1 rounded-full text-xs font-semibold ${status.badge}`}>{order.statusLabel}</span>
      </div>
      <Link to={`/me/orders/${order.invoiceId}`} className="block px-4 py-3 hover:bg-warm-50/60 transition">
        <ul className="space-y-3">
          {order.lines.map((line, lineIndex) => (
            <li key={lineIndex} className="flex items-center gap-3">
              <span className="w-14 h-14 shrink-0 rounded-xl bg-warm-100 overflow-hidden flex items-center justify-center">
                {line.imageUrl ? <img src={assetUrl(line.imageUrl)} alt="" className="w-full h-full object-cover" loading="lazy" />
                  : line.custom ? <Paintbrush className="w-5 h-5 text-warm-400" /> : <ShoppingBag className="w-5 h-5 text-warm-400" />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-warm-900 truncate">{line.productName}</p>
                <p className="text-xs text-warm-500 truncate">{line.option}{line.option ? ' · ' : ''}x{line.quantity}</p>
              </div>
              <span className="text-sm text-warm-700 tabular-nums">{formatCurrency(line.lineTotal)}</span>
            </li>
          ))}
        </ul>
        {order.moreLines > 0 && <p className="mt-2 text-xs text-warm-500">và {order.moreLines} sản phẩm khác</p>}
      </Link>
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 px-4 py-3 bg-warm-50/60 border-t border-warm-100">
        <div className="text-sm text-warm-600">
          <span>{order.itemCount} sản phẩm · </span>
          <span className="font-bold text-warm-900 text-base tabular-nums">{formatCurrency(order.grandTotal)}</span>
          <p className="text-xs text-warm-500 inline-flex items-center gap-1 sm:ml-2">
            {wallet > 0 && <><Wallet className="w-3.5 h-3.5" /> Ví {formatCurrency(wallet)}{order.paymentMethod !== 'wallet' ? ' + ' : ''}</>}
            {order.paymentMethod !== 'wallet' && (METHOD_LABEL[order.paymentMethod] || order.paymentMethod)}
          </p>
        </div>
        <div className="sm:ml-auto flex flex-wrap gap-2">
          {order.canCancel && (
            <Button size="sm" variant="ghost" icon={XCircle} className="text-danger-600 hover:bg-danger-50" onClick={() => onCancel(order)}>Huỷ đơn</Button>
          )}
          {order.canReorder && (
            <Button size="sm" variant="outline" icon={RotateCcw} onClick={() => onReorder(order)}>Mua lại</Button>
          )}
          <Link to={`/me/orders/${order.invoiceId}`}>
            <Button size="sm" variant="secondary" icon={ChevronRight}>Chi tiết</Button>
          </Link>
        </div>
      </div>
    </motion.li>
  );
};

/** /me/orders — "Đơn mua": tabs with counts, search on the server (code, product, SKU), cancel with a reason, "Mua lại". */
const OrdersPage = () => {
  const confirm = useConfirm();
  const toast = useToast();
  const list = useListQuery({
    defaults: { tab: 'all', sort: 'newest' },
    fetcher: (query, { signal }) => myOrdersApi.search(query, { signal }),
  });
  const { params, result, error, loading, reload, setParams, setPage, setSize } = list;
  const counts = result?.counts;
  const tabs = TABS.map((tab) => ({ ...tab, count: counts ? (tab.id === 'all' ? counts.all : counts[tab.id]) : undefined }));

  const cancel = async (order) => {
    const ok = await confirm({
      title: `Huỷ đơn hàng ${order.invoiceCode}?`,
      message: 'Đơn đã huỷ không khôi phục được. Voucher còn hạn được trả lại; phần đã trả bằng Ví LoveTee về ví ngay.',
      input: { label: 'Lý do huỷ', required: true, choices: CUSTOMER_CANCEL_REASONS, otherLabel: 'Lý do khác',
        chooseMessage: 'Vui lòng chọn lý do huỷ đơn', requiredMessage: 'Vui lòng nhập lý do huỷ đơn' },
      confirmText: 'Huỷ đơn',
      cancelText: 'Không huỷ',
      tone: 'danger',
      onConfirm: (reason) => invoiceApi.cancelInvoice(order.invoiceId, reason),
    });
    if (!ok) return;
    toast.success(`Đã huỷ đơn hàng ${order.invoiceCode}`);
    reload();
  };

  const reorder = useReorder();

  return (
    <div className="space-y-5">
      <header>
        <h2 className="text-2xl font-bold text-warm-900">Đơn mua</h2>
        <p className="text-sm text-warm-600 mt-1">Đơn online và đơn mua tại quầy của bạn. Huỷ được khi đơn chưa được chuẩn bị.</p>
      </header>

      <Card>
        <Tabs tabs={tabs} activeId={params.tab} onChange={(id) => setParams({ tab: id })} className="px-2" />

        <div className="p-4 border-b border-warm-100 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="flex-1 min-w-0">
            <SearchBox {...list.search} placeholder="Tìm theo mã đơn, tên sản phẩm hoặc SKU…" ariaLabel="Tìm đơn hàng" />
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold text-warm-600 whitespace-nowrap">
              <ArrowUpDown className="w-3.5 h-3.5 text-warm-400" />
              Sắp xếp:
            </span>
            <div className="w-full sm:w-56">
              <Select
                value={params.sort || 'newest'}
                onChange={(e) => setParams({ sort: e.target.value })}
                options={SORT_OPTIONS}
                size="md"
                aria-label="Sắp xếp đơn hàng"
              />
            </div>
          </div>
        </div>
        <div className={`p-4 transition-opacity ${loading && result ? 'opacity-60' : ''}`}>
          {error ? <ErrorState title="Không tải được đơn hàng" message={error.message} onRetry={reload} />
            : !result ? <div className="space-y-3">{[0, 1].map((key) => <Skeleton key={key} height="160px" />)}</div>
              : result.page.items.length === 0 ? (
                <EmptyState icon={ShoppingBag}
                  title={list.keyword ? 'Không tìm thấy đơn phù hợp' : params.tab === 'all' ? 'Bạn chưa có đơn hàng nào' : 'Không có đơn ở mục này'}
                  description={list.keyword ? `Không có đơn nào khớp “${list.keyword}”. Thử mã đơn (INV…) hoặc tên áo khác.`
                    : 'Chọn áo đôi bạn thích, đặt hàng và theo dõi đơn ngay tại đây.'}
                  action={list.keyword ? <Button variant="outline" onClick={list.search.onClear}>Xoá tìm kiếm</Button>
                    : <Link to="/products"><Button>Khám phá áo đôi</Button></Link>} />
              ) : (
                <ul className="grid grid-cols-1 2xl:grid-cols-2 gap-4 items-start">
                  {result.page.items.map((order, index) => (
                    <OrderCard key={order.invoiceId} order={order} index={index} onCancel={cancel} onReorder={reorder} />
                  ))}
                </ul>
              )}
        </div>
        {result && (
          <Pagination page={result.page.page} size={result.page.size} totalItems={result.page.totalItems}
            totalPages={result.page.totalPages} onPageChange={setPage} onSizeChange={setSize} />
        )}
      </Card>
    </div>
  );
};

export default OrdersPage;
