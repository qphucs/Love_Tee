import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Trash2, Ticket, ChevronRight, Truck, ShoppingBag, AlertCircle } from 'lucide-react';
import { cartApi } from '../services/cartApi';
import { formatCurrency } from '../utils/formatCurrency';
import Loading from '../components/shared/Loading';
import EmptyState from '../components/shared/EmptyState';

const Cart = () => {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState(null);
  const [error, setError] = useState(null);

  // Voucher and summary states
  const [voucherInput, setVoucherInput] = useState('COUPLE10');
  const [appliedVouchers, setAppliedVouchers] = useState([]);
  const [subtotal, setSubtotal] = useState(0);
  const [discount, setDiscount] = useState(0);
  const [shipping, setShipping] = useState(30000);
  const [grandTotal, setGrandTotal] = useState(0);

  // Fetch cart on mount
  const fetchCart = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await cartApi.getCart();
      const cartItems = data?.items || [];
      setItems(cartItems);

      const sub = Number(data?.subtotalAmount) || 0;
      setSubtotal(sub);

      // Trigger preview calculation safely
      try {
        await refreshPreview(voucherInput ? [voucherInput] : []);
      } catch (prevErr) {
        console.warn('Preview calculation error:', prevErr);
      }
    } catch (err) {
      console.error('Failed to load cart:', err);
      setError(err?.message || 'Không thể tải giỏ hàng. Vui lòng thử lại sau.');
    } finally {
      setLoading(false);
    }
  };

  const refreshPreview = async (vouchers = []) => {
    try {
      const preview = await cartApi.previewCheckout({
        voucherCodes: vouchers,
      });

      if (preview) {
        setSubtotal(Number(preview.subtotalAmount) || 0);
        setDiscount(Number(preview.discountAmount) || 0);
        setShipping(Number(preview.shippingFee) || 0);
        setGrandTotal(Number(preview.grandTotal) || 0);
        setAppliedVouchers(preview.appliedVouchers || []);
      }
    } catch (err) {
      console.warn('Checkout preview warning:', err);
    }
  };

  useEffect(() => {
    fetchCart();
  }, []);

  const handleUpdateQuantity = async (cartItemId, newQty) => {
    if (newQty < 1) return;
    try {
      setUpdatingId(cartItemId);
      await cartApi.updateCartItem(cartItemId, newQty);
      // Update locally
      const updated = items.map((item) =>
        item.cartItemId === cartItemId
          ? {
              ...item,
              quantity: newQty,
              lineTotal: (Number(item.unitPrice) || 0) * newQty,
            }
          : item
      );
      setItems(updated);
      await refreshPreview(appliedVouchers.map((v) => v.code));
    } catch (err) {
      alert('Không thể cập nhật số lượng: ' + (err.message || 'Lỗi server'));
    } finally {
      setUpdatingId(null);
    }
  };

  const handleRemoveItem = async (cartItemId) => {
    if (!window.confirm('Bạn có chắc muốn xóa sản phẩm này khỏi giỏ hàng?')) return;
    try {
      setUpdatingId(cartItemId);
      await cartApi.removeCartItem(cartItemId);
      const remaining = items.filter((item) => item.cartItemId !== cartItemId);
      setItems(remaining);
      await refreshPreview(appliedVouchers.map((v) => v.code));
    } catch (err) {
      alert('Không thể xóa sản phẩm: ' + (err.message || 'Lỗi server'));
    } finally {
      setUpdatingId(null);
    }
  };

  const handleClearCart = async () => {
    if (!window.confirm('Bạn có chắc muốn xóa toàn bộ giỏ hàng?')) return;
    try {
      setLoading(true);
      await cartApi.clearCart();
      setItems([]);
      setSubtotal(0);
      setDiscount(0);
      setGrandTotal(0);
      setAppliedVouchers([]);
    } catch (err) {
      alert('Không thể làm rỗng giỏ hàng: ' + (err.message || 'Lỗi server'));
    } finally {
      setLoading(false);
    }
  };

  const handleApplyVoucher = async (e) => {
    e.preventDefault();
    if (!voucherInput.trim()) return;
    await refreshPreview([voucherInput.trim()]);
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <Loading text="Đang tải giỏ hàng của bạn..." />
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 text-center">
        <div className="bg-red-50 text-red-600 p-6 rounded-2xl max-w-md mx-auto flex flex-col items-center gap-3">
          <AlertCircle className="w-10 h-10" />
          <p className="font-medium">{error}</p>
          <button
            onClick={fetchCart}
            className="mt-2 px-6 py-2 bg-red-600 text-white rounded-xl hover:bg-red-700 transition"
          >
            Thử lại
          </button>
        </div>
      </div>
    );
  }

  if (!items || items.length === 0) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <EmptyState
          icon={ShoppingBag}
          title="Giỏ hàng của bạn đang trống"
          description="Hãy chọn những mẫu áo thun cặp đôi hoặc set đồ yêu thích để cùng người thương diện đồ đôi nhé!"
          actionText="Khám phá bộ sưu tập"
          actionLink="/products"
        />
      </div>
    );
  }

  const freeShipThreshold = 499000;
  const isFreeShip = subtotal >= freeShipThreshold;
  const shipProgress = Math.min(100, Math.round((subtotal / freeShipThreshold) * 100));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <h1 className="text-3xl font-bold text-gray-900 mb-8 text-center">Giỏ hàng của bạn</h1>

      {/* Stepper */}
      <div className="flex items-center justify-center mb-12 max-w-2xl mx-auto">
        <div className="flex flex-col items-center">
          <div className="w-10 h-10 rounded-full bg-pink-600 text-white flex items-center justify-center font-bold shadow-md">
            1
          </div>
          <span className="text-sm font-medium text-pink-600 mt-2">Giỏ hàng</span>
        </div>
        <div className="w-24 h-1 bg-gray-200 mx-2 mt-[-24px]"></div>
        <div className="flex flex-col items-center">
          <div className="w-10 h-10 rounded-full bg-gray-200 text-gray-500 flex items-center justify-center font-bold">
            2
          </div>
          <span className="text-sm font-medium text-gray-500 mt-2">Giao hàng</span>
        </div>
        <div className="w-24 h-1 bg-gray-200 mx-2 mt-[-24px]"></div>
        <div className="flex flex-col items-center">
          <div className="w-10 h-10 rounded-full bg-gray-200 text-gray-500 flex items-center justify-center font-bold">
            3
          </div>
          <span className="text-sm font-medium text-gray-500 mt-2">Hoàn tất</span>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row gap-8">
        <div className="flex-1 space-y-6">
          {/* Free Ship Progress */}
          <div className="bg-green-50 border border-green-100 p-4 rounded-2xl flex items-center gap-4">
            <div className="w-10 h-10 bg-green-100 rounded-full flex items-center justify-center text-green-600 flex-shrink-0">
              <Truck className="w-5 h-5" />
            </div>
            <div className="flex-1">
              {isFreeShip ? (
                <p className="text-sm font-medium text-green-800 mb-2">
                  🎉 Chúc mừng! Đơn hàng của bạn đã đủ điều kiện <strong>Miễn phí vận chuyển</strong>.
                </p>
              ) : (
                <p className="text-sm font-medium text-green-800 mb-2">
                  Mua thêm <strong>{formatCurrency(freeShipThreshold - subtotal)}</strong> để nhận <strong>Freeship toàn quốc</strong>!
                </p>
              )}
              <div className="w-full h-2 bg-green-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-green-500 rounded-full transition-all duration-300"
                  style={{ width: `${shipProgress}%` }}
                ></div>
              </div>
            </div>
          </div>

          {/* Cart Items */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
            <div className="p-6">
              <div className="flex items-center justify-between border-b border-gray-100 pb-4 mb-4">
                <span className="font-semibold text-gray-900">
                  Sản phẩm trong giỏ ({items.length})
                </span>
                <button
                  onClick={handleClearCart}
                  className="text-sm text-gray-500 hover:text-red-500 transition-colors"
                >
                  Xóa tất cả
                </button>
              </div>

              <div className="divide-y divide-gray-100 space-y-6">
                {items.map((item) => {
                  const fallbackImg =
                    'https://images.unsplash.com/photo-1521572267360-ee0c2909d518?w=500&auto=format&fit=crop&q=60';
                  const displayImage = item.imageUrl || fallbackImg;

                  return (
                    <div
                      key={item.cartItemId}
                      className={`pt-6 first:pt-0 flex gap-4 transition-opacity ${
                        updatingId === item.cartItemId ? 'opacity-50' : 'opacity-100'
                      }`}
                    >
                      <div className="w-24 h-28 bg-gray-50 rounded-xl overflow-hidden flex-shrink-0 border border-gray-100">
                        <img
                          src={displayImage}
                          alt={item.productName}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="flex-1 flex flex-col justify-between">
                        <div>
                          <div className="flex justify-between items-start gap-2 mb-1">
                            <h3 className="font-semibold text-gray-900 hover:text-pink-600 transition">
                              {item.productName || 'Sản phẩm áo thun LoveTee'}
                            </h3>
                            <span className="font-bold text-gray-900 whitespace-nowrap">
                              {formatCurrency(item.unitPrice)}
                            </span>
                          </div>

                          <div className="flex flex-wrap gap-2 mb-3">
                            {item.color && (
                              <span className="text-xs bg-gray-50 text-gray-600 px-2 py-1 rounded-md border border-gray-200">
                                Màu: <strong>{item.color}</strong>
                              </span>
                            )}
                            {item.size && (
                              <span className="text-xs bg-gray-50 text-gray-600 px-2 py-1 rounded-md border border-gray-200">
                                Size: <strong>{item.size}</strong>
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center justify-between">
                          <div className="flex items-center border border-gray-200 rounded-lg overflow-hidden bg-white">
                            <button
                              onClick={() => handleUpdateQuantity(item.cartItemId, item.quantity - 1)}
                              disabled={updatingId === item.cartItemId || item.quantity <= 1}
                              className="w-8 h-8 flex items-center justify-center text-gray-500 hover:bg-gray-50 hover:text-pink-600 transition-colors disabled:opacity-40"
                            >
                              -
                            </button>
                            <span className="w-10 text-center text-sm font-semibold text-gray-900">
                              {item.quantity}
                            </span>
                            <button
                              onClick={() => handleUpdateQuantity(item.cartItemId, item.quantity + 1)}
                              disabled={updatingId === item.cartItemId}
                              className="w-8 h-8 flex items-center justify-center text-gray-500 hover:bg-gray-50 hover:text-pink-600 transition-colors"
                            >
                              +
                            </button>
                          </div>

                          <div className="flex items-center gap-4">
                            <span className="text-sm font-semibold text-pink-600">
                              {formatCurrency(item.lineTotal)}
                            </span>
                            <button
                              onClick={() => handleRemoveItem(item.cartItemId)}
                              disabled={updatingId === item.cartItemId}
                              className="text-gray-400 hover:text-red-500 transition-colors p-1"
                              title="Xóa sản phẩm"
                            >
                              <Trash2 className="w-5 h-5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Order Summary */}
        <div className="w-full lg:w-[380px]">
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 sticky top-24">
            <h3 className="text-lg font-bold text-gray-900 mb-6">Tóm tắt đơn hàng</h3>

            {/* Voucher Box */}
            <form onSubmit={handleApplyVoucher} className="mb-6">
              <div className="flex items-center justify-between mb-2">
                <span className="text-gray-600 font-medium flex items-center gap-2 text-sm">
                  <Ticket className="w-4 h-4 text-pink-600" /> Mã khuyến mãi
                </span>
                <span className="text-xs text-gray-400">Gợi ý: COUPLE10, LOVE50K</span>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Nhập mã voucher"
                  value={voucherInput}
                  onChange={(e) => setVoucherInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl focus:outline-none focus:border-pink-500 uppercase font-mono"
                />
                <button
                  type="submit"
                  className="bg-gray-900 hover:bg-black text-white px-4 py-2 rounded-xl text-sm font-medium transition"
                >
                  Áp dụng
                </button>
              </div>

              {appliedVouchers.length > 0 && (
                <div className="mt-2 space-y-1">
                  {appliedVouchers.map((v, idx) => (
                    <div
                      key={idx}
                      className="text-xs bg-pink-50 text-pink-700 px-2 py-1 rounded-md flex justify-between items-center"
                    >
                      <span>Mã <strong>{v.code}</strong> đã áp dụng</span>
                      <span>-{formatCurrency(v.discountAmount)}</span>
                    </div>
                  ))}
                </div>
              )}
            </form>

            <div className="space-y-3 mb-6 pb-6 border-b border-gray-100 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-500">Tạm tính</span>
                <span className="font-semibold text-gray-900">{formatCurrency(subtotal)}</span>
              </div>
              <div className="flex justify-between text-green-600">
                <span>Giảm giá</span>
                <span>-{formatCurrency(discount)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Phí vận chuyển</span>
                <span className="font-semibold text-gray-900">
                  {shipping === 0 ? 'Miễn phí' : formatCurrency(shipping)}
                </span>
              </div>
            </div>

            <div className="flex justify-between items-end mb-8">
              <span className="font-medium text-gray-900">Tổng thanh toán</span>
              <div className="text-right">
                <div className="text-2xl font-bold text-pink-600">
                  {formatCurrency(grandTotal > 0 ? grandTotal : Math.max(0, subtotal - discount + shipping))}
                </div>
                <p className="text-xs text-gray-400 mt-1">(Đã bao gồm VAT)</p>
              </div>
            </div>

            <Link
              to="/checkout"
              className="w-full py-4 bg-pink-600 hover:bg-pink-700 text-white font-semibold rounded-2xl shadow-md shadow-pink-200 transition flex items-center justify-center gap-2 text-lg"
            >
              Tiến hành đặt hàng <ChevronRight className="w-5 h-5" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Cart;
