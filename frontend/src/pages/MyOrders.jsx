import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Package, ShoppingBag } from 'lucide-react';
import { invoiceApi } from '../services/invoiceApi';
import { formatCurrency } from '../utils/formatCurrency';
import { formatDateTime } from '../utils/formatDate';
import Loading from '../components/shared/Loading';
import EmptyState from '../components/shared/EmptyState';
import ErrorState from '../components/shared/ErrorState';
import Pagination from '../components/shared/Pagination';
import useListParams from '../hooks/useListParams';
import { INVOICE_STATUS } from '../utils/invoiceStatus';

const MyOrders = () => {
  // page and size in the URL (F5 keeps the page); the server pages the orders (API v2)
  const { page, size, setPage, setSize } = useListParams({});
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [cancellingId, setCancellingId] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState(null); // { type: 'success' | 'error', text }

  const fetchOrders = useCallback(async () => {
    try {
      setLoading(true);
      setLoadError('');
      setResult(await invoiceApi.getMyInvoices({ page, size }));
    } catch (err) {
      setLoadError(err.message);
    } finally {
      setLoading(false);
    }
  }, [page, size]);
  const orders = result?.items || [];

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  const handleCancelOrder = async (order) => {
    const reason = window.prompt('Vui lòng nhập lý do hủy đơn hàng:');
    if (!reason || !reason.trim()) return;

    try {
      setCancellingId(order.invoiceId);
      setNotice(null);
      await invoiceApi.cancelInvoice(order.invoiceId, reason.trim());
      await fetchOrders();
      setNotice({ type: 'success', text: `Đã hủy đơn hàng ${order.invoiceCode}.` });
    } catch (err) {
      setNotice({ type: 'error', text: `Không thể hủy đơn: ${err.message}` });
    } finally {
      setCancellingId(null);
    }
  };

  const getStatusBadge = (status) => {
    const config = INVOICE_STATUS[status] || INVOICE_STATUS.pending;
    return <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${config.badge}`}>{config.label}</span>;
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-16">
        <Loading text="Đang tải lịch sử đơn hàng..." />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-16">
        <ErrorState title="Không tải được đơn hàng" message={loadError} onRetry={fetchOrders} />
      </div>
    );
  }

  if (!result || result.totalItems === 0) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-16">
        <EmptyState
          icon={Package}
          title="Bạn chưa có đơn hàng nào"
          description="Các đơn hàng của bạn sẽ được hiển thị và cập nhật trạng thái tại đây sau khi đặt hàng."
          actionText="Bắt đầu mua sắm"
          actionLink="/products"
        />
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Đơn hàng của tôi</h1>
          <p className="text-sm text-gray-500 mt-1">Theo dõi trạng thái và lịch sử các đơn hàng bạn đã đặt</p>
        </div>
        <Link
          to="/products"
          className="text-sm font-semibold text-pink-600 hover:text-pink-700 hover:underline flex items-center gap-1"
        >
          <ShoppingBag className="w-4 h-4" /> Mua sắm thêm
        </Link>
      </div>

      {notice && (
        <div className={`mb-6 p-3 rounded-xl text-sm border ${notice.type === 'success' ? 'bg-green-50 border-green-200 text-green-700' : 'bg-red-50 border-red-200 text-red-700'}`}>
          {notice.text}
        </div>
      )}

      <div className="space-y-6">
        {orders.map((order) => {
          const isCancellable = order.invoiceStatus === 'pending' || order.invoiceStatus === 'confirmed';

          return (
            <div
              key={order.invoiceId}
              className="bg-white rounded-3xl border border-gray-100 shadow-sm p-6 overflow-hidden transition-all hover:shadow-md"
            >
              <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-gray-100">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-pink-50 text-pink-600 rounded-xl flex items-center justify-center font-bold">
                    <Package className="w-5 h-5" />
                  </div>
                  <div>
                    <Link to={`/orders/${order.invoiceId}`} className="font-mono font-bold text-gray-900 text-base hover:text-pink-600">
                      {order.invoiceCode}
                    </Link>
                    <p className="text-xs text-gray-400">
                      Ngày đặt: {order.createdAt ? formatDateTime(order.createdAt) : 'Mới đây'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  {getStatusBadge(order.invoiceStatus)}
                  <span className="text-xs bg-gray-50 text-gray-600 px-2 py-1 rounded-md border border-gray-200 uppercase font-mono">
                    {order.paymentMethod || 'COD'}
                  </span>
                </div>
              </div>

              {/* Items in invoice */}
              <div className="py-4 space-y-3">
                {order.items && order.items.length > 0 ? (
                  order.items.map((item, idx) => (
                    <div key={idx} className="flex justify-between items-center text-sm">
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-full bg-gray-100 text-gray-700 text-xs font-bold flex items-center justify-center">
                          {item.quantity}
                        </span>
                        <div>
                          <p className="font-medium text-gray-900">{item.productName}</p>
                          {item.option && <p className="text-xs text-gray-400">{item.option}</p>}
                        </div>
                      </div>
                      <span className="font-semibold text-gray-900">{formatCurrency(item.lineTotal)}</span>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-gray-400 italic">Sản phẩm áo thun đôi LoveTee</p>
                )}
              </div>

              {/* Footer info & Actions */}
              <div className="pt-4 border-t border-gray-100 flex flex-wrap items-center justify-between gap-4">
                <div className="text-xs text-gray-500">
                  <p>
                    <strong>Người nhận:</strong> {order.receiverName} ({order.receiverPhone})
                  </p>
                  <p className="line-clamp-1">
                    <strong>Địa chỉ:</strong> {order.receiverFullAddress}
                  </p>
                </div>

                <div className="flex items-center gap-4 ml-auto">
                  <div className="text-right">
                    <span className="text-xs text-gray-400">Tổng tiền:</span>
                    <p className="text-lg font-bold text-pink-600">{formatCurrency(order.grandTotal)}</p>
                  </div>

                  <Link
                    to={`/orders/${order.invoiceId}`}
                    className="px-4 py-2 border border-gray-200 text-gray-700 hover:bg-gray-50 text-xs font-semibold rounded-xl transition inline-flex items-center gap-1"
                  >
                    Xem chi tiết <ChevronRight className="w-3.5 h-3.5" />
                  </Link>

                  {isCancellable && (
                    <button
                      onClick={() => handleCancelOrder(order)}
                      disabled={cancellingId === order.invoiceId}
                      className="px-4 py-2 border border-red-200 text-red-600 hover:bg-red-50 text-xs font-semibold rounded-xl transition cursor-pointer disabled:opacity-50"
                    >
                      {cancellingId === order.invoiceId ? 'Đang hủy...' : 'Hủy đơn'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <Pagination page={result.page} size={result.size} totalItems={result.totalItems} totalPages={result.totalPages}
        onPageChange={setPage} onSizeChange={setSize} className="mt-6 bg-white rounded-2xl border border-gray-100" />
    </div>
  );
};

export default MyOrders;
