import { useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Trash2, Ticket, ChevronRight, Truck, ShoppingBag, AlertCircle, X } from 'lucide-react';
import { QuantityStepper } from '../components/ui/NumberInput';
import Checkbox from '../components/ui/Checkbox';
import useConfirm from '../hooks/useConfirm';
import useToast from '../hooks/useToast';
import { cartApi } from '../services/cartApi';
import { assetUrl } from '../services/apiClient';
import voucherApi from '../services/voucherApi';
import VoucherPickerModal from '../components/shared/VoucherPickerModal';
import { formatCurrency } from '../utils/formatCurrency';
import Loading from '../components/shared/Loading';
import EmptyState from '../components/shared/EmptyState';
import CartSuggestions from '../components/shared/CartSuggestions';
import CartItemEditModal from '../components/shared/CartItemEditModal';
import useCart from '../hooks/useCart';
import { trackApplyVoucher, trackBeginCheckout } from '../utils/analytics';

const FALLBACK_IMAGE = 'https://images.unsplash.com/photo-1521572267360-ee0c2909d518?w=500&auto=format&fit=crop&q=60';

/** The two lines of a pair as one block: one tick, one quantity, removed together. */
const PairCartBlock = ({ lines, selected, busy, quantitySync, onToggle, onQuantity, onRemove }) => {
  const [first] = lines;
  const total = lines.reduce((sum, line) => sum + Number(line.lineTotal || 0), 0);
  const unavailable = first.available === false;
  return (
    <div className={`pt-6 first:pt-0 transition-opacity ${busy || unavailable ? 'opacity-60' : 'opacity-100'}`}>
      <div className="rounded-2xl border border-pink-100 bg-pink-50/30 p-4 flex gap-4">
        <div className="flex items-start pt-1">
          <Checkbox checked={selected} disabled={unavailable} onChange={onToggle} aria-label={`Chọn cặp ${first.productName} để thanh toán`} />
        </div>
        <div className="flex-1 min-w-0 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold text-gray-900">
              <span className="mr-2 align-middle text-xs font-semibold bg-pink-600 text-white px-2 py-0.5 rounded-md">Cặp</span>
              {first.productName}
              {unavailable && (
                <span className="ml-2 align-middle text-xs font-medium bg-red-50 text-red-600 border border-red-200 px-2 py-0.5 rounded-md">{first.unavailableReason}</span>
              )}
            </h3>
            <span className="font-bold text-gray-900 whitespace-nowrap">{formatCurrency(first.pairPrice)} / cặp</span>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {lines.map((line, index) => (
              <div key={line.cartItemId} className="flex items-center gap-3 rounded-xl bg-white border border-gray-100 p-2">
                <img src={assetUrl(line.imageUrl) || FALLBACK_IMAGE} alt="" className="w-12 h-14 object-cover rounded-lg bg-gray-50" />
                <p className="text-sm text-gray-700">
                  <span className="block font-medium text-gray-900">Áo {index + 1}</span>
                  {line.color} / {line.size}
                </p>
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between">
            <QuantityStepper key={`${first.cartItemId}-${quantitySync}`} value={first.quantity} min={1}
              max={first.availableQuantity > 0 ? Math.max(first.availableQuantity, first.quantity) : 999}
              disabled={unavailable && !(first.availableQuantity > 0)} label={`Số cặp ${first.productName}`} onCommit={onQuantity} />
            <div className="flex items-center gap-4">
              <span className="text-sm font-semibold text-pink-600">{formatCurrency(total)}</span>
              <button type="button" onClick={onRemove} disabled={busy} className="text-gray-400 hover:text-red-500 transition-colors p-1"
                title="Xoá cả cặp" aria-label={`Xoá cặp ${first.productName}`}>
                <Trash2 className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const Cart = () => {
  const { refreshCart, isSelected, toggleItem, setItemsSelected } = useCart();
  const [items, setItems] = useState([]);
  const [quantitySync, setQuantitySync] = useState(0); // bumped when a quantity change fails: the steppers show the saved value again
  const confirm = useConfirm();
  const toast = useToast();
  const [voucherMessage, setVoucherMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState(null);
  const [error, setError] = useState(null);
  // a discontinued product, or more than what can still be ordered (stock minus pending online orders), cannot be
  // ticked: it stays in the cart until it is removed or reduced, and does not block the other lines
  const selectableItems = items.filter((item) => item.available !== false);
  const unavailableCount = items.length - selectableItems.length;
  // only the ticked lines are priced and ordered; the others stay in the cart
  const selectedItems = items.filter(isSelected);
  const selectedIds = selectedItems.map((item) => item.cartItemId);
  const selectedKey = selectedIds.join(',');
  const allSelected = selectableItems.length > 0 && selectedItems.length === selectableItems.length;
  const someSelected = selectedItems.length > 0 && !allSelected;
  const appliedCodesRef = useRef([]);
  const [editing, setEditing] = useState(null); // cart line whose colour / size / quantity are being changed
  const [priceVersion, setPriceVersion] = useState(0); // bumped when a line changed without changing the ticks

  // Voucher and summary states
  const [voucherInput, setVoucherInput] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [applying, setApplying] = useState(false);
  const [appliedVouchers, setAppliedVouchers] = useState([]);
  const [subtotal, setSubtotal] = useState(0);
  const [discount, setDiscount] = useState(0);
  const [shipping, setShipping] = useState(30000);
  const [grandTotal, setGrandTotal] = useState(0);

  // Totals always come from the backend preview (same rules as checkout), for the ticked lines only.
  const refreshPreview = useCallback(async (vouchers = [], cartItemIds = []) => {
    if (cartItemIds.length === 0) {
      setSubtotal(0);
      setDiscount(0);
      setShipping(0);
      setGrandTotal(0);
      setAppliedVouchers([]);
      appliedCodesRef.current = [];
      return null;
    }
    try {
      const preview = await cartApi.previewCheckout({ voucherCodes: vouchers, cartItemIds });
      setSubtotal(Number(preview?.subtotalAmount) || 0);
      setDiscount(Number(preview?.discountAmount) || 0);
      setShipping(Number(preview?.shippingFee) || 0);
      setGrandTotal(Number(preview?.grandTotal) || 0);
      setAppliedVouchers(preview?.appliedVouchers || []);
      appliedCodesRef.current = (preview?.appliedVouchers || []).map((voucher) => voucher.code);
      return preview;
    } catch (err) {
      toast.error(`Không tính được tổng tiền: ${err.message}`);
      return null;
    }
  }, [toast]);

  const fetchCart = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await cartApi.getCart();
      setItems(data?.items || []);
    } catch (err) {
      setError(err?.message || 'Không thể tải giỏ hàng. Vui lòng thử lại sau.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCart();
  }, [fetchCart]);

  /** A product was added from the suggestions below: reload the lines without the page spinner. */
  const reloadItems = useCallback(async () => {
    try {
      const data = await cartApi.getCart();
      setItems(data?.items || []);
      setPriceVersion((version) => version + 1);
    } catch (err) {
      toast.warning(`Đã thêm vào giỏ nhưng chưa tải lại được giỏ hàng (${err?.message || 'lỗi kết nối'}). Hãy tải lại trang.`);
    }
    refreshCart();
  }, [refreshCart, toast]);

  // Price the ticked lines when the cart is loaded and each time the ticks change (the applied vouchers are kept).
  useEffect(() => {
    if (loading || error) return;
    refreshPreview(appliedCodesRef.current, selectedKey ? selectedKey.split(',').map(Number) : []);
  }, [loading, error, selectedKey, priceVersion, refreshPreview]);

  // Tự động tìm và áp dụng mã giảm giá tốt nhất khi giỏ hàng được load
  const autoVoucherCheckedRef = useRef(false);
  useEffect(() => {
    if (loading || error || autoVoucherCheckedRef.current || !selectedIds.length) return;
    if (appliedVouchers.length > 0) {
      autoVoucherCheckedRef.current = true;
      return;
    }

    let isSubscribed = true;
    voucherApi
      .getCheckoutOptions(selectedIds)
      .then(async (options) => {
        if (!isSubscribed || !options || !options.length) return;
        const eligible = options.filter((v) => v.eligible && Number(v.discountAmount) > 0);
        if (!eligible.length) return;

        // Chọn voucher có giá trị giảm giá cao nhất
        const best = eligible.reduce((prev, cur) =>
          Number(cur.discountAmount) > Number(prev.discountAmount) ? cur : prev
        );

        if (best && best.code) {
          autoVoucherCheckedRef.current = true;
          setVoucherInput(best.code);
          const preview = await refreshPreview([best.code], selectedIds);
          const rejected = preview?.rejectedVouchers?.find((item) => item.code === best.code);
          if (!rejected && isSubscribed) {
            toast.success('Đã tự động áp dụng mã giảm giá tốt nhất cho bạn!');
          }
        }
      })
      .catch((err) => {
        console.warn('Auto voucher check skipped:', err?.message);
      });

    return () => {
      isSubscribed = false;
    };
  }, [loading, error, selectedIds, appliedVouchers.length, refreshPreview, toast]);

  /** One request per settled quantity (the stepper waits 400 ms after the last key or click, or the blur). */
  const handleUpdateQuantity = async (cartItemId, newQty) => {
    if (newQty < 1) return;
    try {
      setUpdatingId(cartItemId);
      const updatedItem = await cartApi.updateCartItem(cartItemId, newQty);
      setItems((current) => current.map((item) => (item.cartItemId === cartItemId ? updatedItem : item)));
      await refreshPreview(appliedVouchers.map((v) => v.code), selectedIds);
      refreshCart();
    } catch {
      // apiClient showed the reason (e.g. not enough stock); the stepper goes back to the saved quantity
      setQuantitySync((key) => key + 1);
    } finally {
      setUpdatingId(null);
    }
  };

  /** Both lines change: they are read again and the totals follow; every line stays where it is on the page. */
  const handleUpdatePair = async (first, quantity) => {
    if (quantity < 1) return;
    try {
      setUpdatingId(first.cartItemId);
      await cartApi.updateCartItem(first.cartItemId, quantity);
      const data = await cartApi.getCart();
      setItems((current) => current.map((item) => data?.items?.find((line) => line.cartItemId === item.cartItemId) || item));
      setPriceVersion((version) => version + 1);
      refreshCart();
    } catch {
      setQuantitySync((key) => key + 1);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleRemovePair = async (lines) => {
    const [first] = lines;
    const ok = await confirm({
      title: 'Xoá cặp khỏi giỏ?',
      message: `Cặp ${first.productName} (${lines.map((line) => `${line.color} / ${line.size}`).join(' + ')}) × ${first.quantity} sẽ bị xoá khỏi giỏ hàng.`,
      confirmText: 'Xoá cả cặp',
      tone: 'danger',
      onConfirm: () => cartApi.removeCartItem(first.cartItemId),
    });
    if (!ok) return;
    setItems((current) => current.filter((item) => item.pairGroupId !== first.pairGroupId));
    toast.success(`Đã xoá cặp ${first.productName} khỏi giỏ hàng`);
    refreshCart();
  };

  const handleRemoveItem = async (item) => {
    const ok = await confirm({
      title: 'Xoá sản phẩm khỏi giỏ?',
      message: `${item.productName}${item.size || item.color ? ` (${[item.color, item.size].filter(Boolean).join(' / ')})` : ''} × ${item.quantity} sẽ bị xoá khỏi giỏ hàng.`,
      confirmText: 'Xoá khỏi giỏ',
      tone: 'danger',
      onConfirm: () => cartApi.removeCartItem(item.cartItemId),
    });
    if (!ok) return;
    const remaining = items.filter((current) => current.cartItemId !== item.cartItemId);
    setItems(remaining); // a removed ticked line changes the ticks, which prices the cart again
    toast.success(`Đã xoá ${item.productName} khỏi giỏ hàng`);
    refreshCart();
  };

  const handleClearCart = async () => {
    const units = items.reduce((sum, item) => sum + item.quantity, 0);
    const ok = await confirm({
      title: 'Xoá toàn bộ giỏ hàng?',
      message: `${items.length} sản phẩm (${units} cái) sẽ bị xoá khỏi giỏ. Voucher đã áp dụng cũng được gỡ.`,
      confirmText: 'Xoá giỏ hàng',
      tone: 'danger',
      onConfirm: () => cartApi.clearCart(),
    });
    if (!ok) return;
    setItems([]);
    setSubtotal(0);
    setDiscount(0);
    setGrandTotal(0);
    setAppliedVouchers([]);
    appliedCodesRef.current = [];
    toast.success('Đã xoá toàn bộ giỏ hàng');
    refreshCart();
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
      const preview = await refreshPreview([...appliedVouchers.map((voucher) => voucher.code), code], selectedIds);
      const rejected = preview?.rejectedVouchers?.find((voucher) => voucher.code === code);
      if (rejected) {
        setVoucherMessage(rejected.message);
      } else {
        trackApplyVoucher(code, check.discountAmount || 0);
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
      const preview = await refreshPreview(codes, selectedIds);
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
    await refreshPreview(appliedVouchers.map((voucher) => voucher.code).filter((item) => item !== code), selectedIds);
  };

  if (loading) {
    return (
      <div className="w-full px-4 sm:px-6 lg:px-10 py-16">
        <Loading text="Đang tải giỏ hàng của bạn..." />
      </div>
    );
  }

  if (error) {
    return (
      <div className="w-full px-4 sm:px-6 lg:px-10 py-16 text-center">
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
      <div className="w-full px-4 sm:px-6 lg:px-10 py-16">
        <EmptyState
          icon={ShoppingBag}
          title="Giỏ hàng của bạn đang trống"
          description="Hãy chọn những mẫu áo thun cặp đôi hoặc set đồ yêu thích để cùng người thương diện đồ đôi nhé!"
          actionText="Khám phá bộ sưu tập"
          actionLink="/products"
        />
        <CartSuggestions onAdded={reloadItems} />
      </div>
    );
  }

  // the backend keeps the two lines of a pair next to each other
  const blocks = items.reduce((list, item) => {
    const last = list[list.length - 1];
    if (item.pairGroupId && last?.pairGroupId === item.pairGroupId) last.lines.push(item);
    else list.push({ pairGroupId: item.pairGroupId, lines: [item] });
    return list;
  }, []);

  const freeShipThreshold = 499000;
  const isFreeShip = subtotal >= freeShipThreshold;
  const shipProgress = Math.min(100, Math.round((subtotal / freeShipThreshold) * 100));

  return (
    <div className="w-full px-4 sm:px-6 lg:px-10 py-12">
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
                <div className="flex items-center gap-3">
                  <Checkbox checked={allSelected} indeterminate={someSelected} disabled={selectableItems.length === 0}
                    onChange={(event) => setItemsSelected(selectableItems.map((item) => item.cartItemId), event.target.checked)}
                    aria-label="Chọn tất cả sản phẩm"
                    label={`Chọn tất cả (${selectableItems.length})`} />
                  <span className="text-sm text-gray-500">
                    Đã chọn {selectedItems.length}/{items.length} sản phẩm
                  </span>
                </div>
                <button
                  onClick={handleClearCart}
                  className="text-sm text-gray-500 hover:text-red-500 transition-colors"
                >
                  Xóa tất cả
                </button>
              </div>

              <div className="divide-y divide-gray-100 space-y-6">
                {blocks.map((block) => {
                  const item = block.lines[0];
                  if (block.pairGroupId) {
                    const ids = block.lines.map((line) => line.cartItemId);
                    const selected = isSelected(item);
                    return (
                      <PairCartBlock key={block.pairGroupId} lines={block.lines} selected={selected} busy={updatingId === item.cartItemId}
                        quantitySync={quantitySync} onToggle={() => setItemsSelected(ids, !selected)}
                        onQuantity={(quantity) => handleUpdatePair(item, quantity)} onRemove={() => handleRemovePair(block.lines)} />
                    );
                  }
                  const displayImage = assetUrl(item.imageUrl) || FALLBACK_IMAGE;

                  return (
                    <div
                      key={item.cartItemId}
                      className={`pt-6 first:pt-0 flex gap-4 transition-opacity ${
                        updatingId === item.cartItemId || item.available === false ? 'opacity-60' : 'opacity-100'
                      }`}
                    >
                      <div className="flex items-center">
                        <Checkbox checked={isSelected(item)} disabled={item.available === false}
                          onChange={() => toggleItem(item.cartItemId)}
                          aria-label={`Chọn ${item.productName || 'sản phẩm'} để thanh toán`} />
                      </div>
                      <button
                        type="button"
                        onClick={() => setEditing(item)}
                        disabled={!item.productId}
                        title={item.productId ? 'Xem chi tiết, đổi màu / size / số lượng' : undefined}
                        aria-label={`Xem chi tiết ${item.productName || 'sản phẩm'}`}
                        className="w-24 h-28 bg-gray-50 rounded-xl overflow-hidden flex-shrink-0 border border-gray-100 enabled:cursor-pointer enabled:hover:border-pink-300 transition-colors"
                      >
                        <img
                          src={displayImage}
                          alt=""
                          className="w-full h-full object-cover"
                        />
                      </button>
                      <div className="flex-1 flex flex-col justify-between">
                        <div>
                          <div className="flex justify-between items-start gap-2 mb-1">
                            <h3 className="font-semibold text-gray-900">
                              <button type="button" onClick={() => setEditing(item)} disabled={!item.productId}
                                className="text-left enabled:cursor-pointer enabled:hover:text-pink-600 transition">
                                {item.productName || 'Sản phẩm áo thun LoveTee'}
                              </button>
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
                          <QuantityStepper key={`${item.cartItemId}-${quantitySync}`} value={item.quantity} min={1}
                            max={item.availableQuantity > 0 ? Math.max(item.availableQuantity, item.quantity) : 999}
                            disabled={item.available === false && !(item.availableQuantity > 0)} label={`Số lượng ${item.productName}`}
                            onCommit={(quantity) => handleUpdateQuantity(item.cartItemId, quantity)} />

                          <div className="flex items-center gap-4">
                            <span className="text-sm font-semibold text-pink-600">
                              {formatCurrency(item.lineTotal)}
                            </span>
                            <button
                              onClick={() => handleRemoveItem(item)}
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
            <h3 className="text-lg font-bold text-gray-900 mb-1">Tóm tắt đơn hàng</h3>
            <p className="text-xs text-gray-500 mb-6">Đã chọn {selectedItems.length} sản phẩm; sản phẩm không chọn vẫn ở lại giỏ hàng.</p>

            {/* Voucher Box */}
            <form onSubmit={handleApplyVoucher} className="mb-6">
              <div className="flex items-center justify-between mb-2">
                <span className="text-gray-600 font-medium flex items-center gap-2 text-sm">
                  <Ticket className="w-4 h-4 text-pink-600" /> Mã khuyến mãi
                </span>
                <button type="button" onClick={() => setPickerOpen(true)} disabled={selectedItems.length === 0}
                  className="text-xs font-semibold text-pink-600 hover:underline disabled:opacity-40 disabled:no-underline">
                  Chọn voucher
                </button>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="NHẬP MÃ VOUCHER"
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
                        -{formatCurrency(v.discountAmount || discount)}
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

            {unavailableCount > 0 && (
              <p className="mb-3 text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-xl p-3 flex gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                {unavailableCount} sản phẩm không đặt được (ngừng bán, hết hàng hoặc vượt số lượng còn lại) nên không chọn được. Hãy xoá hoặc giảm số lượng nếu muốn mua.
              </p>
            )}
            {selectedItems.length === 0 ? (
              <button type="button" disabled className="w-full py-4 bg-gray-300 text-white font-semibold rounded-2xl flex items-center justify-center gap-2 text-lg cursor-not-allowed">
                Chọn sản phẩm để đặt hàng
              </button>
            ) : (
              <Link
                to="/checkout"
                onClick={() => trackBeginCheckout(selectedItems, total, appliedVouchers.map((v) => v.code).join(','))}
                state={{ voucherCodes: appliedVouchers.map((voucher) => voucher.code) }}
                className="w-full py-4 bg-pink-600 hover:bg-pink-700 text-white font-semibold rounded-2xl shadow-md shadow-pink-200 transition flex items-center justify-center gap-2 text-lg"
              >
                Đặt hàng ({selectedItems.length}) <ChevronRight className="w-5 h-5" />
              </Link>
            )}
          </div>
        </div>
      </div>

      <CartSuggestions onAdded={reloadItems} />

      <CartItemEditModal item={editing} open={Boolean(editing)} onClose={() => setEditing(null)} onSaved={reloadItems} />

      <VoucherPickerModal
        open={pickerOpen}
        reloadKey={`${subtotal}-${shipping}`}
        cartItemIds={selectedIds}
        appliedCodes={appliedVouchers.map((voucher) => voucher.code)}
        busy={applying}
        onPick={applyPicked}
        onClose={() => setPickerOpen(false)}
      />
    </div>
  );
};

export default Cart;
