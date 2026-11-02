import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ShoppingBag } from 'lucide-react';
import ProductCard from '../ui/ProductCard';
import QuickAddModal from './QuickAddModal';
import { getProducts } from '../../services/productApi';

/** Fewer products on narrower screens so the grid (2 / 3 / 5 columns) is always one row. */
const COUNT = 5;
const ROW_CLASSES = ['', '', 'hidden md:block', 'hidden xl:block', 'hidden xl:block'];

/**
 * "Có thể bạn cũng thích": newest products under the cart, one row, each with "Thêm vào giỏ" (colour and size are
 * picked in a small window). Products already in the cart (excludeIds, excludeNames) and sold-out ones are left out; a
 * product just added leaves the row at once, before the cart has been read again.
 * onAdded: called after a product was added, so the cart page reloads its lines.
 */
const CartSuggestions = ({ excludeIds = [], excludeNames = [], onAdded }) => {
  const [products, setProducts] = useState([]);
  const [picking, setPicking] = useState(null);
  const [added, setAdded] = useState([]); // product ids added from this row

  const markAdded = () => {
    if (picking) setAdded((current) => [...current, picking.productId]);
    onAdded?.();
  };

  useEffect(() => {
    let cancelled = false;
    // more than shown: the ones already in the cart are filtered out on the client
    getProducts({ size: 20, sort: 'createdAt,desc' })
      .then((data) => { if (!cancelled) setProducts(data?.items || []); })
      .catch(() => { if (!cancelled) setProducts([]); });
    return () => { cancelled = true; };
  }, []);

  const excludeKey = excludeNames.join('|');
  const excludeIdKey = excludeIds.join('|');
  const addedKey = added.join('|');
  const shown = useMemo(() => {
    const namesInCart = new Set(excludeKey ? excludeKey.split('|') : []);
    const idsOut = new Set([...(excludeIdKey ? excludeIdKey.split('|') : []), ...(addedKey ? addedKey.split('|') : [])].map(String));
    return products.filter((product) => Number(product.totalStock) > 0
      && !idsOut.has(String(product.productId)) && !namesInCart.has(product.productName)).slice(0, COUNT);
  }, [products, excludeKey, excludeIdKey, addedKey]);

  if (shown.length === 0 && !picking) return null;

  return (
    <section className="mt-14" aria-labelledby="cart-suggestions-title">
      <div className="flex items-end justify-between gap-4 mb-5">
        <div>
          <p className="text-xs font-bold tracking-[0.2em] uppercase text-primary-600">Gợi ý cho bạn</p>
          <h2 id="cart-suggestions-title" className="text-2xl font-black text-gray-900 mt-1">Có thể bạn cũng thích</h2>
        </div>
        <Link to="/products" className="inline-flex items-center gap-1 text-sm font-semibold text-primary-600 hover:text-primary-700 whitespace-nowrap">
          Xem tất cả <ArrowRight size={14} />
        </Link>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4">
        {shown.map((product, index) => (
          <div key={product.productId} className={ROW_CLASSES[index] || ''}>
            <ProductCard product={product} />
            <button type="button" onClick={() => setPicking(product)}
              className="mt-2 w-full py-2 bg-primary-50 hover:bg-primary-600 hover:text-white text-primary-700 text-xs font-bold transition-colors flex items-center justify-center gap-1.5 border border-primary-100">
              <ShoppingBag size={14} /> Thêm vào giỏ
            </button>
          </div>
        ))}
      </div>

      <QuickAddModal product={picking} open={Boolean(picking)} onClose={() => setPicking(null)} onAdded={markAdded} />
    </section>
  );
};

export default CartSuggestions;
