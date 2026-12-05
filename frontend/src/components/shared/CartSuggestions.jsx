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
 * picked in a small window). Only sold-out products are left out: one already in the cart stays in the row (the customer may
 * want another colour or size of it).
 * onAdded: called after a product was added, so the cart page reloads its lines.
 */
// kept between the two layouts of the cart page (empty / with lines), so the row does not blink when a product is added
let cachedProducts = [];

const CartSuggestions = ({ onAdded }) => {
  const [products, setProducts] = useState(cachedProducts);
  const [picking, setPicking] = useState(null);

  useEffect(() => {
    let cancelled = false;
    getProducts({ size: 20, sort: 'createdAt,desc' })
      .then((data) => { if (!cancelled) { cachedProducts = data?.items || []; setProducts(cachedProducts); } })
      .catch(() => { if (!cancelled) setProducts([]); });
    return () => { cancelled = true; };
  }, []);

  const shown = useMemo(() => products.filter((product) => Number(product.totalStock) > 0).slice(0, COUNT), [products]);

  if (shown.length === 0 && !picking) return null;

  return (
    <section className="mt-16 border-t border-warm-200 pt-14" aria-labelledby="cart-suggestions-title">
      <div className="mb-8 flex items-end justify-between gap-4">
        <div>
          <p className="eyebrow text-primary-600">Gợi ý cho bạn</p>
          <h2 id="cart-suggestions-title" className="heading-xl mt-3 text-ink">Có thể bạn cũng thích</h2>
        </div>
        <Link to="/products" className="link-more whitespace-nowrap text-ink hover:text-primary-600">
          Xem tất cả <ArrowRight size={14} />
        </Link>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-x-4 gap-y-8">
        {shown.map((product, index) => (
          <div key={product.productId} className={ROW_CLASSES[index] || ''}>
            <ProductCard product={product} />
            <button type="button" onClick={() => setPicking(product)}
              className="mt-3 flex h-9 w-full items-center justify-center gap-1.5 rounded-full border border-warm-300 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink transition-colors hover:border-primary-600 hover:bg-primary-600 hover:text-cream">
              <ShoppingBag size={14} /> Thêm vào giỏ
            </button>
          </div>
        ))}
      </div>

      <QuickAddModal product={picking} open={Boolean(picking)} onClose={() => setPicking(null)} onAdded={onAdded} />
    </section>
  );
};

export default CartSuggestions;
