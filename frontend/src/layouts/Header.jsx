import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Search, ShoppingCart, User, Heart, LogOut, LayoutDashboard, ChevronDown, Store, Home } from 'lucide-react';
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
  { to: '/', label: 'Trang chủ', icon: Home, match: ({ pathname }) => pathname === '/' },
  { to: '/products', label: 'Bộ sưu tập', match: ({ pathname, search }) => pathname.startsWith('/products') && !search.includes('allowCustomization') },
  { to: '/products?allowCustomization=true', label: 'Áo đôi Custom', match: ({ pathname, search }) => pathname.startsWith('/products') && search.includes('allowCustomization') },
  { to: '/loveday', label: 'Love Day', match: ({ pathname }) => pathname.startsWith('/loveday') },
];

const Header = () => {
  const { user, isAuthenticated, canShop, isAdmin } = useAuth();
  const signOut = useLogout();
  const { itemCount, openDrawer } = useCart();
  const navigate = useNavigate();
  const location = useLocation();
  const [keyword, setKeyword] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);
  const reduceMotion = useReducedMotion();

  // Close the account menu when navigating or clicking outside of it.
  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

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
    const value = keyword.trim();
    navigate(value ? `/products?keyword=${encodeURIComponent(value)}` : '/products');
  };

  const handleLogout = () => {
    setMenuOpen(false);
    signOut({ to: '/' });
  };

  return (
    <header className="sticky top-0 z-50 bg-white border-b border-warm-200">
      <div className="bg-primary-600 text-white text-xs sm:text-sm font-medium text-center py-2 px-4 flex items-center justify-center gap-2">
        <Heart className="w-4 h-4 fill-white shrink-0" aria-hidden="true" />
        <span>Miễn phí vận chuyển cho đơn hàng từ 499k + Tặng voucher 50k khi tạo hồ sơ cặp đôi mới</span>
      </div>

      <div className="max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-10 py-3.5">
        <div className="flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2 group shrink-0">
            <Heart className="w-9 h-9 text-primary-600 group-hover:scale-110 transition-transform duration-300" strokeWidth={1.75} />
            <div>
              <span className="text-2xl font-black text-warm-900 block leading-none">LoveTee</span>
              <span className="text-[9px] uppercase font-semibold tracking-[0.18em] text-warm-500 block mt-1">Wear love. Share love.</span>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-4 lg:gap-8 font-semibold text-sm text-warm-700 whitespace-nowrap">
            {NAV_LINKS.map(({ to, label, match, icon: NavIcon }) => {
              const active = match(location);
              return (
                <Link key={to} to={to}
                  className={`inline-flex items-center gap-1.5 py-1 whitespace-nowrap border-b-2 transition-colors ${active
                    ? 'text-primary-600 border-primary-600' : 'border-transparent hover:text-primary-600'}`}>
                  {NavIcon && <NavIcon className="w-4 h-4 hidden lg:block" />}{label}
                </Link>
              );
            })}
            {canShop && <Link to="/me/orders" className="hover:text-primary-600 transition-colors">Đơn hàng</Link>}
          </nav>

          <div className="flex items-center gap-3 sm:gap-4 whitespace-nowrap">
            <form onSubmit={handleSearch} className="relative hidden lg:block">
              <input
                type="text"
                value={keyword}
                onChange={(event) => setKeyword(event.target.value)}
                placeholder="Tìm kiếm sản phẩm..."
                className="pl-10 pr-4 py-2 bg-warm-50 border border-warm-200 rounded-full text-xs focus:outline-none focus:border-primary-400 focus:ring-2 focus:ring-primary-100 w-52 xl:w-64 transition-all focus:bg-white"
              />
              <Search className="w-4 h-4 text-warm-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            </form>

            {isAdmin && (
              <Link to="/admin" className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-primary-200 text-xs font-semibold text-primary-600 hover:bg-primary-50 whitespace-nowrap">
                <LayoutDashboard className="w-3.5 h-3.5" /> Về trang quản trị
              </Link>
            )}

            {(!isAuthenticated || canShop) && (
              <button
                type="button"
                onClick={openDrawer}
                className="text-gray-600 hover:text-primary-600 transition-colors relative group p-1.5 rounded-xl hover:bg-primary-50"
                title="Giỏ hàng của bạn"
                aria-label="Mở giỏ hàng"
              >
                <ShoppingCart className="w-5 h-5 group-hover:scale-110 transition-transform" />
                {itemCount > 0 && (
                  <span className="absolute -top-1 -right-1 bg-primary-600 text-white text-[10px] font-black min-w-4 h-4 px-1 rounded-full flex items-center justify-center shadow-xs">
                    {itemCount > 99 ? '99+' : itemCount}
                  </span>
                )}
              </button>
            )}

            {isAuthenticated && <NotificationBell />}

            {isAuthenticated ? (
              <div className="relative" ref={menuRef}>
                <button
                  type="button"
                  onClick={() => setMenuOpen((open) => !open)}
                  className="flex items-center gap-2 text-gray-700 hover:text-primary-600 transition-colors"
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                >
                  <ProfileAvatar name={user?.fullName || user?.email} url={user?.avatarUrl} size={32} />
                  <span className="hidden xl:block text-sm font-medium max-w-[120px] truncate">{user?.fullName}</span>
                  <ChevronDown className="w-4 h-4" />
                </button>

                <AnimatePresence>
                {menuOpen && (
                  <motion.div role="menu" initial={reduceMotion ? false : { opacity: 0, y: -6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }} exit={reduceMotion ? undefined : { opacity: 0, y: -4 }}
                    transition={{ duration: 0.14 }}
                    className="absolute right-0 mt-3 w-72 bg-white border border-gray-100 rounded-2xl shadow-lg py-2 z-50 origin-top-right">
                    <div className="px-4 py-3 border-b border-gray-50 flex items-center gap-3">
                      <ProfileAvatar name={user?.fullName || user?.email} url={user?.avatarUrl} size={40} />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-gray-900 truncate">{user?.fullName}</p>
                        <p className="text-xs text-gray-500 truncate">{canShop ? maskEmail(user?.email) : user?.email}</p>
                        {canShop && user?.loveId ? <p className="text-[11px] mt-0.5 font-mono text-primary-600">{user.loveId}</p>
                          : <p className="text-[11px] mt-0.5 text-primary-600 font-medium">{ROLE_LABELS[user?.role] || user?.role}</p>}
                      </div>
                    </div>
                    {canShop && HEADER_ITEMS.map(({ key, to, label, icon: Icon }) => (
                      <Link key={key} to={to} role="menuitem"
                        className={`flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-gray-50 ${key === 'overview' ? 'font-semibold text-gray-900' : 'text-gray-700'}`}>
                        <Icon className="w-4 h-4" /> {key === 'overview' ? 'Tài khoản của tôi' : label}
                      </Link>
                    ))}
                    {isAdmin && (
                      <div className="border-t border-gray-50 mt-1 pt-1">
                        <Link to="/admin" role="menuitem" className="flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50">
                          <LayoutDashboard className="w-4 h-4" /> Về trang quản trị
                        </Link>
                        <Link to="/staff/pos" role="menuitem" className="flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50">
                          <Store className="w-4 h-4" /> Bán tại quầy
                        </Link>
                      </div>
                    )}
                    <div className="border-t border-gray-50 mt-1 pt-1">
                      <button type="button" role="menuitem" onClick={handleLogout}
                        className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-red-600 hover:bg-red-50">
                        <LogOut className="w-4 h-4" /> Đăng xuất
                      </button>
                    </div>
                  </motion.div>
                )}
                </AnimatePresence>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  to="/login"
                  className="flex items-center gap-1.5 text-sm font-medium text-gray-700 hover:text-primary-600 transition-colors"
                >
                  <User className="w-5 h-5" />
                  <span className="hidden sm:inline">Đăng nhập</span>
                </Link>
                <Link
                  to="/register"
                  className="hidden sm:inline-flex text-sm font-semibold bg-primary-600 text-white px-4 py-2 rounded-full hover:bg-primary-700 transition-colors"
                >
                  Đăng ký
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};

export default Header;
