import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Search, ShoppingCart, User, Heart, LogOut, Package, LayoutDashboard, ChevronDown, Paintbrush, Bell, Ticket, Store } from 'lucide-react';
import useAuth from '../hooks/useAuth';
import useLogout from '../hooks/useLogout';
import useCart from '../hooks/useCart';
import { ROLE_LABELS } from '../utils/constants';
import NotificationBell from '../components/shared/NotificationBell';
import { ProfileAvatar } from '../pages/account/MyAccountLayout';

/** cus1@gmail.com → cu***1@gmail.com (sensitive values are shown masked). */
const maskEmail = (email) => {
  if (!email || !email.includes('@')) return email;
  const [local, domain] = email.split('@');
  return `${local.slice(0, local.length <= 2 ? 1 : 2)}***${local.length > 3 ? local.slice(-1) : ''}@${domain}`;
};

const Header = () => {
  const { user, isAuthenticated, canShop, isAdmin } = useAuth();
  const signOut = useLogout();
  const { itemCount } = useCart();
  const navigate = useNavigate();
  const location = useLocation();
  const [keyword, setKeyword] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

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
    <header className="sticky top-0 z-50 bg-white/80 backdrop-blur-md border-b border-gray-100 shadow-sm">
      <div className="bg-primary-50 text-primary-600 text-sm font-medium text-center py-2 px-4">
        Miễn phí vận chuyển cho đơn hàng từ 499k + Tặng voucher 50k khi tạo hồ sơ cặp đôi mới 🎉
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
        <div className="flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2 group shrink-0">
            <Heart className="w-8 h-8 text-primary-500 fill-primary-100 group-hover:scale-110 transition-transform duration-300" />
            <span className="text-2xl font-bold bg-gradient-to-r from-primary-600 to-pinky-300 bg-clip-text text-transparent">
              LoveTee
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-5 lg:gap-8 font-medium text-gray-600">
            <Link to="/" className="hover:text-primary-500 transition-colors">Trang chủ</Link>
            <Link to="/products" className="hover:text-primary-500 transition-colors">Bộ sưu tập</Link>
            <Link to="/products?allowCustomization=true" className="hover:text-primary-500 transition-colors">Áo Custom</Link>
            <Link to="/loveday" className="hover:text-primary-500 transition-colors">Love Day</Link>
            {canShop && <Link to="/orders" className="hover:text-primary-500 transition-colors">Đơn hàng</Link>}
          </nav>

          <div className="flex items-center gap-4 sm:gap-5">
            <form onSubmit={handleSearch} className="relative hidden lg:block">
              <input
                type="text"
                value={keyword}
                onChange={(event) => setKeyword(event.target.value)}
                placeholder="Tìm kiếm sản phẩm..."
                className="pl-10 pr-4 py-2 bg-gray-50 border border-gray-100 rounded-full text-sm focus:outline-none focus:ring-2 focus:ring-primary-200 w-56 transition-all focus:bg-white"
              />
              <Search className="w-4 h-4 text-gray-400 absolute left-4 top-1/2 -translate-y-1/2" />
            </form>

            {isAdmin && (
              <Link to="/admin" className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-primary-200 text-sm text-primary-600 hover:bg-primary-50 whitespace-nowrap">
                <LayoutDashboard className="w-4 h-4" /> Về trang quản trị
              </Link>
            )}

            {(!isAuthenticated || canShop) && (
              <Link
                to="/cart"
                className="text-gray-600 hover:text-primary-500 transition-colors relative group"
                title="Giỏ hàng"
              >
                <ShoppingCart className="w-6 h-6 group-hover:scale-110 transition-transform" />
                {itemCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 bg-primary-500 text-white text-[10px] font-bold min-w-4 h-4 px-1 rounded-full flex items-center justify-center">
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
                  className="flex items-center gap-2 text-gray-700 hover:text-primary-600 transition-colors"
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                >
                  <ProfileAvatar name={user?.fullName || user?.email} url={user?.avatarUrl} size={32} />
                  <span className="hidden xl:block text-sm font-medium max-w-[120px] truncate">{user?.fullName}</span>
                  <ChevronDown className="w-4 h-4" />
                </button>

                {menuOpen && (
                  <div role="menu" className="absolute right-0 mt-3 w-60 bg-white border border-gray-100 rounded-2xl shadow-lg py-2 z-50">
                    <div className="px-4 py-3 border-b border-gray-50">
                      <p className="text-sm font-semibold text-gray-900 truncate">{user?.fullName}</p>
                      <p className="text-xs text-gray-500 truncate">{canShop ? maskEmail(user?.email) : user?.email}</p>
                      <p className="text-[11px] mt-1 text-primary-600 font-medium">{ROLE_LABELS[user?.role] || user?.role}</p>
                    </div>
                    {canShop && (
                      <Link to="/me" className="flex items-center gap-3 px-4 py-2.5 text-sm font-semibold text-gray-900 hover:bg-gray-50">
                        <User className="w-4 h-4" /> Tài khoản của tôi
                      </Link>
                    )}
                    {isAdmin && (
                      <Link to="/admin" className="flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50">
                        <LayoutDashboard className="w-4 h-4" /> Về trang quản trị
                      </Link>
                    )}
                    {isAdmin && (
                      <Link to="/staff/pos" className="flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50">
                        <Store className="w-4 h-4" /> Bán tại quầy
                      </Link>
                    )}
                    {canShop && (
                      <>
                        <Link to="/orders" className="flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50">
                          <Package className="w-4 h-4" /> Đơn hàng của tôi
                        </Link>
                        <Link to="/me/custom-requests" className="flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50">
                          <Paintbrush className="w-4 h-4" /> Yêu cầu custom của tôi
                        </Link>
                        <Link to="/me/vouchers" className="flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50">
                          <Ticket className="w-4 h-4" /> Ví voucher
                        </Link>
                        <Link to="/me/notifications" className="flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50">
                          <Bell className="w-4 h-4" /> Thông báo
                        </Link>
                        <Link to="/cart" className="flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50">
                          <ShoppingCart className="w-4 h-4" /> Giỏ hàng
                        </Link>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-red-600 hover:bg-red-50"
                    >
                      <LogOut className="w-4 h-4" /> Đăng xuất
                    </button>
                  </div>
                )}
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
