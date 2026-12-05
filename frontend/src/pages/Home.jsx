import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, ChevronLeft, ChevronRight, Copy, Gift, Heart, Ruler, Shirt } from 'lucide-react';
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

const FEATURED_COUNT = 4;
const STRIP_COUNT = 8;

/** Banner slides: big two-line title, one photo shown whole. */
const SLIDES = [
  { eyebrow: 'Bộ sưu tập mới', title: ['Áo đôi', 'Love Tee'], subtitle: 'Cùng nhau, mặc đẹp hơn.', photo: '/hero/couple-tee.jpg' },
  { eyebrow: 'Thu đông', title: ['Hoodie đôi', 'Ấm cả mùa'], subtitle: 'Mềm, dày dặn, mặc cặp cho đã.', photo: '/hero/couple-hoodie.jpg' },
  { eyebrow: 'Phụ kiện', title: ['Nón đôi', 'Có nhau'], subtitle: 'Đi đâu cũng thành một cặp.', photo: '/hero/couple-cap.jpg' },
];

/** What LoveTee offers, listed on the right of the banner. */
const PERKS = [
  { icon: Shirt, text: 'Áo cặp giá tốt, rẻ hơn mua lẻ' },
  { icon: Ruler, text: 'Mỗi người tự chọn size, màu' },
  { icon: Gift, text: 'Quà tặng theo cột mốc yêu' },
];

const MILESTONES = [100, 365, 500];

/** Small label + big condensed title + "Xem tất cả" link, the same on every section. */
const SectionHeading = ({ eyebrow, title, to, linkText = 'Xem tất cả', light = false, children }) => (
  <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
    <div className="flex flex-col gap-3">
      <span className={`eyebrow ${light ? 'text-cream/70' : 'text-primary-600'}`}>{eyebrow}</span>
      <h2 className={`heading-xl ${light ? 'text-cream' : 'text-ink'}`}>{title}</h2>
      {children}
    </div>
    {to && (
      <Link to={to} className={`link-more self-start sm:self-auto ${light ? 'text-cream/80 hover:text-cream' : 'text-ink hover:text-primary-600'}`}>
        {linkText} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
      </Link>
    )}
  </div>
);

const Hero = () => {
  const [index, setIndex] = useState(0);
  const slide = SLIDES[index];
  const go = (step) => setIndex((current) => (current + step + SLIDES.length) % SLIDES.length);

  return (
    <section aria-roledescription="carousel" aria-label="Banner"
      className="relative overflow-hidden bg-primary-600 bg-[radial-gradient(circle_at_62%_45%,var(--color-primary-500)_0%,transparent_50%)] text-cream">
      <div className="container-page grid items-center gap-10 py-12 lg:grid-cols-[1fr_1.2fr] lg:gap-14 lg:py-16">
        {/* copy */}
        <div key={index} className="animate-fade-in flex flex-col gap-6">
          <span className="eyebrow text-cream/70">{slide.eyebrow}</span>
          <h1 className="font-display text-[56px] font-bold uppercase leading-[0.92] tracking-[0.005em] sm:text-[80px] xl:text-[96px]">
            {slide.title[0]}<br />{slide.title[1]}
          </h1>
          <p className="max-w-sm text-lg italic leading-snug text-cream/85">{slide.subtitle}</p>
          <div className="flex flex-wrap items-center gap-3">
            <Link to="/products" className="pill-cream">
              Khám phá bộ sưu tập <span className="pill-arrow"><ArrowRight className="h-4 w-4" aria-hidden="true" /></span>
            </Link>
            <Link to="/products?collection=pair" className="pill-ghost-light">Xem áo cặp</Link>
          </div>
        </div>

        {/* photo: the whole picture (3:2, same shape as the photos) with a thin offset line */}
        <div className="relative">
          <div className="absolute inset-0 translate-x-3 translate-y-3 rounded-xl border border-cream/25" aria-hidden="true" />
          <div className="relative aspect-[3/2] overflow-hidden rounded-xl bg-white">
            <img key={slide.photo} src={slide.photo} alt={`${slide.title.join(' ')} LoveTee`}
              className="animate-fade-in h-full w-full object-cover" />
          </div>
        </div>
      </div>

      {/* perks */}
      <div className="container-page">
        <ul className="grid border-y border-cream/15 sm:grid-cols-3">
          {PERKS.map(({ icon: Icon, text }, i) => (
            <li key={text} className={`flex items-center gap-4 py-5 sm:px-6 ${i ? 'border-cream/15 max-sm:border-t sm:border-l' : 'sm:pl-0'}`}>
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-cream/30">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="text-sm leading-snug text-cream/85">{text}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* slide controls */}
      <div className="container-page flex items-center justify-between gap-4 py-6">
        <div className="flex items-center gap-4">
          <span className="font-display text-sm tracking-[0.1em] text-cream/70 tabular-nums">
            {String(index + 1).padStart(2, '0')} / {String(SLIDES.length).padStart(2, '0')}
          </span>
          <div className="flex gap-2">
            {SLIDES.map((item, dot) => (
              <button key={item.photo} type="button" onClick={() => setIndex(dot)} aria-label={`Banner ${dot + 1}`} aria-current={dot === index}
                className="flex h-6 items-center">
                <span className={`block h-px transition-all duration-200 ${dot === index ? 'w-10 bg-cream' : 'w-5 bg-cream/35'}`} />
              </button>
            ))}
          </div>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => go(-1)} aria-label="Banner trước"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-cream/30 transition-colors hover:border-cream hover:bg-cream/10">
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <button type="button" onClick={() => go(1)} aria-label="Banner sau"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-cream/30 transition-colors hover:border-cream hover:bg-cream/10">
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
};

const ProductGrid = ({ products, collection }) => (
  <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-4 lg:gap-x-6">
    {products.map((product) => <ProductCard key={product.productId} product={product} collection={collection} />)}
  </div>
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
    toast.success(`Đã sao chép mã ưu đãi "${code}"`);
    setTimeout(() => setCopiedCode(null), 2500);
  };

  const topCategories = topLevelCategories(categories).slice(0, STRIP_COUNT);

  return (
    <div className="w-full text-ink">
      <Hero />

      {/* Categories */}
      {topCategories.length > 0 && (
        <section className="container-page py-16">
          <SectionHeading eyebrow="Danh mục" title="Mua theo danh mục" to="/products" />
          <nav aria-label="Danh mục" className="grid grid-cols-3 gap-y-8 sm:grid-cols-4 lg:grid-cols-8">
            {topCategories.map((category) => (
              <Link key={category.categoryId} to={`/products?categoryId=${category.categoryId}`}
                className="group flex flex-col items-center gap-3 text-center">
                <span className="inline-flex h-16 w-16 items-center justify-center rounded-full border border-warm-300 text-primary-600 transition-colors group-hover:border-primary-600 group-hover:bg-primary-600 group-hover:text-cream">
                  <CategoryIcon name={category.categoryName} className="h-7 w-7" />
                </span>
                <span className="px-1 text-[11px] font-medium uppercase leading-snug tracking-[0.1em] text-warm-700 group-hover:text-primary-700">
                  {category.categoryName}
                </span>
              </Link>
            ))}
          </nav>
        </section>
      )}

      {/* Featured products */}
      <section className={`container-page pb-16 ${topCategories.length ? 'border-t border-warm-200 pt-16' : 'pt-16'}`}>
        <SectionHeading eyebrow="Mới về" title="Sản phẩm nổi bật" to="/products" />
        {loadingProducts ? (
          <div className="py-20"><Loading text="Đang tải sản phẩm..." /></div>
        ) : productError ? (
          <p className="py-16 text-center text-sm font-medium text-primary-600">Không thể tải danh sách sản phẩm: {productError}</p>
        ) : featuredProducts.length === 0 ? (
          <p className="py-16 text-center text-sm text-warm-500">Chưa có sản phẩm nào.</p>
        ) : (
          <ProductGrid products={featuredProducts.slice(0, FEATURED_COUNT)} />
        )}
      </section>

      {/* Offers: big number on the left, coupon list on the right (a click copies the code) */}
      <section id="uu-dai" className="bg-primary-600 text-cream">
        <div className="container-page grid gap-12 py-16 lg:grid-cols-[1fr_1.2fr] lg:py-20">
          <div className="flex flex-col gap-6">
            <span className="eyebrow text-cream/70">Ưu đãi đặc biệt</span>
            <p className="font-display font-bold uppercase leading-[0.9]">
              <span className="block text-[40px] sm:text-[48px]">Giảm đến</span>
              <span className="block text-[104px] sm:text-[140px]">40%</span>
            </p>
            <p className="max-w-sm text-sm leading-relaxed text-cream/75">
              Bấm vào mã để sao chép, dán ở bước thanh toán. Freeship với mã FREESHIP, giảm tối đa bằng phí ship.
            </p>
            <Link to="/products" className="pill-cream self-start">
              Mua ngay <span className="pill-arrow"><ArrowRight className="h-4 w-4" aria-hidden="true" /></span>
            </Link>
          </div>

          <ul className="flex flex-col self-center border-t border-cream/15">
            {PROMO_COUPONS.map((coupon) => {
              const copied = copiedCode === coupon.code;
              return (
                <li key={coupon.code}>
                  <button type="button" onClick={() => handleCopyCoupon(coupon.code)} aria-label={`Sao chép mã ${coupon.code}`}
                    className="group grid w-full grid-cols-[1fr_auto] items-center gap-4 border-b border-cream/15 py-5 text-left transition-colors hover:bg-cream/5 sm:px-2">
                    <span className="flex flex-col gap-1">
                      <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-cream/55">{coupon.tag}</span>
                      <span className="font-display text-2xl font-semibold uppercase tracking-[0.01em]">{coupon.title}</span>
                      <span className="text-[13px] text-cream/70">{coupon.condition}</span>
                    </span>
                    <span className={`inline-flex h-9 items-center gap-2 rounded-full border px-4 font-mono text-xs font-semibold transition-colors ${copied ? 'border-cream bg-cream text-primary-700' : 'border-cream/35 group-hover:border-cream'}`}>
                      {copied ? <><Check className="h-3.5 w-3.5" /> Đã chép</> : <>{coupon.code} <Copy className="h-3.5 w-3.5 opacity-70" /></>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* Pair collection: shown only when some product is sold as a pair */}
      {pairProducts.length > 0 && (
        <section className="container-page py-16">
          <SectionHeading eyebrow="Áo cặp" title="Áo cặp giá tốt" to="/products?collection=pair" linkText="Xem bộ sưu tập">
            <p className="max-w-md text-sm text-warm-500">Mua 2 áo giá cặp, rẻ hơn mua lẻ. Mỗi áo tự chọn size và màu.</p>
          </SectionHeading>
          <ProductGrid products={pairProducts} collection="pair" />
        </section>
      )}

      {/* Love Day */}
      <section className={`container-page pb-20 ${pairProducts.length ? '' : 'pt-16'}`}>
        <div className="grid items-center gap-10 border-t border-warm-200 pt-16 lg:grid-cols-[1.1fr_1fr]">
          <div className="flex flex-col gap-4">
            <span className="eyebrow text-primary-600">Love Day</span>
            <h2 className="heading-xl text-ink">Đếm từng ngày yêu,<br />nhận quà cột mốc</h2>
            <p className="max-w-md text-sm leading-relaxed text-warm-500">
              Tạo hồ sơ cặp đôi để cùng theo dõi cột mốc yêu. Voucher được tặng thẳng vào ví của hai bạn.
            </p>
            <Link to="/loveday" className="pill-red mt-2 self-start">
              Tạo hồ sơ cặp đôi <span className="pill-arrow"><Heart className="h-4 w-4" aria-hidden="true" /></span>
            </Link>
          </div>
          <div className="grid grid-cols-3 divide-x divide-warm-200 border-y border-warm-200">
            {MILESTONES.map((days) => (
              <div key={days} className="flex flex-col items-center gap-1 py-8">
                <span className="font-display text-5xl font-semibold text-primary-600 sm:text-6xl">{days}</span>
                <span className="text-[11px] font-medium uppercase tracking-[0.16em] text-warm-500">ngày</span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};

export default Home;
