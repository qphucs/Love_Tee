import { useEffect, useState, useMemo, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Heart, CalendarHeart, Gift, Star, ArrowRight, ShoppingBag, Truck,
  ShieldCheck, RotateCcw, Sparkles, Flame, Clock, Copy, Check,
  ChevronLeft, ChevronRight, User, Wallet, Tag, Palette, CheckCircle2
} from 'lucide-react';
import ProductCard from '../components/ui/ProductCard';
import Loading from '../components/shared/Loading';
import useAuth from '../hooks/useAuth';
import useCart from '../hooks/useCart';
import useToast from '../hooks/useToast';
import { getCategories, getProducts } from '../services/productApi';
import { assetUrl } from '../services/apiClient';
import cartApi from '../services/cartApi';
import { formatCurrency } from '../utils/formatCurrency';
import { topLevelCategories } from '../utils/categoryTree';

// Hero Carousel Slides
const HERO_SLIDES = [
  {
    id: 1,
    tag: 'Bộ sưu tập mùa tình yêu 2024',
    title: 'Gắn kết yêu thương',
    highlight: 'qua từng sợi vải',
    desc: 'Thời trang áo đôi thiết kế cao cấp cho các cặp đôi. Từng đường may tinh tế minh chứng cho tình yêu bền chặt.',
    ctaPrimary: 'Khám phá bộ sưu tập',
    ctaPrimaryLink: '/products',
    ctaSecondary: 'Tự thiết kế áo',
    ctaSecondaryLink: '/products?allowCustomization=true',
    badgeText: 'Đánh giá 5 sao từ +5,000 cặp đôi',
    badgeValue: 'Best Seller 2024',
    image: 'https://images.unsplash.com/photo-1517423568366-8b83523034fd?q=80&w=1200&auto=format&fit=crop',
    gradient: 'from-rose-500/10 via-pinky-100/30 to-warm-50',
  },
  {
    id: 2,
    tag: 'Độc bản & Ý nghĩa riêng',
    title: 'Studio Áo Đôi Custom',
    highlight: 'In thêu theo yêu cầu',
    desc: 'Tự tay chọn vị trí in tên, ngày kỷ niệm, hình chibi và ký tự đặc biệt của hai bạn với công nghệ in ấn sắc nét.',
    ctaPrimary: 'Thử thiết kế áo đôi 3D',
    ctaPrimaryLink: '/products?allowCustomization=true',
    ctaSecondary: 'Xem mẫu custom đẹp',
    ctaSecondaryLink: '/products',
    badgeText: 'Thiết kế theo yêu cầu',
    badgeValue: 'In & giao trong 48h',
    image: 'https://images.unsplash.com/photo-1516589178581-6cd7833ae3b2?q=80&w=1200&auto=format&fit=crop',
    gradient: 'from-pinky-500/10 via-rose-100/30 to-warm-50',
  },
  {
    id: 3,
    tag: 'Càng yêu lâu - Ưu đãi càng sâu',
    title: 'Love Day Milestone',
    highlight: 'Đếm từng ngày bên nhau',
    desc: 'Lưu giữ số ngày yêu của hai bạn, nhận voucher lên đến 500K cho mỗi cột mốc 100 ngày, 1 năm và các ngày kỷ niệm.',
    ctaPrimary: 'Đăng ký hồ sơ cặp đôi',
    ctaPrimaryLink: '/loveday',
    ctaSecondary: 'Nhận voucher kỷ niệm',
    ctaSecondaryLink: '/me/vouchers',
    badgeText: 'Ưu đãi độc quyền cặp đôi',
    badgeValue: 'Voucher tới 500K',
    image: 'https://images.unsplash.com/photo-1529333166437-7750a6dd5a70?q=80&w=1200&auto=format&fit=crop',
    gradient: 'from-lavender-500/10 via-rose-100/30 to-warm-50',
  },
];

// Value Proposition Bar
const VALUE_PROPS = [
  {
    icon: Truck,
    title: 'Miễn phí giao hàng',
    desc: 'Cho mọi đơn hàng từ 499.000₫ toàn quốc',
  },
  {
    icon: RotateCcw,
    title: 'Đổi trả trong 30 ngày',
    desc: 'Hỗ trợ đổi size & mẫu miễn phí tận nhà',
  },
  {
    icon: Palette,
    title: 'Thiết kế theo yêu cầu',
    desc: 'Thêu tên, in ngày kỷ niệm & hình riêng',
  },
  {
    icon: Wallet,
    title: 'Ví LoveTee & Quà tặng',
    desc: 'Thanh toán 1-chạm & tích điểm ngày yêu',
  },
];

// Promotional Coupons
const PROMO_COUPONS = [
  {
    code: 'LOVETEE50',
    title: 'Giảm 50.000₫',
    condition: 'Đơn từ 299.000₫ cho thành viên mới',
    tag: 'Khách hàng mới',
    bg: 'from-rose-500 to-pinky-500',
  },
  {
    code: 'COUPLE20',
    title: 'Giảm 20% Tối Đa 100K',
    condition: 'Áp dụng cho mọi set áo đôi',
    tag: 'Hot Nhất',
    bg: 'from-pinky-500 to-rose-600',
  },
  {
    code: 'FREESHIP',
    title: 'Freeship Toàn Quốc',
    condition: 'Đơn hàng từ 499.000₫',
    tag: 'Phổ biến',
    bg: 'from-emerald-500 to-teal-600',
  },
  {
    code: 'LOVE365',
    title: 'Quà Kỷ Niệm 1 Năm',
    condition: 'Dành cho cặp đôi có Love Day >= 365 ngày',
    tag: 'Cặp đôi VIP',
    bg: 'from-purple-500 to-rose-500',
  },
];

const Home = () => {
  const { user, isAuthenticated, canShop } = useAuth();
  const { openDrawer, refreshCart } = useCart();
  const toast = useToast();
  const navigate = useNavigate();

  // State
  const [currentSlide, setCurrentSlide] = useState(0);
  const [featuredProducts, setFeaturedProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [activeTab, setActiveTab] = useState('bestseller');
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [productError, setProductError] = useState('');
  const [copiedCode, setCopiedCode] = useState(null);

  // Auto slide carousel
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 6000);
    return () => clearInterval(timer);
  }, []);

  // Fetch initial data
  useEffect(() => {
    getProducts({ size: 12, sort: 'createdAt,desc' })
      .then((data) => setFeaturedProducts(data?.items || []))
      .catch((err) => setProductError(err.message))
      .finally(() => setLoadingProducts(false));

    getCategories()
      .then((data) => setCategories(data || []))
      .catch(() => setCategories([]));
  }, []);

  // Copy coupon handler
  const handleCopyCoupon = (code) => {
    navigator.clipboard?.writeText(code);
    setCopiedCode(code);
    toast.success(`Đã sao chép mã ưu đãi "${code}" thành công!`);
    setTimeout(() => setCopiedCode(null), 2500);
  };

  // Quick Add to Cart Handler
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
      openDrawer();
    } catch (err) {
      toast.error(`Không thể thêm vào giỏ: ${err.message}`);
    }
  };

  // Filtered products for showcase tabs
  const displayedProducts = useMemo(() => {
    if (activeTab === 'custom') {
      return featuredProducts.filter((p) => p.allowCustomization).slice(0, 8);
    }
    if (activeTab === 'new') {
      return [...featuredProducts].reverse().slice(0, 8);
    }
    return featuredProducts.slice(0, 8);
  }, [featuredProducts, activeTab]);

  return (
    <div className="w-full overflow-x-hidden font-sans pb-24">
      {/* 1. Full-Screen Hero Banner Carousel */}
      <section className="relative w-full bg-gradient-to-b from-rose-50/50 via-warm-50 to-white overflow-hidden pt-4 pb-12 sm:pb-20">
        <div className="max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-10">
          <div className="relative rounded-3xl overflow-hidden bg-white/60 backdrop-blur-md border border-rose-100/80 shadow-lg min-h-[520px] sm:min-h-[580px] lg:min-h-[620px] flex items-center">
            {/* Background Ambience */}
            <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-gradient-to-bl from-rose-200/40 via-pinky-100/30 to-transparent rounded-full blur-3xl pointer-events-none -translate-y-1/3 translate-x-1/4" />
            <div className="absolute bottom-0 left-0 w-[400px] h-[400px] bg-gradient-to-tr from-lavender-100/40 via-rose-100/20 to-transparent rounded-full blur-3xl pointer-events-none translate-y-1/3 -translate-x-1/4" />

            <AnimatePresence mode="wait">
              {HERO_SLIDES.map((slide, index) => {
                if (index !== currentSlide) return null;
                return (
                  <motion.div
                    key={slide.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.5 }}
                    className="w-full h-full p-6 sm:p-10 lg:p-16 flex flex-col lg:flex-row items-center justify-between gap-10 z-10"
                  >
                    {/* Left Copy & CTA */}
                    <div className="flex-1 space-y-6 max-w-2xl text-center lg:text-left">
                      <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/80 border border-rose-200 text-primary-600 font-bold text-xs uppercase tracking-wider shadow-2xs">
                        <Heart className="w-4 h-4 fill-primary-500 text-primary-500 animate-pulse" />
                        {slide.tag}
                      </div>

                      <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black text-gray-900 leading-[1.15]">
                        {slide.title} <br />
                        <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary-600 via-rose-500 to-pinky-400">
                          {slide.highlight}
                        </span>
                      </h1>

                      <p className="text-base sm:text-lg text-gray-600 leading-relaxed max-w-xl mx-auto lg:mx-0">
                        {slide.desc}
                      </p>

                      <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3.5 pt-2">
                        <Link
                          to={slide.ctaPrimaryLink}
                          className="px-7 py-3.5 rounded-2xl bg-gradient-to-r from-primary-600 to-rose-500 hover:from-primary-700 hover:to-rose-600 text-white font-bold text-sm shadow-md hover:shadow-lg transition-all flex items-center gap-2 group"
                        >
                          {slide.ctaPrimary}
                          <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                        </Link>
                        <Link
                          to={slide.ctaSecondaryLink}
                          className="px-6 py-3.5 rounded-2xl bg-white hover:bg-rose-50 border border-rose-200 text-gray-800 font-bold text-sm transition-colors shadow-2xs"
                        >
                          {slide.ctaSecondary}
                        </Link>
                      </div>

                      {/* Small trust point */}
                      <div className="pt-4 flex items-center justify-center lg:justify-start gap-4 text-xs text-gray-500 font-medium">
                        <span className="flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-emerald-500" /> Vải 100% Cotton 2 chiều
                        </span>
                        <span className="flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-emerald-500" /> Bảo hành hình in trọn đời
                        </span>
                      </div>
                    </div>

                    {/* Right Hero Visual Card */}
                    <div className="flex-1 relative w-full max-w-lg lg:max-w-none flex justify-center">
                      <div className="relative w-full max-w-md aspect-[4/5] rounded-[2.5rem] overflow-hidden shadow-2xl border-4 border-white">
                        <img
                          src={slide.image}
                          alt={slide.title}
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-gray-950/70 via-gray-950/20 to-transparent" />

                        {/* Floating Badge */}
                        <div className="absolute bottom-6 left-6 right-6 bg-white/90 backdrop-blur-md p-4 rounded-2xl border border-white/80 shadow-lg flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-rose-100 flex items-center justify-center text-primary-600 font-bold shrink-0">
                              <Star className="w-5 h-5 fill-primary-500 text-primary-500" />
                            </div>
                            <div>
                              <p className="text-xs font-bold text-gray-900">{slide.badgeValue}</p>
                              <p className="text-[11px] text-gray-500">{slide.badgeText}</p>
                            </div>
                          </div>
                          <span className="px-2.5 py-1 rounded-full bg-primary-50 text-primary-600 text-[11px] font-bold">
                            LoveTee
                          </span>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>

            {/* Carousel Navigation Arrows */}
            <button
              type="button"
              onClick={() => setCurrentSlide((prev) => (prev === 0 ? HERO_SLIDES.length - 1 : prev - 1))}
              className="absolute left-4 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/80 backdrop-blur-md text-gray-700 hover:text-primary-600 border border-rose-100 shadow-md flex items-center justify-center transition-all z-20"
              aria-label="Slide trước"
            >
              <ChevronLeft size={20} />
            </button>
            <button
              type="button"
              onClick={() => setCurrentSlide((prev) => (prev + 1) % HERO_SLIDES.length)}
              className="absolute right-4 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/80 backdrop-blur-md text-gray-700 hover:text-primary-600 border border-rose-100 shadow-md flex items-center justify-center transition-all z-20"
              aria-label="Slide tiếp theo"
            >
              <ChevronRight size={20} />
            </button>

            {/* Carousel Dots */}
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-2 z-20">
              {HERO_SLIDES.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setCurrentSlide(i)}
                  className={`h-2 rounded-full transition-all ${
                    i === currentSlide ? 'w-8 bg-primary-600' : 'w-2 bg-rose-200 hover:bg-rose-300'
                  }`}
                  aria-label={`Đi tới slide ${i + 1}`}
                />
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 2. Full-Width Value Proposition Bar */}
      <section className="max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-10 -mt-6 sm:-mt-8 relative z-20">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 bg-white rounded-3xl p-6 border border-rose-100/90 shadow-md">
          {VALUE_PROPS.map((vp) => {
            const Icon = vp.icon;
            return (
              <div key={vp.title} className="flex items-center gap-4 p-2">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-rose-50 to-pinky-100 flex items-center justify-center text-primary-600 shrink-0 border border-rose-200/60 shadow-xs">
                  <Icon className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="font-bold text-gray-900 text-sm">{vp.title}</h3>
                  <p className="text-xs text-gray-500 mt-0.5">{vp.desc}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Customer Quick Account & Couple Status Hub */}
      {isAuthenticated && (
        <section className="max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-10 mt-8">
          <div className="bg-gradient-to-r from-rose-50 via-pinky-50/60 to-warm-50 rounded-3xl p-5 sm:p-6 border border-rose-100/80 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-primary-600 to-rose-400 text-white font-extrabold flex items-center justify-center text-lg shadow-sm">
                {(user?.fullName || 'U').charAt(0).toUpperCase()}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="font-extrabold text-gray-900 text-base">
                    Xin chào, {user?.fullName || 'Bạn'}!
                  </h4>
                  <span className="px-2.5 py-0.5 rounded-full bg-primary-100 text-primary-700 text-xs font-semibold">
                    Cặp đôi thành viên
                  </span>
                </div>
                <p className="text-xs text-gray-600 mt-0.5">
                  ID LoveTee: <span className="font-mono font-bold text-primary-600">{user?.loveId || 'Chưa liên kết'}</span> · Chúc hai bạn một ngày mua sắm thật ngọt ngào!
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
              <Link
                to="/me/orders"
                className="px-4 py-2 bg-white hover:bg-rose-50 rounded-xl border border-rose-200 text-xs font-bold text-gray-700 shadow-2xs transition-colors flex items-center gap-1.5"
              >
                <ShoppingBag size={14} className="text-primary-500" /> Đơn mua của tôi
              </Link>
              <Link
                to="/loveday"
                className="px-4 py-2 bg-white hover:bg-rose-50 rounded-xl border border-rose-200 text-xs font-bold text-gray-700 shadow-2xs transition-colors flex items-center gap-1.5"
              >
                <CalendarHeart size={14} className="text-primary-500" /> Cột mốc Love Day
              </Link>
              <Link
                to="/me/wallet"
                className="px-4 py-2 bg-white hover:bg-rose-50 rounded-xl border border-rose-200 text-xs font-bold text-gray-700 shadow-2xs transition-colors flex items-center gap-1.5"
              >
                <Wallet size={14} className="text-primary-500" /> Ví LoveTee
              </Link>
              <Link
                to="/me"
                className="px-4 py-2 bg-gradient-to-r from-primary-600 to-rose-500 text-white rounded-xl text-xs font-bold shadow-xs transition-colors flex items-center gap-1"
              >
                Tài khoản <ArrowRight size={13} />
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* 4. Interactive Category Showcase (Danh mục) */}
      <section className="max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-10 mt-14 sm:mt-18">
        <div className="flex flex-col sm:flex-row items-start sm:items-end justify-between gap-3 mb-8">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary-600 mb-1">
              <Sparkles size={14} /> Danh mục thời trang cặp đôi
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-gray-900">
              Phong cách dành riêng cho hai bạn
            </h2>
          </div>
          <Link
            to="/products"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-primary-600 hover:text-primary-700 group"
          >
            Xem tất cả danh mục <ArrowRight size={14} className="group-hover:translate-x-1 transition-transform" />
          </Link>
        </div>

        {/* Category Cards Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-6">
          {topLevelCategories(categories).slice(0, 4).map((category, idx) => (
            <Link
              to={`/products?categoryId=${category.categoryId}`}
              key={category.categoryId}
              className="group relative h-56 sm:h-64 rounded-3xl overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300 border border-rose-100"
            >
              {category.imageUrl ? (
                <img
                  src={assetUrl(category.imageUrl)}
                  alt={category.categoryName}
                  className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-rose-200 via-pinky-100 to-warm-100 group-hover:scale-110 transition-transform duration-700 flex items-center justify-center">
                  <Heart className="w-16 h-16 text-rose-300/60" />
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-gray-950/80 via-gray-950/30 to-transparent" />

              <div className="absolute top-4 left-4">
                <span className="px-2.5 py-1 rounded-full bg-white/20 backdrop-blur-md text-white text-[11px] font-bold">
                  Bộ sưu tập #{idx + 1}
                </span>
              </div>

              <div className="absolute bottom-5 left-5 right-5 flex items-end justify-between">
                <div>
                  <h3 className="text-white font-extrabold text-lg sm:text-xl group-hover:text-rose-200 transition-colors">
                    {category.categoryName}
                  </h3>
                  <p className="text-xs text-rose-100/90 mt-0.5">Khám phá ngay</p>
                </div>
                <div className="w-9 h-9 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center text-white group-hover:bg-primary-600 transition-colors">
                  <ArrowRight size={16} />
                </div>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* 5. Promotional Mega Center & Interactive Coupons (Khuyến mãi) */}
      <section className="max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-10 mt-14 sm:mt-18">
        <div className="bg-gradient-to-br from-rose-900 via-primary-950 to-gray-950 rounded-3xl p-6 sm:p-10 lg:p-12 text-white relative overflow-hidden shadow-xl">
          {/* Background sparkles */}
          <div className="absolute top-0 right-0 w-96 h-96 bg-primary-500/20 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2 pointer-events-none" />

          <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 mb-8 relative z-10">
            <div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-500/20 border border-rose-500/30 text-rose-300 text-xs font-bold uppercase tracking-wider mb-2">
                <Flame size={14} className="text-rose-400" /> Ưu đãi cặp đôi hôm nay
              </div>
              <h2 className="text-2xl sm:text-3xl lg:text-4xl font-black">
                Mã giảm giá & Quà tặng tình yêu
              </h2>
              <p className="text-sm text-rose-100/80 mt-1">
                Lưu mã ưu đãi để áp dụng trực tiếp khi thanh toán đơn hàng của hai bạn
              </p>
            </div>

            {/* Flash Deals countdown badge */}
            <div className="flex items-center gap-3 bg-white/10 backdrop-blur-md px-4 py-3 rounded-2xl border border-white/15">
              <Clock className="w-5 h-5 text-rose-400 animate-spin" style={{ animationDuration: '8s' }} />
              <div>
                <span className="text-[11px] uppercase tracking-wider text-rose-200 block">Flash Deals kết thúc sau:</span>
                <span className="text-sm font-mono font-black text-white">08 Giờ : 34 Phút : 22 Giây</span>
              </div>
            </div>
          </div>

          {/* Coupon Cards Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 relative z-10">
            {PROMO_COUPONS.map((coupon) => (
              <div
                key={coupon.code}
                className="bg-white/10 backdrop-blur-md rounded-2xl p-4 sm:p-5 border border-white/20 hover:border-rose-400/60 transition-all flex flex-col justify-between group"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-rose-500/30 text-rose-200 border border-rose-400/30">
                      {coupon.tag}
                    </span>
                    <Tag size={14} className="text-rose-400" />
                  </div>
                  <h4 className="text-lg font-black text-white group-hover:text-rose-300 transition-colors">
                    {coupon.title}
                  </h4>
                  <p className="text-xs text-rose-100/70 mt-1 min-h-[32px]">{coupon.condition}</p>
                </div>

                <div className="mt-4 pt-3 border-t border-white/15 flex items-center justify-between gap-2">
                  <div className="font-mono text-xs font-bold text-rose-200 bg-white/10 px-2.5 py-1 rounded-lg border border-white/10 tracking-wider">
                    {coupon.code}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyCoupon(coupon.code)}
                    className="p-1.5 rounded-lg bg-white/20 hover:bg-rose-500 text-white text-xs font-bold transition-colors flex items-center gap-1"
                    title="Sao chép mã"
                  >
                    {copiedCode === coupon.code ? <Check size={14} /> : <Copy size={14} />}
                    <span>{copiedCode === coupon.code ? 'Đã chép' : 'Chép'}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 6. Featured Products Showcase with Filter Tabs (Sản phẩm) */}
      <section className="max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-10 mt-14 sm:mt-18">
        <div className="flex flex-col sm:flex-row items-start sm:items-end justify-between gap-4 mb-8">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary-600 mb-1">
              <Heart size={14} /> Bộ sưu tập đang được yêu thích
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-gray-900">
              Sản phẩm nổi bật cho cặp đôi
            </h2>
          </div>

          {/* Tab Filter Pills */}
          <div className="flex items-center gap-2 bg-rose-50/70 p-1 rounded-2xl border border-rose-100 overflow-x-auto max-w-full">
            <button
              type="button"
              onClick={() => setActiveTab('bestseller')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                activeTab === 'bestseller'
                  ? 'bg-white text-primary-600 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              🔥 Bán chạy nhất
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('new')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                activeTab === 'new'
                  ? 'bg-white text-primary-600 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              ✨ Mới cập bến
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('custom')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                activeTab === 'custom'
                  ? 'bg-white text-primary-600 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              🎨 Áo đôi Custom
            </button>
          </div>
        </div>

        {/* Product Grid */}
        {loadingProducts ? (
          <div className="py-24">
            <Loading text="Đang tải các mẫu áo đôi tuyệt đẹp..." />
          </div>
        ) : productError ? (
          <div className="py-16 text-center text-red-500 bg-red-50 rounded-3xl border border-red-100">
            <p className="font-bold">Không thể tải danh sách sản phẩm: {productError}</p>
          </div>
        ) : displayedProducts.length === 0 ? (
          <div className="py-16 text-center text-gray-500 bg-white rounded-3xl border border-rose-100">
            <p>Chưa có sản phẩm nào trong danh mục này.</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
            {displayedProducts.map((product) => (
              <div key={product.productId} className="relative group">
                <ProductCard product={product} />

                {/* Quick Add to Cart button overlay */}
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleQuickAddToCart(product)}
                    className="w-full py-2.5 px-3 rounded-xl bg-rose-50 hover:bg-gradient-to-r hover:from-primary-600 hover:to-rose-500 hover:text-white text-primary-700 text-xs font-bold transition-all flex items-center justify-center gap-1.5 border border-rose-200/80 shadow-2xs"
                  >
                    <ShoppingBag size={14} /> Thêm nhanh vào giỏ
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="text-center mt-12">
          <Link
            to="/products"
            className="inline-flex items-center gap-2 px-8 py-4 rounded-2xl bg-white hover:bg-rose-50 border-2 border-rose-200 text-gray-800 font-extrabold text-sm shadow-sm transition-all"
          >
            Xem toàn bộ hơn 100+ mẫu áo đôi <ArrowRight size={16} />
          </Link>
        </div>
      </section>

      {/* 7. Couple Custom Studio Feature Section */}
      <section className="max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-10 mt-16 sm:mt-20">
        <div className="bg-gradient-to-r from-pinky-100/70 via-rose-50 to-lavender-100/70 rounded-3xl p-6 sm:p-10 lg:p-14 border border-rose-200/70 shadow-sm flex flex-col lg:flex-row items-center justify-between gap-10">
          <div className="flex-1 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/80 border border-rose-200 text-primary-600 font-bold text-xs">
              <Palette size={14} /> Studio Tự Thiết Kế Áo Đôi 3D
            </div>
            <h2 className="text-3xl sm:text-4xl font-black text-gray-900 leading-tight">
              Biến kỷ niệm của hai bạn <br />
              thành chiếc áo duy nhất trên đời
            </h2>
            <p className="text-sm sm:text-base text-gray-600 max-w-lg leading-relaxed">
              Dễ dàng tải lên ảnh cặp đôi, thêu biệt danh thân mật, in ngày bắt đầu yêu hay tọa độ nơi hai bạn lần đầu gặp gỡ với độ hoàn thiện cao cấp nhất.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                to="/products?allowCustomization=true"
                className="px-6 py-3.5 rounded-2xl bg-gradient-to-r from-primary-600 to-rose-500 hover:from-primary-700 text-white font-bold text-sm shadow-md transition-all flex items-center gap-2"
              >
                Tự thiết kế áo đôi ngay <ArrowRight size={15} />
              </Link>
            </div>
          </div>

          <div className="flex-1 w-full max-w-md">
            <div className="bg-white rounded-3xl p-6 shadow-xl border border-rose-100 space-y-4">
              <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                <span className="font-extrabold text-sm text-gray-900">Tính năng Studio Custom</span>
                <span className="text-[11px] font-bold text-primary-600 bg-rose-50 px-2 py-0.5 rounded-full">Trực quan 2 mặt</span>
              </div>
              <ul className="space-y-3 text-xs text-gray-600">
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 size={16} className="text-primary-500 shrink-0" />
                  <span>Xem trước mẫu áo thật trên dáng nam & nữ</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 size={16} className="text-primary-500 shrink-0" />
                  <span>Chèn tên, ngày tháng kỷ niệm với font chữ tình yêu</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 size={16} className="text-primary-500 shrink-0" />
                  <span>Bộ sticker & hình chibi cặp đôi độc quyền Love Tee</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 size={16} className="text-primary-500 shrink-0" />
                  <span>Báo giá tự động minh bạch theo số lượng ký tự & hình in</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* 8. Love Day Tracker Spotlight */}
      <section className="max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-10 mt-16 sm:mt-20">
        <div className="bg-gradient-to-r from-rose-500 via-primary-600 to-pinky-500 rounded-3xl p-6 sm:p-10 lg:p-12 text-white flex flex-col lg:flex-row items-center justify-between gap-8 shadow-xl">
          <div className="flex-1 space-y-5 text-center lg:text-left">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/20 text-white text-xs font-bold">
              <CalendarHeart size={14} /> Love Day Tracker Cặp Đôi
            </div>
            <h2 className="text-3xl sm:text-4xl font-black">
              Đếm từng ngày yêu, <br />nhận ngàn voucher quà tặng
            </h2>
            <p className="text-rose-100 text-sm max-w-lg leading-relaxed">
              Tạo hồ sơ cặp đôi để cùng lưu giữ cột mốc 100 ngày, 365 ngày, 500 ngày và các ngày kỷ niệm đặc biệt. Love Tee dành tặng voucher giảm giá trực tiếp vào ví của hai bạn!
            </p>
            <Link
              to="/loveday"
              className="inline-flex items-center gap-2 px-7 py-3.5 rounded-2xl bg-white text-primary-600 font-extrabold text-sm shadow-md hover:bg-rose-50 transition-colors"
            >
              Tạo hồ sơ cặp đôi ngay <Gift size={15} />
            </Link>
          </div>

          <div className="flex-1 flex justify-center w-full max-w-sm">
            <div className="bg-white text-gray-900 rounded-3xl p-6 shadow-2xl w-full border border-rose-100 text-center space-y-4">
              <p className="text-xs font-bold uppercase tracking-wider text-gray-400">Thời gian bên nhau</p>
              <div className="flex items-baseline justify-center gap-1.5">
                <span className="text-6xl font-black text-primary-600">365</span>
                <span className="text-lg font-bold text-gray-400">Ngày</span>
              </div>
              <div className="p-3 bg-rose-50 rounded-2xl border border-rose-100 text-left flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-primary-700">Mốc 1 Năm Yêu Nhau</p>
                  <p className="text-[11px] text-gray-500">Tặng Voucher giảm 100.000₫</p>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-primary-600 text-white text-xs font-bold">
                  Khả dụng
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Floating Quick Cart Drawer Button */}
      {(!isAuthenticated || canShop) && (
        <button
          type="button"
          onClick={openDrawer}
          className="fixed bottom-6 right-6 z-40 bg-gradient-to-r from-primary-600 to-rose-500 text-white p-4 rounded-full shadow-2xl hover:scale-105 active:scale-95 transition-all flex items-center gap-2.5 group border-2 border-white"
          title="Mở giỏ hàng nhanh"
          aria-label="Mở giỏ hàng nhanh"
        >
          <div className="relative">
            <ShoppingBag className="w-6 h-6" />
          </div>
          <span className="text-xs font-bold pr-1 hidden sm:inline">Giỏ hàng</span>
        </button>
      )}
    </div>
  );
};

export default Home;
