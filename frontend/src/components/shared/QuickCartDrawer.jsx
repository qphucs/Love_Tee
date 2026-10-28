import { useEffect, useState, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  X, ShoppingBag, Trash2, ArrowRight, Truck, Plus, Minus, Loader2
} from 'lucide-react';
import useCart from '../../hooks/useCart';
import useAuth from '../../hooks/useAuth';
import useToast from '../../hooks/useToast';
import cartApi from '../../services/cartApi';
import { assetUrl } from '../../services/apiClient';
import { formatCurrency } from '../../utils/formatCurrency';

const FREE_SHIPPING_THRESHOLD = 499000;

export default function QuickCartDrawer() {
  const { isDrawerOpen, closeDrawer, refreshCart } = useCart();
  const { isAuthenticated, canShop } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [cart, setCart] = useState(null);
  const [loading, setLoading] = useState(false);
  const [updatingId, setUpdatingId] = useState(null);

  const fetchCartData = useCallback(async () => {
    if (!canShop) return;
    try {
      setLoading(true);
      const data = await cartApi.getCart();
      setCart(data);
    } catch {
      // Keep silent for quick preview
    } finally {
      setLoading(false);
    }
  }, [canShop]);

  useEffect(() => {
    if (isDrawerOpen) {
      fetchCartData();
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isDrawerOpen, fetchCartData]);

  if (!isDrawerOpen) return null;

  const items = cart?.items || [];
  // Subtotal computed by the server (only lines that can still be bought).
  const subtotal = Number(cart?.subtotalAmount) || 0;
  const hasUnavailableItems = Boolean(cart?.hasUnavailableItems);
  const isFreeShipping = subtotal >= FREE_SHIPPING_THRESHOLD;
  const neededForFreeShipping = Math.max(0, FREE_SHIPPING_THRESHOLD - subtotal);
  const freeShipPercent = Math.min(100, Math.round((subtotal / FREE_SHIPPING_THRESHOLD) * 100));

  const handleUpdateQuantity = async (item, delta) => {
    const newQty = (item.quantity || 1) + delta;
    if (newQty < 1) {
      handleRemoveItem(item);
      return;
    }
    try {
      setUpdatingId(item.cartItemId);
      await cartApi.updateCartItem(item.cartItemId, newQty);
      await fetchCartData();
      refreshCart();
    } catch (err) {
      toast.error(`Không thể cập nhật số lượng: ${err.message}`);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleRemoveItem = async (item) => {
    try {
      setUpdatingId(item.cartItemId);
      await cartApi.removeCartItem(item.cartItemId);
      toast.info(`Đã bỏ ${item.productName || 'sản phẩm'} khỏi giỏ hàng`);
      await fetchCartData();
      refreshCart();
    } catch (err) {
      toast.error(`Lỗi khi xóa sản phẩm: ${err.message}`);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleCheckout = () => {
    closeDrawer();
    navigate('/checkout');
  };

  return (
    <div className="fixed inset-0 z-50 overflow-hidden font-sans">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-gray-900/40 backdrop-blur-xs transition-opacity duration-300"
        onClick={closeDrawer}
      />

      <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
        <div className="w-screen max-w-md bg-white shadow-2xl flex flex-col border-l border-rose-100 animate-in slide-in-from-right duration-300">
          {/* Header */}
          <div className="p-4 sm:p-5 border-b border-rose-100 flex items-center justify-between bg-gradient-to-r from-rose-50/50 to-pinky-50/30">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-primary-100 text-primary-600 flex items-center justify-center">
                <ShoppingBag className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
                  Giỏ hàng của bạn
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-primary-100 text-primary-700">
                    {items.length} món
                  </span>
                </h2>
                <p className="text-[11px] text-gray-500">Love Tee - Thời Trang Cặp Đôi</p>
              </div>
            </div>

            <button
              type="button"
              onClick={closeDrawer}
              className="p-2 text-gray-400 hover:text-gray-700 hover:bg-white rounded-xl transition-colors"
              aria-label="Đóng giỏ hàng"
            >
              <X size={20} />
            </button>
          </div>

          {/* Free Shipping Progress Indicator */}
          <div className="px-5 py-3 bg-gradient-to-r from-rose-50 via-warm-50 to-pinky-50/60 border-b border-rose-100/70">
            <div className="flex items-center justify-between text-xs mb-1.5 font-medium">
              <span className="flex items-center gap-1.5 text-primary-700">
                <Truck className="w-4 h-4 text-primary-600" />
                {isFreeShipping ? (
                  <strong className="text-emerald-700 font-bold">🎉 Bạn đã đủ điều kiện Freeship toàn quốc!</strong>
                ) : (
                  <>
                    Mua thêm <strong className="font-bold text-primary-700">{formatCurrency(neededForFreeShipping)}</strong> để được <strong className="text-primary-700">Freeship</strong>
                  </>
                )}
              </span>
              <span className="text-[11px] font-bold text-rose-500">{freeShipPercent}%</span>
            </div>
            <div className="w-full h-2 bg-white/80 rounded-full overflow-hidden p-0.5 border border-rose-200/50">
              <div
                className="h-full rounded-full bg-gradient-to-r from-primary-500 to-pinky-400 transition-all duration-500"
                style={{ width: `${freeShipPercent}%` }}
              />
            </div>
          </div>

          {/* Cart Item List */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3.5 divide-y divide-gray-100">
            {loading && !cart ? (
              <div className="py-20 flex flex-col items-center justify-center text-gray-400 gap-3">
                <Loader2 className="w-8 h-8 text-primary-500 animate-spin" />
                <p className="text-sm">Đang tải giỏ hàng...</p>
              </div>
            ) : !isAuthenticated ? (
              <div className="py-16 text-center space-y-4">
                <div className="w-16 h-16 rounded-3xl bg-rose-50 text-primary-500 mx-auto flex items-center justify-center border border-rose-100">
                  <ShoppingBag className="w-8 h-8" />
                </div>
                <div>
                  <h3 className="font-bold text-gray-900 text-base">Bạn chưa đăng nhập</h3>
                  <p className="text-xs text-gray-500 mt-1 max-w-xs mx-auto">
                    Đăng nhập tài khoản để đồng bộ giỏ hàng, nhận voucher cặp đôi 50K và lưu tích lũy ngày yêu.
                  </p>
                </div>
                <div className="flex justify-center gap-3 pt-2">
                  <Link
                    to="/login"
                    onClick={closeDrawer}
                    className="px-5 py-2.5 bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold rounded-xl shadow-xs transition-colors"
                  >
                    Đăng nhập ngay
                  </Link>
                  <Link
                    to="/register"
                    onClick={closeDrawer}
                    className="px-5 py-2.5 bg-rose-50 hover:bg-rose-100 text-primary-700 text-xs font-semibold rounded-xl transition-colors"
                  >
                    Đăng ký mới
                  </Link>
                </div>
              </div>
            ) : items.length === 0 ? (
              <div className="py-16 text-center space-y-4">
                <div className="w-16 h-16 rounded-3xl bg-rose-50 text-primary-400 mx-auto flex items-center justify-center border border-rose-100">
                  <ShoppingBag className="w-8 h-8" />
                </div>
                <div>
                  <h3 className="font-bold text-gray-900 text-base">Giỏ hàng đang trống</h3>
                  <p className="text-xs text-gray-500 mt-1 max-w-xs mx-auto">
                    Hãy lựa chọn những mẫu áo đôi tình yêu hot nhất mùa này để hâm nóng tình cảm cùng người ấy nhé!
                  </p>
                </div>
                <Link
                  to="/products"
                  onClick={closeDrawer}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-primary-600 to-rose-500 hover:from-primary-700 text-white text-xs font-bold rounded-xl shadow-sm transition-all"
                >
                  Khám phá bộ sưu tập áo đôi <ArrowRight size={14} />
                </Link>
              </div>
            ) : (
              items.map((item) => (
                <div
                  key={item.cartItemId}
                  className={`pt-3.5 first:pt-0 flex gap-3 group ${item.available === false ? 'opacity-60' : ''}`}
                >
                  <div className="w-20 h-24 rounded-xl overflow-hidden bg-gray-100 border border-gray-200/80 shrink-0 relative">
                    {item.imageUrl ? (
                      <img
                        src={assetUrl(item.imageUrl)}
                        alt={item.productName}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-rose-100 to-pinky-100 flex items-center justify-center text-primary-400">
                        <ShoppingBag size={24} />
                      </div>
                    )}
                    {item.isCustom && (
                      <span className="absolute bottom-1 left-1 bg-primary-600 text-white text-[9px] font-bold px-1.5 py-0.5 rounded shadow-xs">
                        Custom
                      </span>
                    )}
                  </div>

                  <div className="flex-1 min-w-0 flex flex-col justify-between">
                    <div>
                      <div className="flex items-start justify-between gap-1">
                        <h4 className="text-xs font-bold text-gray-900 truncate group-hover:text-primary-600 transition-colors">
                          {item.productName}
                        </h4>
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(item)}
                          disabled={updatingId === item.cartItemId}
                          className="text-gray-300 hover:text-red-500 p-0.5 transition-colors"
                          title="Xóa món này"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>

                      <div className="flex items-center gap-2 text-[11px] text-gray-500 mt-0.5">
                        {item.color && (
                          <span className="inline-flex items-center gap-1">
                            Màu: <strong className="text-gray-700 font-semibold">{item.color}</strong>
                          </span>
                        )}
                        {item.size && (
                          <span className="inline-flex items-center gap-1">
                            Size: <strong className="text-gray-700 font-semibold">{item.size}</strong>
                          </span>
                        )}
                      </div>
                      {item.available === false && (
                        <p className="text-[11px] font-semibold text-red-600 mt-0.5">
                          {item.unavailableReason || 'Sản phẩm đã ngừng bán'}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center justify-between mt-2 pt-2 border-t border-gray-50">
                      <span className="text-xs font-bold text-primary-600">
                        {formatCurrency(item.unitPrice)}
                      </span>

                      {/* Quantity Stepper */}
                      <div className="flex items-center border border-gray-200 rounded-lg overflow-hidden bg-gray-50">
                        <button
                          type="button"
                          disabled={updatingId === item.cartItemId}
                          onClick={() => handleUpdateQuantity(item, -1)}
                          className="p-1 text-gray-500 hover:text-primary-600 hover:bg-white transition-colors disabled:opacity-50"
                          aria-label="Giảm số lượng"
                        >
                          <Minus size={12} />
                        </button>
                        <span className="w-7 text-center text-xs font-semibold text-gray-800">
                          {updatingId === item.cartItemId ? '...' : item.quantity}
                        </span>
                        <button
                          type="button"
                          disabled={updatingId === item.cartItemId}
                          onClick={() => handleUpdateQuantity(item, 1)}
                          className="p-1 text-gray-500 hover:text-primary-600 hover:bg-white transition-colors disabled:opacity-50"
                          aria-label="Tăng số lượng"
                        >
                          <Plus size={12} />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Footer Summary & Checkout */}
          {items.length > 0 && (
            <div className="p-4 sm:p-5 border-t border-rose-100 bg-gradient-to-b from-white to-rose-50/30 space-y-3">
              <div className="space-y-1.5 text-xs text-gray-600">
                <div className="flex justify-between">
                  <span>Tạm tính hàng hóa:</span>
                  <span className="font-semibold text-gray-900">{formatCurrency(subtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Phí giao hàng dự kiến:</span>
                  <span className={isFreeShipping ? 'text-emerald-600 font-bold' : 'font-semibold text-gray-900'}>
                    {isFreeShipping ? 'Miễn phí (0đ)' : formatCurrency(30000)}
                  </span>
                </div>
                <div className="pt-2 border-t border-gray-100 flex justify-between items-baseline">
                  <span className="text-sm font-bold text-gray-900">Tổng thanh toán:</span>
                  <span className="text-base font-extrabold text-primary-600">
                    {formatCurrency(subtotal + (isFreeShipping ? 0 : 30000))}
                  </span>
                </div>
              </div>

              {hasUnavailableItems && (
                <p className="text-[11px] text-red-600 bg-red-50 border border-red-100 rounded-lg px-2.5 py-1.5">
                  Giỏ có sản phẩm không thể đặt. Vui lòng xoá hoặc giảm số lượng trước khi thanh toán.
                </p>
              )}

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <Link
                  to="/cart"
                  onClick={closeDrawer}
                  className="w-full text-center py-2.5 px-3 rounded-xl border border-rose-200 text-xs font-bold text-gray-700 hover:bg-rose-50 transition-colors"
                >
                  Xem giỏ hàng
                </Link>
                <button
                  type="button"
                  onClick={handleCheckout}
                  disabled={hasUnavailableItems}
                  className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-primary-600 to-rose-500 hover:from-primary-700 text-white text-xs font-bold shadow-sm transition-all flex items-center justify-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Thanh toán ngay <ArrowRight size={14} />
                </button>
              </div>

              <p className="text-[11px] text-center text-gray-400">
                🔒 Cam kết bảo mật thanh toán & đổi trả miễn phí trong 30 ngày
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
