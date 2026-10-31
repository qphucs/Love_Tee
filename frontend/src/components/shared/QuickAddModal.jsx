import { useEffect, useState } from 'react';
import { Loader2, ShoppingBag } from 'lucide-react';
import Modal from '../ui/Modal';
import VariantPicker from './VariantPicker';
import cartApi from '../../services/cartApi';
import { getProductById } from '../../services/productApi';
import useToast from '../../hooks/useToast';
import formatCurrency from '../../utils/formatCurrency';
import { unitsLeft, variantPrice } from '../../utils/variantStock';

/**
 * "Thêm vào giỏ" without leaving the page: the customer picks a colour and a size of the product (the list of products
 * has no variants, so they are loaded here) and one unit goes into the cart; the quantity is changed in the cart.
 * product: item of GET /products. onAdded: called after the line was added.
 */
const QuickAddModal = ({ product, open, onClose, onAdded }) => {
  const toast = useToast();
  const [variants, setVariants] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [color, setColor] = useState('');
  const [variantId, setVariantId] = useState(null);
  const [adding, setAdding] = useState(false);

  const productId = product?.productId;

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
        const first = list.find((variant) => unitsLeft(variant) > 0) || null;
        setVariants(list);
        setColor(first?.color || list[0]?.color || '');
        setVariantId(first?.variantId ?? null);
      })
      .catch((err) => { if (!cancelled) setLoadError(err.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [open, productId]);

  const selected = variants.find((variant) => variant.variantId === variantId) || null;
  const soldOutAll = !loading && variants.length > 0 && variants.every((variant) => unitsLeft(variant) <= 0);

  const pickColor = (next) => {
    setColor(next);
    const sameColor = variants.filter((variant) => variant.color === next);
    setVariantId((sameColor.find((variant) => unitsLeft(variant) > 0) || sameColor[0])?.variantId ?? null);
  };

  const add = async () => {
    if (!selected) return;
    setAdding(true);
    try {
      await cartApi.addToCart({ variantId: selected.variantId, quantity: 1 });
      toast.success(`Đã thêm "${product?.productName}" vào giỏ hàng`);
      onAdded?.();
      onClose();
    } catch {
      // apiClient showed the reason (out of stock, discontinued...)
    } finally {
      setAdding(false);
    }
  };

  return (
    <Modal open={open} title={product?.productName || 'Chọn phân loại'} size="sm" onClose={onClose} closeDisabled={adding}
      footer={(
        <>
          <button type="button" onClick={onClose} disabled={adding} className="px-4 py-2 rounded-xl border border-gray-200 text-sm text-gray-600">Hủy</button>
          <button type="button" onClick={add} disabled={adding || !selected || unitsLeft(selected) <= 0}
            className="px-4 py-2 rounded-xl bg-primary-600 text-white text-sm font-medium flex items-center gap-2 disabled:opacity-50">
            {adding ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShoppingBag className="w-4 h-4" />} Thêm vào giỏ
          </button>
        </>
      )}>
      {loading ? (
        <p className="flex items-center justify-center gap-2 py-10 text-sm text-gray-500"><Loader2 className="w-4 h-4 animate-spin" /> Đang tải...</p>
      ) : loadError ? (
        <p className="py-6 text-sm text-red-600">{loadError}</p>
      ) : variants.length === 0 || soldOutAll ? (
        <p className="py-8 text-center text-sm text-gray-500">Sản phẩm này hiện đã hết hàng.</p>
      ) : (
        <div className="space-y-5">
          <VariantPicker variants={variants} color={color} variantId={variantId} onColorChange={pickColor} onVariantChange={setVariantId} />
          {selected && (
            <p className="text-base font-bold text-primary-600">
              {formatCurrency(variantPrice(selected, product?.minPrice))}
              {unitsLeft(selected) > 0 && unitsLeft(selected) <= 5 && (
                <span className="ml-2 text-xs font-medium text-amber-600">Chỉ còn {unitsLeft(selected)}</span>
              )}
            </p>
          )}
        </div>
      )}
    </Modal>
  );
};

export default QuickAddModal;
