import { useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import { ShoppingBag, AlertCircle } from 'lucide-react';
import { QuantityStepper } from '../components/ui/NumberInput';
import Checkbox from '../components/ui/Checkbox';
import useConfirm from '../hooks/useConfirm';
import useToast from '../hooks/useToast';
import { cartApi } from '../services/cartApi';
import ProductThumb from '../components/pos/ProductThumb';
import voucherApi from '../services/voucherApi';
import VoucherPickerModal from '../components/shared/VoucherPickerModal';
import VoucherCodeBox from '../components/shared/VoucherCodeBox';
import { genderTag } from '../utils/genderLabels';
import { formatCurrency } from '../utils/formatCurrency';
import Loading from '../components/shared/Loading';
import EmptyState from '../components/shared/EmptyState';
import CartSuggestions from '../components/shared/CartSuggestions';
import CartItemEditModal from '../components/shared/CartItemEditModal';
import useCart from '../hooks/useCart';
import { groupCartLines, isLineSelectable } from '../utils/cartPairs';
import { discountBadge, isDiscounted } from '../utils/priceDisplay';

/**
 * "Áo cặp" in the cart: its two lines as one block (one tick, one number of pairs, removed together), at the pair
 * price; the original price of the pair is struck through when the pair is cheaper.
 */
const PairCartRow = ({ lines, selected, selectable, updating, quantitySync, onToggle, onQuantity, onRemove }) => {
  const [first] = lines;
  const pairs = first.quantity;
  const total = lines.reduce((sum, line) => sum + Number(line.lineTotal || 0), 0);
  const unavailable = lines.find((line) => line.available === false);
  const left = Math.min(...lines.map((line) => Number(line.availableQuantity || 0)));
  return (
    <div className={`flex flex-wrap items-start gap-3 border-b border-fill py-[18px] last:border-b-0 sm:flex-nowrap sm:gap-4 ${updating || unavailable ? 'opacity-60' : ''}`}>
      <Checkbox checked={selected} disabled={!selectable} onChange={(event) => onToggle(event.target.checked)}
        aria-label={`Chọn cặp ${first.productName} để thanh toán`} />
      <div className="flex shrink-0 -space-x-4">
        {lines.map((line) => (
          <span key={line.cartItemId} className="h-16 w-16 overflow-hidden rounded-[14px] bg-warm-100 ring-2 ring-white sm:h-[70px] sm:w-[70px]">
            <ProductThumb url={line.imageUrl} name={line.productName} className="h-full w-full" />
          </span>
        ))}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="min-w-0 break-words text-[15px] font-semibold leading-snug">
          <span className="mr-2 rounded-full bg-btn px-2 py-0.5 align-middle text-[11px] font-bold text-white">Áo cặp</span>
          {first.productName}
          {unavailable && <span className="ds-tag ml-2 align-middle">{unavailable.unavailableReason || 'Không mua được'}</span>}
        </div>
        <div className="flex flex-col gap-1">
          {lines.map((line, index) => (
            <span key={line.cartItemId} className="flex flex-wrap gap-2 text-xs">
              <b className="text-warm-700">Áo {index + 1}:</b>
              <span className="ds-tag-soft">Màu: {line.color}</span>
              <span className="ds-tag-soft">Size: {line.size}</span>
            </span>
          ))}
        </div>
        <span className="ds-sub">
          {isDiscounted(first.pairOriginalPrice, first.pairPrice) && (
            <span className="mr-1.5 text-warm-400 line-through">{formatCurrency(first.pairOriginalPrice)}</span>
          )}
          {formatCurrency(first.pairPrice)} / cặp
          {discountBadge(first.pairOriginalPrice, first.pairPrice) && (
            <span className="ml-1.5 font-semibold text-price">{discountBadge(first.pairOriginalPrice, first.pairPrice)}</span>
          )}
        </span>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-2.5 max-sm:basis-full max-sm:flex-row max-sm:items-center max-sm:justify-between max-sm:pl-8">
        <span className="font-extrabold text-price tabular-nums">{formatCurrency(total)}</span>
        <QuantityStepper variant="soft" key={`${first.cartItemId}-${quantitySync}`} value={pairs} min={1}
          max={left > 0 ? Math.max(left, pairs) : 99} disabled={Boolean(unavailable) && !(left > 0)} label={`Số cặp ${first.productName}`}
          onCommit={onQuantity} />
        <span className="text-[11px] text-warm-500">{pairs} cặp = {pairs * 2} áo</span>
        <button type="button" onClick={onRemove} disabled={updating} className="h-8 text-xs text-warm-500 hover:text-btn max-md:h-10">
          Xóa cả cặp
        </button>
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
  // the two lines of a pair are ticked together: both must be available
  const selectableItems = items.filter((item) => isLineSelectable(item, items));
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
      if (updatedItem?.pairGroupId) {
        // the number of pairs changes both lines of the pair: read them again
        const data = await cartApi.getCart();
        setItems(data?.items || []);
      } else {
        setItems((current) => current.map((item) => (item.cartItemId === cartItemId ? updatedItem : item)));
      }
      await refreshPreview(appliedVouchers.map((v) => v.code), selectedIds);
      refreshCart();
    } catch {
      // apiClient showed the reason (e.g. not enough stock); the stepper goes back to the saved quantity
      setQuantitySync((key) => key + 1);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleRemoveItem = async (item) => {
    const pair = item.pairGroupId ? items.filter((current) => current.pairGroupId === item.pairGroupId) : null;
    const ok = await confirm({
      title: pair ? 'Xoá cặp áo khỏi giỏ?' : 'Xoá sản phẩm khỏi giỏ?',
      message: pair
        ? `${item.productName}: cặp ${pair.map((line) => `${line.color} / ${line.size}`).join(' + ')} × ${item.quantity} cặp sẽ bị xoá khỏi giỏ hàng (cả hai áo).`
        : `${item.productName}${item.size || item.color ? ` (${[item.color, item.size].filter(Boolean).join(' / ')})` : ''} × ${item.quantity} sẽ bị xoá khỏi giỏ hàng.`,
      confirmText: pair ? 'Xoá cả cặp' : 'Xoá khỏi giỏ',
      tone: 'danger',
      onConfirm: () => cartApi.removeCartItem(item.cartItemId),
    });
    if (!ok) return;
    const remaining = items.filter((current) => (pair ? current.pairGroupId !== item.pairGroupId : current.cartItemId !== item.cartItemId));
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
    if (!code) return false;
    if (appliedVouchers.some((voucher) => voucher.code === code)) {
      setVoucherMessage('Mã này đã được áp dụng');
      return false;
    }
    setApplying(true);
    setVoucherMessage('');
    try {
      const check = await voucherApi.validate(code, subtotal, shipping);
      if (!check.valid) {
        setVoucherMessage(check.message);
        return false;
      }
      const preview = await refreshPreview([...appliedVouchers.map((voucher) => voucher.code), code], selectedIds);
      const rejected = preview?.rejectedVouchers?.find((voucher) => voucher.code === code);
      if (rejected) {
        setVoucherMessage(rejected.message);
        return false;
      }
      setPickerOpen(false);
      return true;
    } catch (err) {
      setVoucherMessage(err.message);
      return false;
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

  const removeVoucher = async (code) => {
    setVoucherMessage('');
    await refreshPreview(appliedVouchers.map((voucher) => voucher.code).filter((item) => item !== code), selectedIds);
  };

  if (loading) {
    return (
      <div className="round-ui w-full px-4 sm:px-6 lg:px-10 py-16">
        <Loading text="Đang tải giỏ hàng của bạn..." />
      </div>
    );
  }

  if (error) {
    return (
      <div className="round-ui w-full px-4 sm:px-6 lg:px-10 py-16 text-center">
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
      <div className="round-ui w-full px-4 sm:px-6 lg:px-10 py-16">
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

  const freeShipThreshold = 499000;
  const isFreeShip = subtotal >= freeShipThreshold;
  const steps = [['1', 'Giỏ hàng'], ['2', 'Giao hàng'], ['3', 'Hoàn tất']];

  return (
    <div className="round-ui w-full text-ink">
      <div className="flex flex-col items-center gap-[18px] px-4 pt-8 sm:px-6 lg:px-10">
        <h1 className="text-[26px] sm:text-[30px] font-extrabold tracking-[-0.02em]">Giỏ hàng của bạn</h1>
        <ol className="flex items-center gap-2 sm:gap-3" aria-label="Các bước đặt hàng">
          {steps.map(([number, label], index) => (
            <li key={number} className="flex items-center gap-2 sm:gap-3" aria-current={index === 0 ? 'step' : undefined}>
              {index > 0 && <span className="h-0.5 w-4 bg-warm-200 sm:w-20" aria-hidden="true" />}
              <span className={`inline-flex h-[30px] w-[30px] items-center justify-center rounded-[10px] text-[13px] font-bold ${index === 0 ? 'bg-btn text-white' : 'bg-warm-100 text-warm-600'}`}>{number}</span>
              <span className={`whitespace-nowrap ${index === 0 ? 'text-[13px] font-bold text-btn' : 'ds-sub'}`}>{label}</span>
            </li>
          ))}
        </ol>
      </div>

      <div className="grid items-start gap-6 px-4 pb-12 pt-6 sm:px-6 lg:grid-cols-2 lg:px-10">
        <div className="flex flex-col gap-4">
          <div className="rounded-[14px] bg-ok-bg px-4 py-3 text-sm font-semibold text-ok">
            {isFreeShip ? (
              <>Chúc mừng! Đơn hàng của bạn đã đủ điều kiện <b>Miễn phí vận chuyển</b>.</>
            ) : (
              <>Mua thêm <b>{formatCurrency(freeShipThreshold - subtotal)}</b> để nhận <b>Miễn phí vận chuyển</b>.</>
            )}
          </div>

          <div className="ds-card px-[22px] py-2">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-warm-100 py-3.5 text-sm">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <Checkbox checked={allSelected} indeterminate={someSelected} disabled={selectableItems.length === 0}
                  onChange={(event) => setItemsSelected(selectableItems.map((item) => item.cartItemId), event.target.checked)}
                  aria-label="Chọn tất cả sản phẩm"
                  label={<b>Chọn tất cả ({selectableItems.length})</b>} />
                <span className="ds-sub">Đã chọn {selectedItems.length}/{items.length} sản phẩm</span>
              </div>
              <button type="button" onClick={handleClearCart} className="h-10 px-1 text-xs text-warm-500 hover:text-btn">Xóa tất cả</button>
            </div>

            {groupCartLines(items).map((row) => {
              if (row.type === 'pair') {
                return (
                  <PairCartRow key={row.key} lines={row.lines} quantitySync={quantitySync}
                    selected={row.lines.every((line) => isSelected(line))}
                    selectable={isLineSelectable(row.lines[0], items)}
                    updating={row.lines.some((line) => line.cartItemId === updatingId)}
                    onToggle={(checked) => setItemsSelected(row.lines.map((line) => line.cartItemId), checked)}
                    onQuantity={(pairs) => handleUpdateQuantity(row.lines[0].cartItemId, pairs)}
                    onRemove={() => handleRemoveItem(row.lines[0])} />
                );
              }
              const { item } = row;
              return (
              <div key={item.cartItemId}
                className={`flex flex-wrap items-center gap-3 sm:flex-nowrap sm:gap-4 border-b border-fill py-[18px] last:border-b-0 transition-opacity ${
                  updatingId === item.cartItemId || item.available === false ? 'opacity-60' : ''}`}>
                <Checkbox checked={isSelected(item)} disabled={item.available === false}
                  onChange={() => toggleItem(item.cartItemId)}
                  aria-label={`Chọn ${item.productName || 'sản phẩm'} để thanh toán`} />
                <button type="button" onClick={() => setEditing(item)} disabled={!item.productId}
                  title={item.productId ? 'Xem chi tiết, đổi màu / size / số lượng' : undefined}
                  aria-label={`Xem chi tiết ${item.productName || 'sản phẩm'}`}
                  className="h-16 w-16 shrink-0 overflow-hidden rounded-[14px] bg-warm-100 sm:h-[76px] sm:w-[76px] enabled:cursor-pointer">
                  <ProductThumb url={item.imageUrl} name={item.productName} className="h-full w-full" />
                </button>
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <div className="min-w-0 break-words text-[15px] font-semibold leading-snug">
                    <button type="button" onClick={() => setEditing(item)} disabled={!item.productId}
                      className="text-left enabled:hover:text-btn">
                      {item.productName || 'Sản phẩm áo thun LoveTee'}
                    </button>
                    {item.available === false && (
                      <span className="ds-tag ml-2 align-middle">{item.unavailableReason || 'Sản phẩm đã ngừng bán'}</span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {item.color && <span className="ds-tag-soft">Màu: {item.color}</span>}
                    {item.size && <span className="ds-tag-soft">Size: {item.size}</span>}
                    {genderTag(item.gender) && <span className="ds-tag-soft">{genderTag(item.gender)}</span>}
                  </div>
                  <span className="ds-sub">
                    {isDiscounted(item.originalUnitPrice, item.unitPrice) && (
                      <span className="mr-1.5 text-warm-400 line-through">{formatCurrency(item.originalUnitPrice)}</span>
                    )}
                    {formatCurrency(item.unitPrice)} / cái
                  </span>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-2.5 max-sm:basis-full max-sm:flex-row max-sm:items-center max-sm:justify-between max-sm:pl-8">
                  <span className="font-extrabold text-price tabular-nums">{formatCurrency(item.lineTotal)}</span>
                  <QuantityStepper variant="soft" key={`${item.cartItemId}-${quantitySync}`} value={item.quantity} min={1}
                    max={item.availableQuantity > 0 ? Math.max(item.availableQuantity, item.quantity) : 999}
                    disabled={item.available === false && !(item.availableQuantity > 0)} label={`Số lượng ${item.productName}`}
                    onCommit={(quantity) => handleUpdateQuantity(item.cartItemId, quantity)} />
                  <button type="button" onClick={() => handleRemoveItem(item)} disabled={updatingId === item.cartItemId}
                    className="h-8 text-xs text-warm-500 hover:text-btn max-md:h-10">
                    Xóa
                  </button>
                </div>
              </div>
              );
            })}
          </div>
          <p className="text-[13px] text-warm-500">Mỗi sản phẩm có thể in tên hoặc ngày kỷ niệm. Xem trước mẫu trước khi gửi shop duyệt.</p>
        </div>

        <aside className="ds-card flex flex-col gap-3.5 p-6 lg:sticky lg:top-24">
          <h2 className="text-lg font-extrabold">Tóm tắt đơn hàng</h2>
          <p className="ds-sub -mt-2">Đã chọn {selectedItems.length} sản phẩm</p>

          <VoucherCodeBox applied={appliedVouchers} onApply={applyVoucher} onRemove={removeVoucher}
            onOpenPicker={() => setPickerOpen(true)} pickerDisabled={selectedItems.length === 0}
            busy={applying} message={voucherMessage} />

          <div className="flex justify-between gap-3 text-sm"><span className="text-warm-500">Tạm tính</span><span>{formatCurrency(subtotal)}</span></div>
          <div className="flex justify-between gap-3 text-sm"><span className="text-warm-500">Giảm giá</span><span className="text-ok">−{formatCurrency(discount)}</span></div>
          <div className="flex justify-between gap-3 text-sm"><span className="text-warm-500">Phí vận chuyển</span><span>{shipping === 0 ? 'Miễn phí' : formatCurrency(shipping)}</span></div>
          <div className="flex items-baseline justify-between gap-3 border-t border-warm-100 pt-3.5">
            <span className="font-bold">Tổng thanh toán</span>
            <span className="text-2xl font-extrabold text-price tabular-nums">
              {formatCurrency(grandTotal > 0 ? grandTotal : Math.max(0, subtotal - discount + shipping))}
            </span>
          </div>
          <p className="ds-sub -mt-2 text-right">Đã bao gồm VAT</p>

          {unavailableCount > 0 && (
            <p className="flex gap-2 rounded-[14px] bg-primary-50 p-3 text-[13px] text-primary-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              {unavailableCount} sản phẩm không đặt được (ngừng bán, hết hàng hoặc vượt số lượng còn lại) nên không chọn được. Hãy xoá hoặc giảm số lượng nếu muốn mua.
            </p>
          )}
          {selectedItems.length === 0 ? (
            <button type="button" disabled className="ds-btn ds-btn-lg ds-btn-s mt-1.5 w-full">Chọn sản phẩm để đặt hàng</button>
          ) : (
            <Link to="/checkout" state={{ voucherCodes: appliedVouchers.map((voucher) => voucher.code) }}
              className="ds-btn ds-btn-lg ds-btn-p mt-1.5 w-full">
              Đặt hàng ({selectedItems.length})
            </Link>
          )}
        </aside>
      </div>

      <div className="px-4 pb-10 sm:px-6 lg:px-10">
        <CartSuggestions onAdded={reloadItems} />
      </div>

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
