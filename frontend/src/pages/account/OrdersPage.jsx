import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronRight, Package, Paintbrush, RotateCcw, ShoppingBag, Store, Wallet, XCircle } from 'lucide-react';
import { Button, Card, CellStack, EmptyState, Select, Skeleton } from '../../components/ui';
import ErrorState from '../../components/shared/ErrorState';
import Pagination from '../../components/shared/Pagination';
import SearchBox from '../../components/shared/SearchBox';
import DateRangeFilter from '../../components/shared/DateRangeFilter';
import { dateRangeParams } from '../../utils/dateRange';
import useConfirm from '../../hooks/useConfirm';
import useListQuery from '../../hooks/useListQuery';
import useReorder from '../../hooks/useReorder';
import useToast from '../../hooks/useToast';
import { assetUrl } from '../../services/apiClient';
import { invoiceApi } from '../../services/invoiceApi';
import { myOrdersApi } from '../../services/myAccountApi';
import formatCurrency from '../../utils/formatCurrency';
import { formatDate, formatDateTime } from '../../utils/formatDate';
import { INVOICE_STATUS } from '../../utils/invoiceStatus';
import { CUSTOMER_CANCEL_REASONS } from '../../utils/cancelReasons';
import CancelWithRefundModal from '../../components/invoices/CancelWithRefundModal';
import { bankAccountApi } from '../../services/walletApi';

const TABS = [
  { id: 'all', label: 'Tất cả' },
  { id: 'pending', label: 'Chờ xác nhận' },
  { id: 'processing', label: 'Đang xử lý' },
  { id: 'shipping', label: 'Đang giao' },
  { id: 'completed', label: 'Hoàn thành' },
  { id: 'cancelled', label: 'Đã huỷ' },
];

const METHOD_LABEL = { cod: 'Thanh toán khi nhận hàng', bank_transfer: 'Chuyển khoản', wallet: 'Ví LoveTee', cash: 'Tiền mặt tại quầy', card_pos: 'Quẹt thẻ' };

/** Status pill with a dot, as the admin tables. */
const StatusPill = ({ order }) => {
  const status = INVOICE_STATUS[order.invoiceStatus] || INVOICE_STATUS.pending;
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap px-2.5 py-1 rounded-full text-xs font-semibold ${status.badge}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${status.dot}`} aria-hidden="true" /> {order.statusLabel}
    </span>
  );
};

/** First line's picture + name, "và N sản phẩm khác" when there is more than one. */
const OrderLines = ({ order }) => {
  const first = order.lines[0];
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span className="h-11 w-11 shrink-0 rounded-xl bg-warm-100 overflow-hidden flex items-center justify-center">
        {first?.imageUrl ? <img src={assetUrl(first.imageUrl)} alt="" className="w-full h-full object-cover" loading="lazy" />
          : first?.custom ? <Paintbrush className="w-4 h-4 text-warm-400" /> : <ShoppingBag className="w-4 h-4 text-warm-400" />}
      </span>
      <CellStack
        primary={first?.productName}
        secondary={order.moreLines > 0 ? `và ${order.moreLines} sản phẩm khác` : `${first?.option ? `${first.option} · ` : ''}x${first?.quantity}`} />
    </div>
  );
};

const PaymentLine = ({ order }) => {
  const wallet = Number(order.walletAmount) || 0;
  return (
    <span className="inline-flex items-center gap-1">
      {wallet > 0 && <Wallet className="w-3.5 h-3.5" aria-hidden="true" />}
      {wallet > 0 ? `Ví ${formatCurrency(wallet)}${order.paymentMethod !== 'wallet' ? ' + ' : ''}` : ''}
      {order.paymentMethod !== 'wallet' && (METHOD_LABEL[order.paymentMethod] || order.paymentMethod)}
    </span>
  );
};

const OrderActions = ({ order, onCancel, onReorder }) => (
  <div className="flex flex-wrap items-center justify-end gap-2" onClick={(event) => event.stopPropagation()}>
    {order.canCancel && (
      <Button size="sm" variant="ghost" icon={XCircle} className="text-danger-600 hover:bg-danger-50" onClick={() => onCancel(order)}>Huỷ đơn</Button>
    )}
    {order.canReorder && (
      <Button size="sm" variant="outline" icon={RotateCcw} onClick={() => onReorder(order)}>Mua lại</Button>
    )}
  </div>
);

/** /me/orders — "Đơn mua": combobox toolbar (status + counts, search on the server), one table row per order. */
const OrdersPage = () => {
  const confirm = useConfirm();
  const toast = useToast();
  const navigate = useNavigate();
  const list = useListQuery({
    defaults: { tab: 'all', from: '', to: '' },
    fetcher: ({ from, to, ...query }, { signal }) => myOrdersApi.search({ ...query, ...dateRangeParams(from, to) }, { signal }),
  });
  const { params, result, error, loading, reload, setParams, setPage, setSize } = list;
  const counts = result?.counts;
  const statusOptions = TABS.map((tab) => ({
    value: tab.id,
    label: counts ? `${tab.label} (${tab.id === 'all' ? counts.all : counts[tab.id] ?? 0})` : tab.label,
  }));

  const [cancelling, setCancelling] = useState(null); // detail of a paid order being cancelled

  const cancel = async (order) => {
    // already paid by transfer: the customer chooses where the money goes back
    const detail = await invoiceApi.getInvoice(order.invoiceId).catch(() => null);
    if (detail && Number(detail.paidOutsideWallet) > 0) {
      setCancelling(detail);
      return;
    }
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
  const items = result?.page.items || [];

  return (
    <div className="space-y-5">
      <header>
        <h2 className="text-2xl font-bold text-warm-900">Đơn mua</h2>
        <p className="text-sm text-warm-600 mt-1">Đơn online và đơn mua tại quầy của bạn. Huỷ được khi đơn chưa được chuẩn bị.</p>
      </header>

      <Card>
        <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3 p-4 border-b border-warm-100">
          <Select value={params.tab} onChange={(event) => setParams({ tab: event.target.value })} options={statusOptions}
            aria-label="Lọc theo trạng thái" className="sm:w-64 shrink-0" />
          <SearchBox {...list.search} placeholder="Tìm theo mã đơn, tên sản phẩm hoặc SKU…" ariaLabel="Tìm đơn hàng" className="flex-1" />
          <DateRangeFilter from={params.from} to={params.to} onChange={setParams} label="Ngày đặt" />
        </div>
        <div className={`transition-opacity ${loading && result ? 'opacity-60' : ''}`}>
          {error ? <div className="p-4"><ErrorState title="Không tải được đơn hàng" message={error.message} onRetry={reload} /></div>
            : !result ? <div className="p-4 space-y-3">{[0, 1].map((key) => <Skeleton key={key} height="80px" />)}</div>
              : items.length === 0 ? (
                <div className="p-4">
                  <EmptyState icon={ShoppingBag}
                    title={list.keyword ? 'Không tìm thấy đơn phù hợp' : params.tab === 'all' ? 'Bạn chưa có đơn hàng nào' : 'Không có đơn ở mục này'}
                    description={list.keyword ? `Không có đơn nào khớp “${list.keyword}”. Thử mã đơn (INV…) hoặc tên áo khác.`
                      : 'Chọn áo đôi bạn thích, đặt hàng và theo dõi đơn ngay tại đây.'}
                    action={list.keyword ? <Button variant="outline" onClick={list.search.onClear}>Xoá tìm kiếm</Button>
                      : <Link to="/products"><Button>Khám phá áo đôi</Button></Link>} />
                </div>
              ) : (
                <>
                  {/* Desktop / tablet: one table, one row per order */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-sm table-fixed">
                      <colgroup>
                        <col className="w-[18%]" /><col className="w-[34%]" /><col className="w-[16%]" /><col className="w-[13%]" /><col className="w-[19%]" />
                      </colgroup>
                      <thead className="bg-warm-50 text-warm-500 text-left">
                        <tr>
                          <th className="px-4 py-3 font-medium">Mã đơn</th>
                          <th className="px-4 py-3 font-medium">Sản phẩm</th>
                          <th className="px-4 py-3 font-medium text-right">Tổng tiền</th>
                          <th className="px-4 py-3 font-medium">Trạng thái</th>
                          <th className="px-4 py-3" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-warm-100">
                        {items.map((order) => (
                          <tr key={order.invoiceId} onClick={() => navigate(`/me/orders/${order.invoiceId}`)} className="cursor-pointer hover:bg-warm-50/60">
                            <td className="px-4 py-3">
                              <CellStack
                                primary={<span className="font-mono font-semibold">{order.invoiceCode}</span>}
                                secondary={<>{formatDate(order.createdAt)}{order.invoiceChannel === 'pos' && (
                                  <span className="ml-1 inline-flex items-center gap-1"><Store className="w-3 h-3" aria-hidden="true" /> tại quầy</span>
                                )}</>} />
                            </td>
                            <td className="px-4 py-3"><OrderLines order={order} /></td>
                            <td className="px-4 py-3">
                              <CellStack align="right"
                                primary={<span className="font-bold">{formatCurrency(order.grandTotal)}</span>}
                                secondary={<PaymentLine order={order} />} />
                            </td>
                            <td className="px-4 py-3"><StatusPill order={order} /></td>
                            <td className="px-4 py-3">
                              <div className="flex items-center justify-end gap-2">
                                <OrderActions order={order} onCancel={cancel} onReorder={reorder} />
                                <ChevronRight className="w-4 h-4 text-warm-400 shrink-0" aria-hidden="true" />
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Phone: one row per order, stacked */}
                  <ul className="md:hidden divide-y divide-warm-100">
                    {items.map((order) => (
                      <li key={order.invoiceId} className="p-4">
                        <Link to={`/me/orders/${order.invoiceId}`} className="block">
                          <div className="flex items-center gap-2 mb-2">
                            {order.invoiceChannel === 'pos' ? <Store className="w-4 h-4 text-warm-500 shrink-0" aria-hidden="true" /> : <Package className="w-4 h-4 text-warm-500 shrink-0" aria-hidden="true" />}
                            <span className="font-mono font-semibold text-warm-900 truncate">{order.invoiceCode}</span>
                            <span className="ml-auto shrink-0"><StatusPill order={order} /></span>
                          </div>
                          <OrderLines order={order} />
                          <div className="mt-2 flex items-center justify-between text-sm">
                            <span className="text-xs text-warm-500">{formatDateTime(order.createdAt, { seconds: false })}</span>
                            <span className="font-bold text-warm-900 tabular-nums">{formatCurrency(order.grandTotal)}</span>
                          </div>
                        </Link>
                        <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                          <OrderActions order={order} onCancel={cancel} onReorder={reorder} />
                          <Link to={`/me/orders/${order.invoiceId}`}><Button size="sm" variant="secondary" icon={ChevronRight}>Chi tiết</Button></Link>
                        </div>
                      </li>
                    ))}
                  </ul>
                </>
              )}
        </div>
        {result && (
          <Pagination page={result.page.page} size={result.page.size} totalItems={result.page.totalItems}
            totalPages={result.page.totalPages} onPageChange={setPage} onSizeChange={setSize} />
        )}
      </Card>
      <CancelWithRefundModal key={cancelling?.invoiceId || 'none'} open={Boolean(cancelling)} code={cancelling?.invoiceCode}
        paidOutsideWallet={Number(cancelling?.paidOutsideWallet || 0)} walletAmount={Number(cancelling?.walletAmount || 0)}
        reasons={CUSTOMER_CANCEL_REASONS} loadAccounts={bankAccountApi.list} onClose={() => setCancelling(null)}
        onSubmit={async ({ reason, refundMethod, refundBankAccountId }) => {
          await invoiceApi.cancelInvoice(cancelling.invoiceId, reason, { refundMethod, refundBankAccountId });
          toast.success(refundMethod === 'bank_transfer'
            ? `Đã huỷ đơn ${cancelling.invoiceCode}. Shop sẽ chuyển khoản hoàn tiền về tài khoản của bạn.`
            : `Đã huỷ đơn ${cancelling.invoiceCode}. Tiền đã hoàn vào Ví LoveTee.`);
          setCancelling(null);
          reload();
        }} />
    </div>
  );
};

export default OrdersPage;
