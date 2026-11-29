import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Search, ShoppingCart, LogOut, LayoutDashboard, ChevronDown, Store, Menu, X, Gift, Heart, User } from 'lucide-react';
import useAuth from '../hooks/useAuth';
import useLogout from '../hooks/useLogout';
import useCart from '../hooks/useCart';
import { ROLE_LABELS } from '../utils/constants';
import NotificationBell from '../components/shared/NotificationBell';
import { ProfileAvatar } from '../pages/account/MyAccountLayout';
import { ACCOUNT_ITEMS } from '../pages/account/accountMenu';
import coupleApi from '../services/coupleApi';
import { splitLoveDuration } from '../hooks/useLoveCounter';
import { toDate } from '../utils/formatDate';
import LogoMark from '../components/ui/LogoMark';

/** Sections of "Tài khoản của tôi" offered in the account menu of the header, in this order. */
const HEADER_ITEMS = ['overview', 'orders', 'points', 'wallet', 'couple', 'vouchers', 'custom', 'notifications']
  .map((key) => ACCOUNT_ITEMS.find((item) => item.key === key)).filter(Boolean);

/** cus1@gmail.com → cu***1@gmail.com (sensitive values are shown masked). */
const maskEmail = (email) => {
  if (!email || !email.includes('@')) return email;
  const [local, domain] = email.split('@');
  return `${local.slice(0, local.length <= 2 ? 1 : 2)}***${local.length > 3 ? local.slice(-1) : ''}@${domain}`;
};

// Menu of the shop design: Trang chủ · Sản phẩm ▾ · Khuyến mãi · Tin tức · Về chúng tôi
const NAV_LINKS = [
  { to: '/', label: 'Trang chủ', match: ({ pathname }) => pathname === '/' },
  {
    to: '/products', label: 'Sản phẩm',
    match: ({ pathname }) => pathname.startsWith('/products') || pathname.startsWith('/custom'),
    children: [
      { to: '/products', label: 'Áo đơn' },
      { to: '/products?collection=pair', label: 'Áo cặp' },
      { to: '/custom', label: 'Áo đôi Custom' },
    ],
  },
  { to: '/me/vouchers', label: 'Khuyến mãi', match: ({ pathname }) => pathname.startsWith('/me/vouchers') },
  { to: '/loveday', label: 'Tin tức', match: ({ pathname }) => pathname.startsWith('/loveday') },
  { href: '#footer', label: 'Về chúng tôi' },
];

/** "Đếm ngày yêu: N ngày" of the top bar: the signed-in customer's couple; others just get the link to Love Day. */
const LoveDays = ({ enabled }) => {
  const [days, setDays] = useState(null);
  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    coupleApi.getMyCouple().then((couple) => {
      const start = toDate(couple?.pairedAt)?.getTime();
      if (!cancelled && start) setDays(splitLoveDuration(start, Date.now()).days);
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [enabled]);
  return (
    <Link to="/loveday" className="inline-flex items-center gap-2 whitespace-nowrap hover:opacity-80">
      Đếm ngày yêu{days !== null ? `: ${days} ngày` : ''} <Heart className="h-4 w-4" aria-hidden="true" />
    </Link>
  );
};

const Header = () => {
  const { user, isAuthenticated, canShop, isAdmin } = useAuth();
  const signOut = useLogout();
  const { itemCount } = useCart();
  const navigate = useNavigate();
  const location = useLocation();
  const [keyword, setKeyword] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false); // menu panel under 768px
  const menuRef = useRef(null);
  const reduceMotion = useReducedMotion();

  // Close the account menu when navigating or clicking outside of it.
  useEffect(() => {
    setMenuOpen(false);
    setMobileOpen(false);
  }, [location.pathname]);

  // While the phone menu is open: the page behind does not scroll, Escape closes it
  useEffect(() => {
    if (!mobileOpen) return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKey = (event) => { if (event.key === 'Escape') setMobileOpen(false); };
    document.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener('keydown', handleKey);
    };
  }, [mobileOpen]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const handleClick = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [menuOpen]);

  const handleSearch = (event) => {
    event.preventDefault();
    setMobileOpen(false);
    const value = keyword.trim();
    navigate(value ? `/products?keyword=${encodeURIComponent(value)}` : '/products');
  };

  const handleLogout = () => {
    setMenuOpen(false);
    signOut({ to: '/' });
  };

  const onCart = location.pathname.startsWith('/cart');
  const menuLinks = [
    ...NAV_LINKS.map((link) => ({ ...link, key: link.to || link.href, active: link.match ? link.match(location) : false })),
    ...(canShop ? [{ key: '/me/orders', to: '/me/orders', label: 'Đơn hàng', active: location.pathname.startsWith('/me/orders') }] : []),
  ];
  // Flat list for the phone menu: the "Sản phẩm" dropdown becomes its own entries
  const mobileLinks = menuLinks.flatMap((link) => (link.children
    ? link.children.map((child) => ({ ...child, key: child.to, active: location.pathname.startsWith(child.to) }))
    : [link]));

  return (
    <>
      {/* Top bar */}
      <div className="round-ui bg-btn text-[13px] text-white">
        <div className="flex h-9 w-full items-center justify-between gap-4 px-4 sm:px-6 lg:px-10">
          <div className="flex min-w-0 items-center gap-4">
            <span className="hidden items-center gap-2 whitespace-nowrap md:inline-flex">
              <Gift className="h-4 w-4" aria-hidden="true" /> Mua hàng được tặng quà
            </span>
            <span className="hidden h-4 w-px bg-white/40 md:block" aria-hidden="true" />
            <span className="truncate">Freeship theo voucher FREESHIP, giảm tối đa bằng phí ship</span>
          </div>
          <div className="flex shrink-0 items-center gap-4">
            <span className="hidden sm:block"><LoveDays enabled={isAuthenticated && canShop} /></span>
            <span className="hidden h-4 w-px bg-white/40 sm:block" aria-hidden="true" />
            {isAuthenticated ? (
              <Link to={canShop ? '/me/overview' : '/admin'} className="inline-flex items-center gap-2 hover:opacity-80">
                <User className="h-4 w-4" aria-hidden="true" /> <span className="max-w-[140px] truncate">{user?.fullName}</span>
              </Link>
            ) : (
              <Link to="/login" className="inline-flex items-center gap-2 whitespace-nowrap hover:opacity-80">
                <User className="h-4 w-4" aria-hidden="true" /> Đăng nhập / Đăng ký
              </Link>
            )}
          </div>
        </div>
      </div>

      <header className="round-ui sticky top-0 z-50 w-full bg-warm-50/95 backdrop-blur">
        <div className="w-full px-4 sm:px-6 lg:px-10 py-3 flex items-center gap-3 sm:gap-4 lg:gap-6">
          <button type="button" onClick={() => setMobileOpen(true)} aria-label="Mở menu" aria-expanded={mobileOpen}
            aria-controls="mobile-menu"
            className="md:hidden -ml-1.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] text-ink hover:bg-fill">
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
          <Link to="/" className="flex items-center gap-3 shrink-0 text-btn">
            <LogoMark />
            <span className="leading-tight">
              <span className="block text-[26px] font-semibold tracking-[-0.01em] text-ink">Love Tee</span>
              <span className="hidden text-[11px] text-warm-600 sm:block">Wear together · Feel closer</span>
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-1 ml-2 lg:ml-[72px] text-[15px] font-medium text-ink whitespace-nowrap">
            {menuLinks.map(({ key, to, href, label, active, children }) => {
              const cls = `inline-flex h-10 items-center gap-1.5 rounded-full px-4 transition-colors ${active ? 'bg-btn text-white' : 'hover:bg-fill'}`;
              if (children) {
                return (
                  <div key={key} className="group relative">
                    <Link to={to} aria-current={active ? 'page' : undefined} className={cls}>
                      {label} <ChevronDown className="h-4 w-4" aria-hidden="true" />
                    </Link>
                    <div className="invisible absolute left-0 top-full z-50 min-w-[190px] pt-2 opacity-0 transition group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100">
                      <div className="rounded-[14px] bg-white py-2 shadow-card">
                        {children.map((child) => (
                          <Link key={child.to} to={child.to} className="block px-4 py-2.5 text-sm hover:bg-fill">{child.label}</Link>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              }
              return href
                ? <a key={key} href={href} className={cls}>{label}</a>
                : <Link key={key} to={to} aria-current={active ? 'page' : undefined} className={cls}>{label}</Link>;
            })}
          </nav>

          <div className="flex-1" />

          <form onSubmit={handleSearch} role="search"
            className="hidden lg:flex items-center gap-2 h-12 w-[290px] pl-5 pr-4 rounded-full bg-fill text-ink focus-within:ring-2 focus-within:ring-primary-200">
            <input
              type="text"
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder="Tìm kiếm sản phẩm..."
              aria-label="Tìm sản phẩm"
              className="min-w-0 flex-1 bg-transparent text-sm text-ink placeholder:text-warm-500 focus:outline-none"
            />
            <button type="submit" aria-label="Tìm" className="shrink-0"><Search className="w-5 h-5" aria-hidden="true" /></button>
          </form>

          <Link to="/loveday" title="Love Day" aria-label="Love Day"
            className="hidden sm:inline-flex h-10 w-10 shrink-0 items-center justify-center text-ink hover:text-btn">
            <Heart className="h-6 w-6" aria-hidden="true" />
          </Link>

          {isAdmin && (
            <Link to="/admin" className="hidden md:inline-flex items-center gap-1.5 h-10 px-3.5 rounded-full bg-warm-100 text-xs font-semibold text-ink hover:bg-warm-200 whitespace-nowrap">
              <LayoutDashboard className="w-3.5 h-3.5" /> Về trang quản trị
            </Link>
          )}

          {(!isAuthenticated || canShop) && (
            <Link
              to="/cart"
              title="Giỏ hàng của bạn"
              aria-label={itemCount > 0 ? `Giỏ hàng, ${itemCount} sản phẩm` : 'Giỏ hàng'}
              className={`relative w-10 h-10 shrink-0 inline-flex items-center justify-center transition-colors ${onCart ? 'text-btn' : 'text-ink hover:text-btn'}`}
            >
              <ShoppingCart className="w-6 h-6" aria-hidden="true" />
              <span className="absolute -top-1 -right-1.5 min-w-[20px] h-5 px-1 rounded-full bg-btn text-white text-[11px] font-semibold inline-flex items-center justify-center">
                {itemCount > 99 ? '99+' : itemCount}
              </span>
            </Link>
          )}

          {isAuthenticated && <NotificationBell />}

          {isAuthenticated && (
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((open) => !open)}
                className="flex items-center gap-1.5 h-10 px-2 rounded-[12px] text-sm font-semibold text-ink hover:bg-fill transition-colors"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                aria-label="Tài khoản"
              >
                <span className="sm:hidden"><ProfileAvatar name={user?.fullName || user?.email} url={user?.avatarUrl} size={32} /></span>
                <span className="hidden sm:block max-w-[160px] truncate">{user?.fullName}</span>
                <ChevronDown className="w-4 h-4 text-warm-500" aria-hidden="true" />
              </button>

              <AnimatePresence>
              {menuOpen && (
                <motion.div role="menu" initial={reduceMotion ? false : { opacity: 0, y: -6, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }} exit={reduceMotion ? undefined : { opacity: 0, y: -4 }}
                  transition={{ duration: 0.14 }}
                  className="absolute right-0 mt-3 w-72 bg-white rounded-[18px] shadow-card py-2 z-50 origin-top-right">
                  <div className="px-4 py-3 border-b border-warm-100 flex items-center gap-3">
                    <ProfileAvatar name={user?.fullName || user?.email} url={user?.avatarUrl} size={40} />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink truncate">{user?.fullName}</p>
                      <p className="text-xs text-warm-500 truncate">{canShop ? maskEmail(user?.email) : user?.email}</p>
                      {canShop && user?.loveId ? <p className="text-[11px] mt-0.5 font-mono text-btn">{user.loveId}</p>
                        : <p className="text-[11px] mt-0.5 text-btn font-medium">{ROLE_LABELS[user?.role] || user?.role}</p>}
                    </div>
                  </div>
                  {canShop && HEADER_ITEMS.map(({ key, to, label, icon: Icon }) => (
                    <Link key={key} to={to} role="menuitem"
                      className={`flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-fill ${key === 'overview' ? 'font-semibold text-ink' : 'text-warm-700'}`}>
                      <Icon className="w-4 h-4" /> {key === 'overview' ? 'Tài khoản của tôi' : label}
                    </Link>
                  ))}
                  {isAdmin && (
                    <div className="border-t border-warm-100 mt-1 pt-1">
                      <Link to="/admin" role="menuitem" className="flex items-center gap-3 px-4 py-2.5 text-sm text-warm-700 hover:bg-fill">
                        <LayoutDashboard className="w-4 h-4" /> Về trang quản trị
                      </Link>
                      <Link to="/staff/pos" role="menuitem" className="flex items-center gap-3 px-4 py-2.5 text-sm text-warm-700 hover:bg-fill">
                        <Store className="w-4 h-4" /> Bán tại quầy
                      </Link>
                    </div>
                  )}
                  <div className="border-t border-warm-100 mt-1 pt-1">
                    <button type="button" role="menuitem" onClick={handleLogout}
                      className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-btn hover:bg-primary-50">
                      <LogOut className="w-4 h-4" /> Đăng xuất
                    </button>
                  </div>
                </motion.div>
              )}
              </AnimatePresence>
            </div>
          )}
        </div>

        {mobileOpen && (
          <div className="fixed inset-0 z-[60] md:hidden">
            <div className="absolute inset-0 bg-black/40" onClick={() => setMobileOpen(false)} aria-hidden="true" />
            <nav id="mobile-menu" aria-label="Menu" className="relative flex h-full w-[86%] max-w-[320px] flex-col gap-5 overflow-y-auto bg-white p-4 shadow-card">
              <div className="flex items-center justify-between">
                <Link to="/" onClick={() => setMobileOpen(false)} className="flex items-center gap-2.5 text-[20px] font-semibold tracking-[-0.01em] text-ink">
                  <LogoMark className="h-7 w-9 text-btn" /> Love Tee
                </Link>
                <button type="button" onClick={() => setMobileOpen(false)} aria-label="Đóng menu"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] text-warm-500 hover:bg-fill hover:text-ink">
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
              <form onSubmit={handleSearch} role="search" className="flex h-11 items-center gap-2 rounded-full bg-fill px-4 text-warm-500">
                <input type="text" value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder="Tìm kiếm sản phẩm..."
                  aria-label="Tìm sản phẩm" className="min-w-0 flex-1 bg-transparent text-sm text-ink placeholder:text-warm-500 focus:outline-none" />
                <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
              </form>
              <ul className="flex flex-col gap-1">
                {mobileLinks.map(({ key, to, href, label, active }) => {
                  const cls = `flex h-11 items-center rounded-full px-4 text-[15px] font-medium ${active ? 'bg-btn text-white' : 'text-ink hover:bg-fill'}`;
                  return (
                    <li key={key}>
                      {href
                        ? <a href={href} onClick={() => setMobileOpen(false)} className={cls}>{label}</a>
                        : <Link to={to} onClick={() => setMobileOpen(false)} aria-current={active ? 'page' : undefined} className={cls}>{label}</Link>}
                    </li>
                  );
                })}
                {isAdmin && (
                  <li>
                    <Link to="/admin" onClick={() => setMobileOpen(false)}
                      className="flex h-11 items-center gap-2 rounded-full px-4 text-[15px] font-medium text-ink hover:bg-fill">
                      <LayoutDashboard className="h-4 w-4" aria-hidden="true" /> Về trang quản trị
                    </Link>
                  </li>
                )}
              </ul>
            </nav>
          </div>
        )}
      </header>
    </>
  );
};

export default Header;
