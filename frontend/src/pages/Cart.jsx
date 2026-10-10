import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Trash2, Ticket, ChevronRight, Truck, ShoppingBag, AlertCircle, X } from 'lucide-react';
import { cartApi } from '../services/cartApi';
import { assetUrl } from '../services/apiClient';
import voucherApi from '../services/voucherApi';
import VoucherPickerModal from '../components/shared/VoucherPickerModal';
import { formatCurrency } from '../utils/formatCurrency';
import Loading from '../components/shared/Loading';
import EmptyState from '../components/shared/EmptyState';
import useCart from '../hooks/useCart';

const Cart = () => {
  const { refreshCart } = useCart();
  const [items, setItems] = useState([]);
  const [actionError, setActionError] = useState('');
  const [voucherMessage, setVoucherMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState(null);
  const [error, setError] = useState(null);
  // a discontinued product in the cart blocks the checkout until it is removed
  const unavailableCount = items.filter((item) => item.available === false).length;

  // Voucher and summary states
  const [voucherInput, setVoucherInput] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [applying, setApplying] = useState(false);
  const [appliedVouchers, setAppliedVouchers] = useState([]);
  const [subtotal, setSubtotal] = useState(0);
  const [discount, setDiscount] = useState(0);
  const [shipping, setShipping] = useState(30000);
  const [grandTotal, setGrandTotal] = useState(0);

  // Totals always come from the backend preview (same rules as checkout).
  const refreshPreview = useCallback(async (vouchers = []) => {
    try {
      const preview = await cartApi.previewCheckout({ voucherCodes: vouchers });
      setSubtotal(Number(preview?.subtotalAmount) || 0);
      setDiscount(Number(preview?.discountAmount) || 0);
      setShipping(Number(preview?.shippingFee) || 0);
      setGrandTotal(Number(preview?.grandTotal) || 0);
      setAppliedVouchers(preview?.appliedVouchers || []);
      return preview;
    } catch (err) {
      setActionError(`Không tính được tổng tiền: ${err.message}`);
      return null;
    }
  }, []);

  const fetchCart = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await cartApi.getCart();
      setItems(data?.items || []);
      setSubtotal(Number(data?.subtotalAmount) || 0);
      if (data?.items?.length && !data?.hasUnavailableItems) {
        await refreshPreview([]);
      }
    } catch (err) {
      setError(err?.message || 'Không thể tải giỏ hàng. Vui lòng thử lại sau.');
    } finally {
      setLoading(false);
    }
  }, [refreshPreview]);

  useEffect(() => {
    fetchCart();
  }, [fetchCart]);

  const handleUpdateQuantity = async (cartItemId, newQty) => {
    if (newQty < 1) return;
    try {
      setUpdatingId(cartItemId);
      setActionError('');
      const updatedItem = await cartApi.updateCartItem(cartItemId, newQty);
      setItems((current) => current.map((item) => (item.cartItemId === cartItemId ? updatedItem : item)));
      await refreshPreview(appliedVouchers.map((v) => v.code));
      refreshCart();
    } catch (err) {
      setActionError(`Không thể cập nhật số lượng: ${err.message}`);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleRemoveItem = async (cartItemId) => {
    if (!window.confirm('Bạn có chắc muốn xóa sản phẩm này khỏi giỏ hàng?')) return;
    try {
      setUpdatingId(cartItemId);
      setActionError('');
      await cartApi.removeCartItem(cartItemId);
      const remaining = items.filter((item) => item.cartItemId !== cartItemId);
      setItems(remaining);
      if (remaining.length && remaining.every((item) => item.available !== false)) {
        await refreshPreview(appliedVouchers.map((v) => v.code));
      }
      refreshCart();
    } catch (err) {
      setActionError(`Không thể xóa sản phẩm: ${err.message}`);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleClearCart = async () => {
    if (!window.confirm('Bạn có chắc muốn xóa toàn bộ giỏ hàng?')) return;
    try {
      setLoading(true);
      setActionError('');
      await cartApi.clearCart();
      setItems([]);
      setSubtotal(0);
      setDiscount(0);
      setGrandTotal(0);
      setAppliedVouchers([]);
      refreshCart();
    } catch (err) {
      setActionError(`Không thể làm rỗng giỏ hàng: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  /** Checks the code first (exact reason from the backend), then re-prices with every applied code. */
  const applyVoucher = async (rawCode) => {
    const code = rawCode.trim().toUpperCase();
    if (!code) return;
    if (appliedVouchers.some((voucher) => voucher.code === code)) {
      setVoucherMessage('Mã này đã được áp dụng');
      return;
    }
    setApplying(true);
    setVoucherMessage('');
    try {
      const check = await voucherApi.validate(code, subtotal, shipping);
      if (!check.valid) {
        setVoucherMessage(check.message);
        return;
      }
      const preview = await refreshPreview([...appliedVouchers.map((voucher) => voucher.code), code]);
      const rejected = preview?.rejectedVouchers?.find((voucher) => voucher.code === code);
      if (rejected) {
        setVoucherMessage(rejected.message);
      } else {
        setVoucherInput('');
        setPickerOpen(false);
      }
    } catch (err) {
      setVoucherMessage(err.message);
    } finally {
      setApplying(false);
    }
  };

  /**
   * Vouchers chosen in the picker: a voucher replaces the applied one of the same kind (one percent/fixed and one
   * free-shipping voucher per order), then the order is priced again by the backend.
   */
  const applyPicked = async (picked) => {
    const kindOf = (type) => (type === 'percent' || type === 'fixed' ? 'goods' : type);
    const kinds = new Set(picked.map((voucher) => kindOf(voucher.discountType)));
    const codes = [
      ...appliedVouchers.filter((voucher) => !kinds.has(kindOf(voucher.discountType))).map((voucher) => voucher.code),
      ...picked.map((voucher) => voucher.code),
    ];
    setApplying(true);
    setVoucherMessage('');
    try {
      const preview = await refreshPreview(codes);
      const rejected = preview?.rejectedVouchers?.find((item) => picked.some((voucher) => voucher.code === item.code));
      if (rejected) {
        setVoucherMessage(`${rejected.code}: ${rejected.message}`);
      }
      setPickerOpen(false);
    } catch (err) {
      setVoucherMessage(err.message);
    } finally {
      setApplying(false);
    }
  };

  const handleApplyVoucher = (e) => {
    e.preventDefault();
    applyVoucher(voucherInput);
  };

  const removeVoucher = async (code) => {
    setVoucherMessage('');
    await refreshPreview(appliedVouchers.map((voucher) => voucher.code).filter((item) => item !== code));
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
          {actionError && (
            <div className="bg-red-50 border border-red-100 text-red-700 text-sm p-3 rounded-xl flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" /> {actionError}
            </div>
          )}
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
                  const displayImage = assetUrl(item.imageUrl) || fallbackImg;

                  return (
                    <div
                      key={item.cartItemId}
                      className={`pt-6 first:pt-0 flex gap-4 transition-opacity ${
                        updatingId === item.cartItemId || item.available === false ? 'opacity-60' : 'opacity-100'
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
                              {item.available === false && (
                                <span className="ml-2 align-middle text-xs font-medium bg-red-50 text-red-600 border border-red-200 px-2 py-0.5 rounded-md">
                                  {item.unavailableReason || 'Sản phẩm đã ngừng bán'}
                                </span>
                              )}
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
                <button type="button" onClick={() => setPickerOpen(true)} className="text-xs font-semibold text-pink-600 hover:underline">
                  Chọn voucher
                </button>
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
                  disabled={applying}
                  className="bg-gray-900 hover:bg-black text-white px-4 py-2 rounded-xl text-sm font-medium transition disabled:opacity-60"
                >
                  {applying ? '...' : 'Áp dụng'}
                </button>
              </div>

              {voucherMessage && <p className="mt-2 text-xs text-red-600">{voucherMessage}</p>}
              {appliedVouchers.length > 0 && (
                <div className="mt-2 space-y-1">
                  {appliedVouchers.map((v, idx) => (
                    <div
                      key={idx}
                      className="text-xs bg-pink-50 text-pink-700 px-2 py-1 rounded-md flex justify-between items-center"
                    >
                      <span>Mã <strong>{v.code}</strong> đã áp dụng</span>
                      <span className="flex items-center gap-2">
                        -{formatCurrency(v.discountAmount)}
                        <button type="button" onClick={() => removeVoucher(v.code)} className="text-pink-500 hover:text-pink-800" aria-label={`Gỡ voucher ${v.code}`}>
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </span>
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

            {unavailableCount > 0 ? (
              <div className="space-y-2">
                <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-xl p-3 flex gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  Giỏ hàng có {unavailableCount} sản phẩm đã ngừng bán. Vui lòng xoá trước khi thanh toán.
                </p>
                <button type="button" disabled className="w-full py-4 bg-gray-300 text-white font-semibold rounded-2xl flex items-center justify-center gap-2 text-lg cursor-not-allowed">
                  Tiến hành đặt hàng <ChevronRight className="w-5 h-5" />
                </button>
              </div>
            ) : (
              <Link
                to="/checkout"
                state={{ voucherCodes: appliedVouchers.map((voucher) => voucher.code) }}
                className="w-full py-4 bg-pink-600 hover:bg-pink-700 text-white font-semibold rounded-2xl shadow-md shadow-pink-200 transition flex items-center justify-center gap-2 text-lg"
              >
                Tiến hành đặt hàng <ChevronRight className="w-5 h-5" />
              </Link>
            )}
          </div>
        </div>
      </div>

      <VoucherPickerModal
        open={pickerOpen}
        reloadKey={`${subtotal}-${shipping}`}
        appliedCodes={appliedVouchers.map((voucher) => voucher.code)}
        busy={applying}
        onPick={applyPicked}
        onClose={() => setPickerOpen(false)}
      />
    </div>
  );
};

export default Cart;
