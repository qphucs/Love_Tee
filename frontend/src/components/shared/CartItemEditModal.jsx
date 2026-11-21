import { useEffect, useState } from 'react';
import { ImageOff, Loader2, Minus, Plus } from 'lucide-react';
import Modal from '../ui/Modal';
import VariantPicker from './VariantPicker';
import cartApi from '../../services/cartApi';
import { assetUrl } from '../../services/apiClient';
import { getProductById } from '../../services/productApi';
import useToast from '../../hooks/useToast';
import formatCurrency from '../../utils/formatCurrency';
import { unitsLeft, variantPrice } from '../../utils/variantStock';

/**
 * Detail of a cart line (opened from its name or picture): change the colour, the size and the quantity, with what is
 * left in stock for the picked variant. Nothing is saved until "Cập nhật"; the new variant may already be another line
 * of the cart, then the two lines become one (the backend adds the quantities).
 * item: line of GET /cart. onSaved: called after the line was updated, so the cart reloads.
 */
const CartItemEditModal = ({ item, open, onClose, onSaved }) => {
  const toast = useToast();
  const [variants, setVariants] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [color, setColor] = useState('');
  const [variantId, setVariantId] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const [saving, setSaving] = useState(false);

  const cartItemId = item?.cartItemId;
  const productId = item?.productId;

  useEffect(() => {
    if (!open || !productId) return undefined;
    let cancelled = false;
    setLoading(true);
    setLoadError('');
    setVariants([]);
    getProductById(productId)
      .then((detail) => {
        if (cancelled) return;
        const list = detail?.variants || [];
        // the variant of the line, unless it can no longer be sold (then the first one that still can)
        const current = list.find((variant) => variant.variantId === item.variantId);
        const start = current || list.find((variant) => unitsLeft(variant) > 0) || null;
        setVariants(list);
        setColor(start?.color || '');
        setVariantId(start?.variantId ?? null);
        setQuantity(Math.max(1, Math.min(item.quantity, start ? Math.max(unitsLeft(start), 1) : item.quantity)));
      })
      .catch((err) => { if (!cancelled) setLoadError(err.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
    // the line is read when the window opens; later reloads of the cart must not reset what the customer is picking
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, cartItemId, productId]);

  const selected = (variants || []).find((variant) => variant.variantId === variantId) || null;
  const left = selected ? unitsLeft(selected) : 0;
  const changed = Boolean(selected) && (selected.variantId !== item?.variantId || quantity !== item?.quantity);

  const pickVariant = (id) => {
    setVariantId(id);
    const next = (variants || []).find((variant) => variant.variantId === id);
    if (next) setQuantity((current) => Math.max(1, Math.min(current, unitsLeft(next))));
  };

  const pickColor = (next) => {
    setColor(next);
    const sameColor = (variants || []).filter((variant) => variant.color === next);
    const first = (sameColor || []).find((variant) => unitsLeft(variant) > 0) || sameColor[0];
    if (first) pickVariant(first.variantId);
  };

  const changeQuantity = (next) => {
    if (!Number.isFinite(next)) return;
    setQuantity(Math.max(1, Math.min(next, Math.max(left, 1))));
  };

  const save = async () => {
    if (!selected || left <= 0) return;
    if (!changed) {
      onClose();
      return;
    }
    setSaving(true);
    try {
      await cartApi.updateCartItem(cartItemId, quantity, selected.variantId !== item.variantId ? selected.variantId : undefined);
      toast.success('Đã cập nhật sản phẩm trong giỏ hàng');
      onSaved?.();
      onClose();
    } catch {
      // apiClient showed the reason (not enough stock, no longer sold...)
    } finally {
      setSaving(false);
    }
  };

  const image = assetUrl(item?.imageUrl);
  const price = variantPrice(selected, item?.unitPrice);

  return (
    <Modal open={open} title="Chi tiết sản phẩm trong giỏ" size="sm" onClose={onClose} closeDisabled={saving}
      footer={(
        <>
          <button type="button" onClick={onClose} disabled={saving} className="px-4 py-2 rounded-xl border border-gray-200 text-sm text-gray-600">Hủy</button>
          <button type="button" onClick={save} disabled={saving || loading || !selected || left <= 0}
            className="px-4 py-2 rounded-xl bg-primary-600 text-white text-sm font-medium flex items-center gap-2 disabled:opacity-50">
            {saving && <Loader2 className="w-4 h-4 animate-spin" />} Cập nhật
          </button>
        </>
      )}>
      <div className="flex gap-4 mb-5">
        <div className="w-20 h-24 bg-gray-50 overflow-hidden shrink-0 border border-gray-100 flex items-center justify-center">
          {image ? <img src={image} alt={item?.productName} className="w-full h-full object-cover" /> : <ImageOff className="w-6 h-6 text-gray-300" />}
        </div>
        <div className="min-w-0">
          <p className="font-semibold text-gray-900">{item?.productName}</p>
          <p className="text-lg font-bold text-primary-600 mt-1">{formatCurrency(price)}</p>
        </div>
      </div>

      {loading ? (
        <p className="flex items-center justify-center gap-2 py-10 text-sm text-gray-500"><Loader2 className="w-4 h-4 animate-spin" /> Đang tải...</p>
      ) : loadError ? (
        <p className="py-6 text-sm text-red-600">{loadError}</p>
      ) : variants.length === 0 ? (
        <p className="py-8 text-center text-sm text-gray-500">Sản phẩm này hiện không còn bán.</p>
      ) : (
        <div className="space-y-5">
          <VariantPicker variants={variants} color={color} variantId={variantId} onColorChange={pickColor} onVariantChange={pickVariant} />

          <div className="text-sm">
            <p className="font-medium text-gray-700 mb-2">Số lượng</p>
            <div className="flex items-center gap-3">
              <div className="inline-flex items-center border border-gray-200 bg-white overflow-hidden">
                <button type="button" aria-label="Giảm số lượng" disabled={quantity <= 1} onClick={() => changeQuantity(quantity - 1)}
                  className="w-9 h-9 flex items-center justify-center text-gray-500 hover:text-primary-600 hover:bg-gray-50 disabled:opacity-40">
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <input type="text" inputMode="numeric" aria-label="Số lượng" value={quantity}
                  onChange={(event) => { const digits = event.target.value.replace(/\D/g, ''); if (digits) changeQuantity(Number(digits)); }}
                  className="w-12 h-9 text-center text-sm font-medium text-gray-900 border-x border-gray-200 focus:outline-none focus:bg-primary-50" />
                <button type="button" aria-label="Tăng số lượng" disabled={quantity >= left} onClick={() => changeQuantity(quantity + 1)}
                  className="w-9 h-9 flex items-center justify-center text-gray-500 hover:text-primary-600 hover:bg-gray-50 disabled:opacity-40">
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
              <span className={`text-xs ${left <= 0 ? 'text-red-600 font-medium' : left <= 5 ? 'text-amber-600 font-medium' : 'text-gray-500'}`}>
                {left <= 0 ? 'Hết hàng' : `Còn ${left} sản phẩm`}
              </span>
            </div>
          </div>

          {selected && (
            <p className="flex items-center justify-between border-t border-gray-100 pt-4 text-sm text-gray-600">
              <span>Thành tiền</span>
              <span className="text-base font-bold text-gray-900">{formatCurrency(Number(price) * quantity)}</span>
            </p>
          )}
        </div>
      )}
    </Modal>
  );
};

export default CartItemEditModal;
