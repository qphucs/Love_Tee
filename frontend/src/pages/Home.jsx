import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShoppingBag, Check } from 'lucide-react';
import ProductCard from '../components/ui/ProductCard';
import Loading from '../components/shared/Loading';
import useAuth from '../hooks/useAuth';
import useCart from '../hooks/useCart';
import useToast from '../hooks/useToast';
import { getCategories, getProducts } from '../services/productApi';
import cartApi from '../services/cartApi';
import { topLevelCategories } from '../utils/categoryTree';

// Promotional coupons shown on the home page (copy of Shop-Home.dc.html); a click copies the code.
const PROMO_COUPONS = [
  { code: 'LOVETEE50', tag: 'Khách hàng mới', title: 'Giảm 50.000 ₫', condition: 'Đơn từ 299.000 ₫' },
  { code: 'COUPLE20', tag: 'Hot nhất', title: 'Giảm 20%', condition: 'Tối đa 100.000 ₫' },
  { code: 'FREESHIP', tag: 'Phổ biến', title: 'Freeship', condition: 'Đơn từ 499.000 ₫' },
  { code: 'LOVE365', tag: 'Cặp đôi', title: 'Quà 1 năm yêu', condition: 'Giảm 10%, tối đa 100.000 ₫' },
];

/** Featured grid: one row of 4 (2 per row on a phone). */
const FEATURED_COUNT = 4;
const SIDE = 'mx-4 sm:mx-6 lg:mx-10';

const Home = () => {
  const { isAuthenticated } = useAuth();
  const { refreshCart } = useCart();
  const toast = useToast();
  const navigate = useNavigate();

  const [featuredProducts, setFeaturedProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [activeCategory, setActiveCategory] = useState('all'); // 'all' or a categoryId
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [productError, setProductError] = useState('');
  const [copiedCode, setCopiedCode] = useState(null);

  useEffect(() => {
    getCategories()
      .then((data) => setCategories(data || []))
      .catch(() => setCategories([]));
  }, []);

  // Featured products of the picked category chip
  useEffect(() => {
    let cancelled = false;
    setLoadingProducts(true);
    getProducts({ size: FEATURED_COUNT, sort: 'createdAt,desc', categoryId: activeCategory === 'all' ? undefined : activeCategory })
      .then((data) => { if (!cancelled) { setFeaturedProducts(data?.items || []); setProductError(''); } })
      .catch((err) => { if (!cancelled) setProductError(err.message); })
      .finally(() => { if (!cancelled) setLoadingProducts(false); });
    return () => { cancelled = true; };
  }, [activeCategory]);

  const handleCopyCoupon = (code) => {
    navigator.clipboard?.writeText(code);
    setCopiedCode(code);
    toast.success(`Đã sao chép mã ưu đãi "${code}" thành công!`);
    setTimeout(() => setCopiedCode(null), 2500);
  };

  const handleQuickAddToCart = async (product) => {
    if (!isAuthenticated) {
      toast.info('Vui lòng đăng nhập để thêm sản phẩm vào giỏ hàng');
      navigate('/login');
      return;
    }
    const variant = product?.variants?.[0];
    if (!variant) {
      navigate(`/products/${product.productId}`);
      return;
    }
    try {
      await cartApi.addToCart({ variantId: variant.variantId, quantity: 1 });
      toast.success(`Đã thêm "${product.productName}" vào giỏ hàng`);
      refreshCart();
    } catch (err) {
      toast.error(`Không thể thêm vào giỏ: ${err.message}`);
    }
  };

  return (
    <div className="round-ui w-full pb-10 text-ink">
      {/* Hero: copy card + photo */}
      <section className={`${SIDE} mt-6 grid gap-5 lg:grid-cols-[1.15fr_1fr]`}>
        <div className="ds-card flex flex-col justify-center gap-[18px] p-7 sm:p-12">
          <span className="ds-tag self-start">Bộ sưu tập mùa tình yêu 2026</span>
          <h1 className="text-[34px] sm:text-[44px] lg:text-[52px] font-extrabold leading-[1.05] tracking-[-0.03em]">
            Gắn kết yêu thương.<br />
            <span className="text-btn">Qua từng sợi vải.</span>
          </h1>
          <p className="max-w-[480px] text-base leading-relaxed text-warm-500">
            Áo đôi thiết kế cho từng cặp. Chọn size riêng cho hai bạn, thêm tên hoặc ngày kỷ niệm nếu muốn.
          </p>
          <div className="mt-1.5 flex flex-wrap gap-2.5">
            <Link to="/products" className="ds-btn ds-btn-p">Khám phá bộ sưu tập</Link>
            <Link to="/products?allowCustomization=true" className="ds-btn ds-btn-s">Tự thiết kế áo</Link>
          </div>
        </div>
        <img src="/hero/couple-tee.jpg" alt="Áo thun đôi LoveTee màu trắng và đen thêu trái tim"
          className="h-full min-h-[260px] w-full rounded-[18px] bg-warm-100 object-cover lg:min-h-[380px]" />
      </section>

      {/* Featured products */}
      <section className={`${SIDE} mt-7 flex flex-col gap-3 md:flex-row md:items-center md:justify-between md:gap-6`}>
        <div className="shrink-0">
          <p className="text-xs font-bold uppercase tracking-[0.08em] text-btn">LoveTee Collection</p>
          <h2 className="mt-1 text-[26px] font-extrabold tracking-[-0.02em]">Sản phẩm nổi bật</h2>
        </div>
        <div className="-mx-1 flex min-w-0 gap-2 overflow-x-auto px-1 pb-1 md:pb-0">
          {[{ categoryId: 'all', categoryName: 'Tất cả' }, ...topLevelCategories(categories)].map((category) => {
            const active = String(activeCategory) === String(category.categoryId);
            return (
              <button key={category.categoryId} type="button" aria-pressed={active}
                onClick={() => setActiveCategory(category.categoryId)}
                className={`ds-chip ${active ? 'ds-chip-on' : ''}`}>
                {category.categoryName}
              </button>
            );
          })}
        </div>
      </section>

      <section className={`${SIDE} mt-4`}>
        {loadingProducts ? (
          <div className="py-24"><Loading text="Đang tải sản phẩm..." /></div>
        ) : productError ? (
          <div className="ds-card py-16 text-center font-semibold text-btn">Không thể tải danh sách sản phẩm: {productError}</div>
        ) : featuredProducts.length === 0 ? (
          <div className="ds-card py-16 text-center text-warm-500">Chưa có sản phẩm nào trong danh mục này.</div>
        ) : (
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {featuredProducts.slice(0, FEATURED_COUNT).map((product) => (
              <div key={product.productId} className="flex flex-col gap-2">
                <ProductCard product={product} />
                <button type="button" onClick={() => handleQuickAddToCart(product)}
                  className="ds-btn ds-btn-s h-10 w-full text-[13px]">
                  <ShoppingBag className="h-4 w-4" aria-hidden="true" /> Thêm vào giỏ
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Vouchers: black / red cards, the code at the bottom; a click copies it */}
      <section className={`${SIDE} mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4`}>
        {PROMO_COUPONS.map((coupon, index) => (
          <button key={coupon.code} type="button" onClick={() => handleCopyCoupon(coupon.code)}
            aria-label={`Sao chép mã ${coupon.code}`}
            className={`flex min-h-[150px] flex-col gap-1.5 rounded-[18px] p-[18px] text-left text-white transition-opacity hover:opacity-95 ${index % 2 ? 'bg-btn' : 'bg-ink'}`}>
            <span className="text-xs opacity-80">{coupon.tag}</span>
            <span className="text-[26px] font-extrabold leading-tight">{coupon.title}</span>
            <span className="text-[13px] opacity-85">{coupon.condition}</span>
            <span className="mt-auto flex items-center justify-between gap-2 font-mono text-[13px] font-bold">
              {coupon.code}
              {copiedCode === coupon.code && (
                <span className="inline-flex items-center gap-1 font-sans text-xs font-semibold"><Check className="h-3.5 w-3.5" /> Đã chép</span>
              )}
            </span>
          </button>
        ))}
      </section>

      {/* Love Day */}
      <section className={`${SIDE} ds-card mt-7 flex flex-col justify-between gap-6 px-6 py-7 sm:px-8 md:flex-row md:items-center`}>
        <div className="flex max-w-[620px] flex-col gap-2">
          <span className="ds-tag self-start">Love Day</span>
          <h2 className="text-2xl font-extrabold tracking-[-0.02em]">Đếm từng ngày yêu, nhận quà cột mốc</h2>
          <p className="text-sm leading-relaxed text-warm-500">
            Tạo hồ sơ cặp đôi để cùng theo dõi cột mốc 100, 365, 500 ngày. Voucher được tặng thẳng vào ví của hai bạn.
          </p>
        </div>
        <Link to="/loveday" className="ds-btn ds-btn-p self-start md:self-auto">Tạo hồ sơ cặp đôi</Link>
      </section>
    </div>
  );
};

export default Home;
