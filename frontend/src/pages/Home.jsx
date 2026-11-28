import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, ChevronLeft, ChevronRight, Gift, Heart } from 'lucide-react';
import ProductCard from '../components/ui/ProductCard';
import CategoryIcon from '../components/ui/CategoryIcon';
import Loading from '../components/shared/Loading';
import useToast from '../hooks/useToast';
import { getCategories, getProducts } from '../services/productApi';
import { topLevelCategories } from '../utils/categoryTree';

// Promotional coupons shown on the home page; a click copies the code.
const PROMO_COUPONS = [
  { code: 'LOVETEE50', tag: 'Khách hàng mới', title: 'Giảm 50.000 ₫', condition: 'Đơn từ 299.000 ₫' },
  { code: 'COUPLE20', tag: 'Hot nhất', title: 'Giảm 20%', condition: 'Tối đa 100.000 ₫' },
  { code: 'FREESHIP', tag: 'Phổ biến', title: 'Freeship', condition: 'Giảm tối đa bằng phí ship' },
  { code: 'LOVE365', tag: 'Cặp đôi', title: 'Quà 1 năm yêu', condition: 'Giảm 10%, tối đa 100.000 ₫' },
];

/** Featured grid: one row of 4 next to the promo card (2 per row on a phone). */
const FEATURED_COUNT = 4;
const STRIP_COUNT = 8;
const SIDE = 'mx-4 sm:mx-6 lg:mx-10';

/**
 * Banner slides. The first one is the design picture: its photo is cut out of /hero/home-banner-ref.webp (1344×896,
 * the photo part is x 600–1268, y 113–435) so "Better Together" is part of it. The others use plain photos.
 */
const SLIDES = [
  { headline: 'Cùng nhau, mặc đẹp hơn', cut: true },
  { headline: 'Hoodie đôi, ấm cả mùa', photo: '/hero/couple-hoodie.jpg' },
  { headline: 'Nón đôi, đi đâu cũng có nhau', photo: '/hero/couple-cap.jpg' },
];

const SectionTitle = ({ children, to = '/products', linkText = 'Xem tất cả', size = 'md' }) => (
  <div className="flex items-center justify-between gap-4">
    <h2 className="flex items-center gap-3 text-[22px] font-semibold tracking-normal text-ink">
      <span className="h-6 w-1 rounded-full bg-btn" aria-hidden="true" /> {children}
    </h2>
    <Link to={to} className={`inline-flex items-center gap-1.5 font-medium text-ink hover:text-btn ${size === 'sm' ? 'text-xs' : 'text-sm'}`}>
      {linkText} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
    </Link>
  </div>
);

/** Script "Love Tee" with the little heart and swoosh. */
const Wordmark = () => (
  <div className="flex items-end gap-[1.5cqw]">
    <span className="font-['Mrs_Saint_Delafield'] text-[56px] leading-[0.9] text-primary-700 [-webkit-text-stroke:0.5px] lg:text-[8.6cqw]">Love Tee</span>
    <svg viewBox="0 0 120 50" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"
      className="mb-[1.2cqw] hidden w-[11cqw] text-primary-700 lg:block" aria-hidden="true">
      <path d="M30 30C20 22 20 8 30 8c4 0 7 3 8 6 1-3 4-6 8-6 10 0 10 14 0 22l-8 7z" transform="translate(12 -2) scale(.85)" />
      <path d="M2 44C30 48 70 40 118 28" />
    </svg>
  </div>
);

const Hero = () => {
  const [index, setIndex] = useState(0);
  const slide = SLIDES[index];
  const go = (step) => setIndex((current) => (current + step + SLIDES.length) % SLIDES.length);

  return (
    <section aria-roledescription="carousel" aria-label="Banner"
      className={`${SIDE} relative mt-1 overflow-hidden rounded-[22px] bg-gradient-to-r from-[#eee1d4] via-[#e2d0bf] to-[#d6bfab] shadow-card [container-type:inline-size]`}>
      <div className="flex flex-col lg:block lg:aspect-[1288/322]">
        {/* copy */}
        <div className="relative z-10 flex flex-col justify-center gap-[1.4cqw] px-6 pb-4 pt-8 sm:px-10 lg:absolute lg:inset-y-0 lg:left-0 lg:w-[52%] lg:gap-[0.8cqw] lg:p-0 lg:pl-[13cqw]">
          <Wordmark />
          <p className="font-['Playfair_Display'] text-[26px] italic leading-tight text-primary-800 lg:text-[2.6cqw]">
            {slide.headline} <Heart className="ml-1 inline h-[0.8em] w-[0.8em]" aria-hidden="true" />
          </p>
          <p className="text-sm text-primary-800 lg:text-[max(13px,1.2cqw)]">Thời trang cặp đôi hiện đại, tối giản và đầy cảm xúc.</p>
          <div className="mt-2 flex flex-wrap gap-3 lg:mt-[0.6cqw]">
            <Link to="/products" className="inline-flex h-11 items-center gap-2 rounded-full bg-btn px-6 text-sm font-semibold text-white shadow-btn hover:bg-btn-hover lg:h-[3.6cqw] lg:min-h-9 lg:px-[2cqw] lg:text-[max(12px,1.05cqw)]">
              Khám phá ngay <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link to="/products" className="inline-flex h-11 items-center rounded-full border border-btn/60 px-6 text-sm font-medium text-primary-700 hover:bg-white/40 lg:h-[3.6cqw] lg:min-h-9 lg:px-[2cqw] lg:text-[max(12px,1.05cqw)]">
              Xem bộ sưu tập
            </Link>
          </div>
        </div>

        {/* photo */}
        <div className="relative aspect-[668/322] w-full overflow-hidden lg:absolute lg:inset-y-0 lg:right-[3.8%] lg:aspect-auto lg:w-[51.9%]"
          style={{ maskImage: 'linear-gradient(90deg, transparent 0, #000 16%, #000 94%, transparent 100%)', WebkitMaskImage: 'linear-gradient(90deg, transparent 0, #000 16%, #000 94%, transparent 100%)' }}>
          {slide.cut ? (
            <img src="/hero/home-banner-ref.webp" alt="Cặp đôi mặc áo polo nâu và kem LoveTee" className="absolute max-w-none"
              style={{ width: '201.2%', left: '-89.8%', top: '-35.1%' }} />
          ) : (
            <img src={slide.photo} alt="" className="h-full w-full object-cover" />
          )}
        </div>
      </div>

      <button type="button" onClick={() => go(-1)} aria-label="Banner trước"
        className="absolute left-3 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/35 text-white hover:bg-black/50 max-lg:hidden">
        <ChevronLeft className="h-5 w-5" aria-hidden="true" />
      </button>
      <button type="button" onClick={() => go(1)} aria-label="Banner sau"
        className="absolute right-3 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/35 text-white hover:bg-black/50 max-lg:hidden">
        <ChevronRight className="h-5 w-5" aria-hidden="true" />
      </button>
      <div className="absolute bottom-3 left-6 flex gap-2 lg:bottom-[3.4cqw] lg:left-[3.6cqw]">
        {SLIDES.map((item, dot) => (
          <button key={item.headline} type="button" onClick={() => setIndex(dot)} aria-label={`Banner ${dot + 1}`} aria-current={dot === index}
            className={`h-2.5 w-2.5 rounded-full ${dot === index ? 'bg-btn' : 'bg-white/90'}`} />
        ))}
      </div>
    </section>
  );
};

/** A bag with a ribbon, drawn in brown and cream (promo card). */
const GiftArt = () => (
  <svg viewBox="0 0 140 130" fill="none" className="w-[46%] max-w-[150px]" aria-hidden="true">
    <rect x="14" y="52" width="112" height="72" rx="3" fill="#f6ede3" stroke="#e6d3c1" />
    <rect x="8" y="36" width="124" height="24" rx="3" fill="#f2e7dc" stroke="#e6d3c1" />
    <rect x="62" y="36" width="16" height="88" fill="#6b4c41" />
    <path d="M70 36C52 12 30 18 40 30c6 7 22 6 30 6ZM70 36c18-24 40-18 30-6-6 7-22 6-30 6Z" fill="#84604f" />
  </svg>
);

const Home = () => {
  const toast = useToast();
  const [featuredProducts, setFeaturedProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [productError, setProductError] = useState('');
  const [copiedCode, setCopiedCode] = useState(null);
  const [pairProducts, setPairProducts] = useState([]); // "Áo cặp giá tốt": products sold as a pair, cheapest first

  useEffect(() => {
    let cancelled = false;
    getProducts({ size: FEATURED_COUNT, sort: 'price,asc', collection: 'pair' })
      .then((data) => { if (!cancelled) setPairProducts(data?.items || []); })
      .catch(() => { if (!cancelled) setPairProducts([]); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    getCategories()
      .then((data) => setCategories(data || []))
      .catch(() => setCategories([]));
  }, []);

  useEffect(() => {
    let cancelled = false;
    getProducts({ size: FEATURED_COUNT, sort: 'createdAt,desc' })
      .then((data) => { if (!cancelled) { setFeaturedProducts(data?.items || []); setProductError(''); } })
      .catch((err) => { if (!cancelled) setProductError(err.message); })
      .finally(() => { if (!cancelled) setLoadingProducts(false); });
    return () => { cancelled = true; };
  }, []);

  const handleCopyCoupon = (code) => {
    navigator.clipboard?.writeText(code);
    setCopiedCode(code);
    toast.success(`Đã sao chép mã ưu đãi "${code}" thành công!`);
    setTimeout(() => setCopiedCode(null), 2500);
  };

  const topCategories = topLevelCategories(categories);

  return (
    <div className="round-ui w-full pb-10 text-ink">
      <Hero />

      {/* Category strip */}
      <nav aria-label="Danh mục" className={`${SIDE} mt-4 flex items-stretch gap-0 overflow-x-auto rounded-[16px] bg-[#f4ebe1] p-1.5 shadow-card`}>
        {topCategories.slice(0, STRIP_COUNT).map((category, i) => (
          <Link key={category.categoryId} to={`/products?categoryId=${category.categoryId}`}
            className={`flex min-w-[96px] flex-1 flex-col items-center justify-center gap-1.5 px-3 py-3 text-[13px] text-ink transition-colors hover:text-btn ${i ? 'relative before:absolute before:left-0 before:top-1/4 before:h-1/2 before:w-px before:bg-warm-300' : ''}`}>
            <CategoryIcon name={category.categoryName} className="h-9 w-9 text-primary-600" />
            <span className="whitespace-nowrap">{category.categoryName}</span>
          </Link>
        ))}
        <Link to="/products"
          className="ml-1 flex min-w-[130px] flex-1 flex-col items-center justify-center gap-1 rounded-[12px] bg-btn px-3 py-3 text-center text-[13px] font-medium leading-tight text-white hover:bg-btn-hover">
          <Gift className="h-7 w-7" aria-hidden="true" />
          Khuyến mãi<br />Hot <ArrowRight className="inline h-3 w-3" aria-hidden="true" />
        </Link>
      </nav>

      {/* Featured products + special offer */}
      <section className={`${SIDE} mt-8 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,312px)]`}>
        <div className="flex flex-col gap-4">
          <SectionTitle size="sm" linkText="Xem tất cả">Sản phẩm nổi bật</SectionTitle>
          {loadingProducts ? (
            <div className="py-24"><Loading text="Đang tải sản phẩm..." /></div>
          ) : productError ? (
            <div className="ds-card py-16 text-center font-semibold text-btn">Không thể tải danh sách sản phẩm: {productError}</div>
          ) : featuredProducts.length === 0 ? (
            <div className="ds-card py-16 text-center text-warm-500">Chưa có sản phẩm nào.</div>
          ) : (
            <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
              {featuredProducts.slice(0, FEATURED_COUNT).map((product) => (
                <ProductCard key={product.productId} product={product} />
              ))}
            </div>
          )}
        </div>

        <aside id="uu-dai" className="relative flex min-h-[340px] flex-col justify-between overflow-hidden rounded-[18px] bg-gradient-to-br from-[#f6ede3] to-[#e6d3c1] p-7 shadow-card">
          <Heart className="absolute right-8 top-8 h-12 w-12 fill-primary-200 text-primary-200" aria-hidden="true" />
          <Heart className="absolute right-[18%] top-[52%] h-5 w-5 text-primary-600" aria-hidden="true" />
          <div className="relative">
            <p className="font-['Playfair_Display'] text-lg italic text-primary-700">Ưu đãi đặc biệt</p>
            <p className="mt-3 text-[28px] font-bold leading-tight text-primary-800">Giảm đến</p>
            <p className="text-[84px] font-extrabold leading-[0.95] tracking-[-0.03em] text-primary-700">40%</p>
            <p className="mt-2 text-sm text-primary-800">Freeship theo voucher FREESHIP, giảm tối đa bằng phí ship</p>
          </div>
          <div className="relative flex items-end justify-between gap-2">
            <Link to="/products" className="inline-flex h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-btn px-6 text-sm font-semibold text-white shadow-btn hover:bg-btn-hover">
              Mua ngay <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <GiftArt />
          </div>
        </aside>
      </section>

      {/* Pair collection: shown only when some product is sold as a pair */}
      {pairProducts.length > 0 && (
        <section className={`${SIDE} mt-9 flex flex-col gap-4`}>
          <SectionTitle to="/products?collection=pair" linkText="Xem bộ sưu tập áo cặp">Áo cặp giá tốt</SectionTitle>
          <p className="-mt-2 text-sm text-warm-500">Mua 2 áo giá cặp, rẻ hơn mua lẻ. Mỗi áo tự chọn size và màu.</p>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {pairProducts.map((product) => <ProductCard key={product.productId} product={product} collection="pair" />)}
          </div>
        </section>
      )}

      {/* Vouchers: brown / dark cards, the code at the bottom; a click copies it */}
      <section className={`${SIDE} mt-9 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4`}>
        {PROMO_COUPONS.map((coupon, index) => (
          <button key={coupon.code} type="button" onClick={() => handleCopyCoupon(coupon.code)}
            aria-label={`Sao chép mã ${coupon.code}`}
            className={`flex min-h-[150px] flex-col gap-1.5 rounded-[18px] p-[18px] text-left text-white transition-opacity hover:opacity-95 ${index % 2 ? 'bg-primary-500' : 'bg-btn'}`}>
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
      <section className={`${SIDE} ds-card mt-9 flex flex-col justify-between gap-6 px-6 py-7 sm:px-8 md:flex-row md:items-center`}>
        <div className="flex max-w-[620px] flex-col gap-2">
          <span className="ds-tag self-start">Love Day</span>
          <h2 className="text-2xl font-semibold tracking-normal">Đếm từng ngày yêu, nhận quà cột mốc</h2>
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
