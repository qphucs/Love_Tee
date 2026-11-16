import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Search, ShoppingCart, LogOut, LayoutDashboard, ChevronDown, Store, Menu, X } from 'lucide-react';
import useAuth from '../hooks/useAuth';
import useLogout from '../hooks/useLogout';
import useCart from '../hooks/useCart';
import { ROLE_LABELS } from '../utils/constants';
import NotificationBell from '../components/shared/NotificationBell';
import { ProfileAvatar } from '../pages/account/MyAccountLayout';
import { ACCOUNT_ITEMS } from '../pages/account/accountMenu';

/** Sections of "Tài khoản của tôi" offered in the account menu of the header, in this order. */
const HEADER_ITEMS = ['overview', 'orders', 'wallet', 'couple', 'vouchers', 'custom', 'notifications']
  .map((key) => ACCOUNT_ITEMS.find((item) => item.key === key)).filter(Boolean);

/** cus1@gmail.com → cu***1@gmail.com (sensitive values are shown masked). */
const maskEmail = (email) => {
  if (!email || !email.includes('@')) return email;
  const [local, domain] = email.split('@');
  return `${local.slice(0, local.length <= 2 ? 1 : 2)}***${local.length > 3 ? local.slice(-1) : ''}@${domain}`;
};

const NAV_LINKS = [
  { to: '/', label: 'Trang chủ', match: ({ pathname }) => pathname === '/' },
  { to: '/products', label: 'Bộ sưu tập', match: ({ pathname, search }) => pathname.startsWith('/products') && !search.includes('allowCustomization') },
  { to: '/custom', label: 'Áo đôi Custom', match: ({ pathname }) => pathname.startsWith('/custom') },
  { to: '/loveday', label: 'Love Day', match: ({ pathname }) => pathname.startsWith('/loveday') },
];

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
    ...NAV_LINKS.map((link) => ({ ...link, active: link.match(location) })),
    ...(canShop ? [{ to: '/me/orders', label: 'Đơn hàng', active: location.pathname.startsWith('/me/orders') }] : []),
  ];

  return (
    <header className="round-ui sticky top-0 z-50 w-full bg-white shadow-[0_1px_0_var(--color-warm-100)]">
      <div className="w-full px-4 sm:px-6 lg:px-10 py-4 flex items-center gap-3 sm:gap-4 lg:gap-6">
        <button type="button" onClick={() => setMobileOpen(true)} aria-label="Mở menu" aria-expanded={mobileOpen}
          aria-controls="mobile-menu"
          className="md:hidden -ml-1.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] text-ink hover:bg-fill">
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>
        <Link to="/" className="flex items-center gap-2.5 shrink-0 text-[22px] font-extrabold tracking-[-0.02em] text-ink">
          <span className="text-btn" aria-hidden="true">♥</span> LoveTee
        </Link>

        <nav className="hidden md:flex items-center gap-[22px] ml-2 lg:ml-6 text-sm font-semibold text-warm-700 whitespace-nowrap">
          {menuLinks.map(({ to, label, active }) => (
            <Link key={to} to={to} aria-current={active ? 'page' : undefined}
              className={`transition-colors ${active ? 'text-btn' : 'hover:text-btn'}`}>
              {label}
            </Link>
          ))}
        </nav>

        <div className="flex-1" />

        <form onSubmit={handleSearch} role="search"
          className="hidden lg:flex items-center gap-2 h-10 w-[280px] px-3.5 rounded-[14px] bg-fill text-warm-500 focus-within:ring-2 focus-within:ring-primary-200">
          <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
          <input
            type="text"
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            placeholder="Tìm áo đôi…"
            aria-label="Tìm sản phẩm"
            className="min-w-0 flex-1 bg-transparent text-sm text-ink placeholder:text-warm-500 focus:outline-none"
          />
        </form>

        {isAdmin && (
          <Link to="/admin" className="hidden md:inline-flex items-center gap-1.5 h-10 px-3.5 rounded-[14px] bg-warm-100 text-xs font-semibold text-ink hover:bg-warm-200 whitespace-nowrap">
            <LayoutDashboard className="w-3.5 h-3.5" /> Về trang quản trị
          </Link>
        )}

        {(!isAuthenticated || canShop) && (
          <Link
            to="/cart"
            title="Giỏ hàng của bạn"
            aria-label={itemCount > 0 ? `Giỏ hàng, ${itemCount} sản phẩm` : 'Giỏ hàng'}
            className={`relative w-10 h-10 shrink-0 rounded-[12px] inline-flex items-center justify-center transition-colors ${onCart
              ? 'bg-btn text-white' : 'bg-fill text-ink hover:bg-warm-100'}`}
          >
            <ShoppingCart className="w-4 h-4" aria-hidden="true" />
            {itemCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-btn text-white text-[10px] font-bold inline-flex items-center justify-center ring-2 ring-white">
                {itemCount > 99 ? '99+' : itemCount}
              </span>
            )}
          </Link>
        )}

        {isAuthenticated && <NotificationBell />}

        {isAuthenticated ? (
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
        ) : (
          <Link to="/login" className="ds-btn ds-btn-p h-10 px-4">Đăng nhập</Link>
        )}
      </div>

      {mobileOpen && (
        <div className="fixed inset-0 z-[60] md:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setMobileOpen(false)} aria-hidden="true" />
          <nav id="mobile-menu" aria-label="Menu" className="relative flex h-full w-[86%] max-w-[320px] flex-col gap-5 overflow-y-auto bg-white p-4 shadow-card">
            <div className="flex items-center justify-between">
              <Link to="/" onClick={() => setMobileOpen(false)} className="flex items-center gap-2.5 text-[20px] font-extrabold tracking-[-0.02em] text-ink">
                <span className="text-btn" aria-hidden="true">♥</span> LoveTee
              </Link>
              <button type="button" onClick={() => setMobileOpen(false)} aria-label="Đóng menu"
                className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] text-warm-500 hover:bg-fill hover:text-ink">
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={handleSearch} role="search" className="flex h-11 items-center gap-2 rounded-[14px] bg-fill px-3.5 text-warm-500">
              <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
              <input type="text" value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder="Tìm áo đôi…"
                aria-label="Tìm sản phẩm" className="min-w-0 flex-1 bg-transparent text-sm text-ink placeholder:text-warm-500 focus:outline-none" />
            </form>
            <ul className="flex flex-col gap-1">
              {menuLinks.map(({ to, label, active }) => (
                <li key={to}>
                  <Link to={to} onClick={() => setMobileOpen(false)} aria-current={active ? 'page' : undefined}
                    className={`flex h-11 items-center rounded-[12px] px-3 text-[15px] font-semibold ${active ? 'bg-primary-50 text-btn' : 'text-warm-700 hover:bg-fill'}`}>
                    {label}
                  </Link>
                </li>
              ))}
              {isAdmin && (
                <li>
                  <Link to="/admin" onClick={() => setMobileOpen(false)}
                    className="flex h-11 items-center gap-2 rounded-[12px] px-3 text-[15px] font-semibold text-warm-700 hover:bg-fill">
                    <LayoutDashboard className="h-4 w-4" aria-hidden="true" /> Về trang quản trị
                  </Link>
                </li>
              )}
            </ul>
          </nav>
        </div>
      )}
    </header>
  );
};

export default Header;
