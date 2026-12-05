import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Search, ShoppingCart, LogOut, LayoutDashboard, ChevronDown, Store, Menu, X, Heart, User, ArrowRight } from 'lucide-react';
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
const HEADER_ITEMS = ['overview', 'orders', 'wallet', 'couple', 'vouchers', 'custom', 'notifications']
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
    <Link to="/loveday" className="inline-flex items-center gap-1.5 whitespace-nowrap transition-colors hover:text-cream">
      Đếm ngày yêu{days !== null ? `: ${days} ngày` : ''} <Heart className="h-3.5 w-3.5" aria-hidden="true" />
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
      {/* Thanh thông báo mảnh */}
      <div className="bg-primary-800 text-[11px] uppercase tracking-[0.14em] text-cream/75">
        <div className="mx-auto flex h-8 w-full max-w-[1280px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <span className="truncate">Freeship với mã FREESHIP · Mua áo cặp rẻ hơn mua lẻ</span>
          <span className="hidden shrink-0 sm:block"><LoveDays enabled={isAuthenticated && canShop} /></span>
        </div>
      </div>

      <header className="sticky top-0 z-50 w-full border-b border-cream/15 bg-primary-600 text-cream">
        <div className="mx-auto flex h-16 w-full max-w-[1280px] items-center gap-3 px-4 sm:px-6 lg:gap-6 lg:px-8">
          <button type="button" onClick={() => setMobileOpen(true)} aria-label="Mở menu" aria-expanded={mobileOpen}
            aria-controls="mobile-menu"
            className="md:hidden -ml-2 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full hover:bg-cream/10">
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
          <Link to="/" className="flex shrink-0 items-center gap-2.5">
            <LogoMark className="h-7 w-9" />
            <span className="font-display text-xl uppercase tracking-[0.08em]">Love Tee</span>
          </Link>

          <nav className="ml-4 hidden items-center text-[12px] font-medium uppercase tracking-[0.14em] whitespace-nowrap md:flex lg:ml-10">
            {menuLinks.map(({ key, to, href, label, active, children }) => {
              const cls = `relative inline-flex h-16 items-center gap-1 px-3 transition-colors after:absolute after:inset-x-3 after:bottom-4 after:h-px after:transition-colors ${active ? 'text-cream after:bg-cream' : 'text-cream/70 hover:text-cream after:bg-transparent'}`;
              if (children) {
                return (
                  <div key={key} className="group relative">
                    <Link to={to} aria-current={active ? 'page' : undefined} className={cls}>
                      {label} <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                    <div className="invisible absolute left-0 top-full z-50 min-w-[200px] opacity-0 transition-opacity group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100">
                      <div className="rounded-lg border border-warm-200 bg-white py-2 normal-case tracking-normal shadow-lg">
                        {children.map((child) => (
                          <Link key={child.to} to={child.to} className="block px-4 py-2.5 text-sm text-ink transition-colors hover:bg-warm-50 hover:text-primary-700">{child.label}</Link>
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
            className="hidden h-10 w-[240px] items-center gap-2 rounded-full border border-cream/30 px-4 transition-colors focus-within:border-cream lg:flex">
            <Search className="h-4 w-4 shrink-0 text-cream/70" aria-hidden="true" />
            <input
              type="text"
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder="Tìm sản phẩm..."
              aria-label="Tìm sản phẩm"
              className="min-w-0 flex-1 bg-transparent text-sm text-cream placeholder:text-cream/55 focus:outline-none"
            />
          </form>

          {isAdmin && (
            <Link to="/admin" className="hidden h-9 items-center gap-1.5 whitespace-nowrap rounded-full border border-cream/35 px-3.5 text-[11px] font-medium uppercase tracking-[0.12em] transition-colors hover:border-cream hover:bg-cream/10 xl:inline-flex">
              <LayoutDashboard className="h-3.5 w-3.5" aria-hidden="true" /> Quản trị
            </Link>
          )}

          <Link to="/loveday" title="Love Day" aria-label="Love Day"
            className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-full text-cream/85 transition-colors hover:bg-cream/10 hover:text-cream sm:inline-flex">
            <Heart className="h-5 w-5" aria-hidden="true" />
          </Link>

          {(!isAuthenticated || canShop) && (
            <Link
              to="/cart"
              title="Giỏ hàng của bạn"
              aria-label={itemCount > 0 ? `Giỏ hàng, ${itemCount} sản phẩm` : 'Giỏ hàng'}
              className={`relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-cream/10 ${onCart ? 'text-cream' : 'text-cream/85'}`}
            >
              <ShoppingCart className="h-5 w-5" aria-hidden="true" />
              {itemCount > 0 && (
                <span className="absolute right-0.5 top-0.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-cream px-1 text-[10px] font-bold text-primary-700">
                  {itemCount > 99 ? '99+' : itemCount}
                </span>
              )}
            </Link>
          )}

          {isAuthenticated && (
            <span className="[&>div>button]:text-cream/85! [&>div>button:hover]:text-cream!"><NotificationBell /></span>
          )}

          {!isAuthenticated && (
            <Link to="/login" className="inline-flex h-9 shrink-0 items-center gap-2 rounded-full border border-cream/40 pl-4 pr-1.5 text-[11px] font-medium uppercase tracking-[0.12em] transition-colors hover:border-cream hover:bg-cream/10">
              <User className="h-3.5 w-3.5 sm:hidden" aria-hidden="true" />
              <span className="hidden sm:inline">Đăng nhập</span>
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-cream text-primary-700">
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            </Link>
          )}

          {isAuthenticated && (
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((open) => !open)}
                className="flex h-10 items-center gap-1.5 rounded-full px-2 text-sm font-medium text-cream transition-colors hover:bg-cream/10"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                aria-label="Tài khoản"
              >
                <ProfileAvatar name={user?.fullName || user?.email} url={user?.avatarUrl} size={28} />
                <span className="hidden max-w-[140px] truncate lg:block">{user?.fullName}</span>
                <ChevronDown className="h-4 w-4 text-cream/70" aria-hidden="true" />
              </button>

              {menuOpen && (
                <div role="menu"
                  className="animate-fade-in absolute right-0 z-50 mt-2 w-72 rounded-xl border border-warm-200 bg-white py-2 text-ink shadow-lg">
                  <div className="flex items-center gap-3 border-b border-warm-100 px-4 py-3">
                    <ProfileAvatar name={user?.fullName || user?.email} url={user?.avatarUrl} size={40} />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink">{user?.fullName}</p>
                      <p className="truncate text-xs text-warm-500">{canShop ? maskEmail(user?.email) : user?.email}</p>
                      {canShop && user?.loveId ? <p className="mt-0.5 font-mono text-[11px] text-primary-600">{user.loveId}</p>
                        : <p className="mt-0.5 text-[11px] font-medium text-primary-600">{ROLE_LABELS[user?.role] || user?.role}</p>}
                    </div>
                  </div>
                  {canShop && HEADER_ITEMS.map(({ key, to, label, icon: Icon }) => (
                    <Link key={key} to={to} role="menuitem"
                      className={`flex items-center gap-3 px-4 py-2.5 text-sm transition-colors hover:bg-warm-50 hover:text-primary-700 ${key === 'overview' ? 'font-semibold text-ink' : 'text-warm-700'}`}>
                      <Icon className="h-4 w-4" /> {key === 'overview' ? 'Tài khoản của tôi' : label}
                    </Link>
                  ))}
                  {isAdmin && (
                    <div className="mt-1 border-t border-warm-100 pt-1">
                      <Link to="/admin" role="menuitem" className="flex items-center gap-3 px-4 py-2.5 text-sm text-warm-700 transition-colors hover:bg-warm-50 hover:text-primary-700">
                        <LayoutDashboard className="h-4 w-4" /> Về trang quản trị
                      </Link>
                      <Link to="/staff/pos" role="menuitem" className="flex items-center gap-3 px-4 py-2.5 text-sm text-warm-700 transition-colors hover:bg-warm-50 hover:text-primary-700">
                        <Store className="h-4 w-4" /> Bán tại quầy
                      </Link>
                    </div>
                  )}
                  <div className="mt-1 border-t border-warm-100 pt-1">
                    <button type="button" role="menuitem" onClick={handleLogout}
                      className="flex w-full items-center gap-3 px-4 py-2.5 text-sm text-primary-600 transition-colors hover:bg-primary-50">
                      <LogOut className="h-4 w-4" /> Đăng xuất
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {mobileOpen && (
          <div className="fixed inset-0 z-[60] md:hidden">
            <div className="animate-fade-in absolute inset-0 bg-black/40" onClick={() => setMobileOpen(false)} aria-hidden="true" />
            <nav id="mobile-menu" aria-label="Menu" className="relative flex h-full w-[86%] max-w-[320px] flex-col gap-6 overflow-y-auto bg-primary-600 p-5 text-cream">
              <div className="flex items-center justify-between">
                <Link to="/" onClick={() => setMobileOpen(false)} className="flex items-center gap-2.5">
                  <LogoMark className="h-7 w-9" />
                  <span className="font-display text-xl uppercase tracking-[0.08em]">Love Tee</span>
                </Link>
                <button type="button" onClick={() => setMobileOpen(false)} aria-label="Đóng menu"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full text-cream/80 hover:bg-cream/10 hover:text-cream">
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
              <form onSubmit={handleSearch} role="search" className="flex h-11 items-center gap-2 rounded-full border border-cream/30 px-4">
                <Search className="h-4 w-4 shrink-0 text-cream/70" aria-hidden="true" />
                <input type="text" value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder="Tìm sản phẩm..."
                  aria-label="Tìm sản phẩm" className="min-w-0 flex-1 bg-transparent text-sm text-cream placeholder:text-cream/55 focus:outline-none" />
              </form>
              <ul className="flex flex-col border-t border-cream/15">
                {mobileLinks.map(({ key, to, href, label, active }) => {
                  const cls = `flex h-12 items-center justify-between border-b border-cream/15 text-[13px] font-medium uppercase tracking-[0.14em] ${active ? 'text-cream' : 'text-cream/70'}`;
                  return (
                    <li key={key}>
                      {href
                        ? <a href={href} onClick={() => setMobileOpen(false)} className={cls}>{label}</a>
                        : <Link to={to} onClick={() => setMobileOpen(false)} aria-current={active ? 'page' : undefined} className={cls}>
                          {label} {active && <span className="h-1.5 w-1.5 rounded-full bg-cream" aria-hidden="true" />}
                        </Link>}
                    </li>
                  );
                })}
                {isAdmin && (
                  <li>
                    <Link to="/admin" onClick={() => setMobileOpen(false)}
                      className="flex h-12 items-center gap-2 border-b border-cream/15 text-[13px] font-medium uppercase tracking-[0.14em] text-cream/70">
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
