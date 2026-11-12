import { useState, useEffect } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import UnsavedChangesGuard from '../components/feedback/UnsavedChangesGuard';
import AdminSidebar from './AdminSidebar';
import { Menu, PanelLeftClose, PanelLeftOpen, Search } from 'lucide-react';
import useAuth from '../hooks/useAuth';
import { ROLE_LABELS } from '../utils/constants';
import AreaSwitcher from './AreaSwitcher';
import { adminPageTitle } from './adminMenu';
import NotificationBell from '../components/shared/NotificationBell';
import AnalyticsTracker from '../components/analytics/AnalyticsTracker';

const AdminLayout = () => {
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(() => {
    try {
      return localStorage.getItem('lovetee_admin_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });

  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [query, setQuery] = useState('');

  // header search = the product list searched by the typed keyword
  const searchProducts = (event) => {
    event.preventDefault();
    const keyword = query.trim();
    navigate(keyword ? `/admin/products?keyword=${encodeURIComponent(keyword)}` : '/admin/products');
  };

  // Close mobile sidebar on route change
  useEffect(() => {
    setIsMobileOpen(false);
  }, [location.pathname]);

  const toggleCollapse = () => {
    setIsCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('lovetee_admin_sidebar_collapsed', String(next));
      } catch {
        // Local storage might be blocked in private mode
      }
      return next;
    });
  };

  return (
    <div className="theme-rose flex h-screen bg-warm-50 overflow-hidden font-sans">
      <AnalyticsTracker />
      {/* Mobile Backdrop */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 bg-gray-900/40 backdrop-blur-xs z-30 lg:hidden transition-opacity"
          onClick={() => setIsMobileOpen(false)}
        />
      )}

      {/* Sidebar for Desktop & Mobile */}
      <div
        className={`fixed inset-y-0 left-0 z-40 transform transition-all duration-300 ease-in-out lg:relative lg:translate-x-0 ${isMobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
          } ${isCollapsed ? 'lg:w-20' : 'lg:w-64'}`}
      >
        <AdminSidebar
          onClose={() => setIsMobileOpen(false)}
          isCollapsed={isCollapsed}
          onToggleCollapse={toggleCollapse}
        />
      </div>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col overflow-hidden w-full min-w-0">
        <header className="h-16 bg-white border-b border-warm-200/70 flex items-center justify-between gap-3 px-4 sm:px-8 z-10 shrink-0">
          <div className="flex items-center gap-3">
            {/* Mobile Menu Button */}
            <button
              className="p-2 -ml-2 text-gray-500 hover:text-primary-600 rounded-xl hover:bg-warm-50 lg:hidden transition-colors"
              onClick={() => setIsMobileOpen(true)}
              aria-label="Mở menu quản trị"
            >
              <Menu size={22} />
            </button>

            {/* Desktop Quick Toggle Collapse Button */}
            <button
              type="button"
              onClick={toggleCollapse}
              className="hidden lg:flex p-2 -ml-2 text-warm-400 hover:text-primary-600 rounded-xl hover:bg-warm-50 transition-colors"
              title={isCollapsed ? 'Mở rộng thanh menu' : 'Thu gọn thanh menu'}
              aria-label={isCollapsed ? 'Mở rộng thanh menu' : 'Thu gọn thanh menu'}
            >
              {isCollapsed ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}
            </button>

            <h1 className="text-lg font-bold text-gray-800 truncate lg:hidden">
              {adminPageTitle(location.pathname)}
            </h1>

            <form onSubmit={searchProducts} role="search" className="relative hidden md:block w-[26rem] max-w-[40vw]">
              <input type="search" value={query} onChange={(event) => setQuery(event.target.value)}
                placeholder="Tìm kiếm sản phẩm, mã sản phẩm, danh mục..." aria-label="Tìm sản phẩm"
                className="w-full h-10 rounded-xl border border-warm-200 bg-white pl-4 pr-10 text-sm placeholder:text-warm-400 focus:outline-none focus:border-primary-400 focus:ring-2 focus:ring-primary-100" />
              <button type="submit" aria-label="Tìm" className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-warm-500 hover:text-primary-600">
                <Search className="w-4 h-4" />
              </button>
            </form>
          </div>

          <div className="flex items-center gap-3">
            <NotificationBell />
            <AreaSwitcher current="admin" />
            <div className="hidden sm:flex items-center gap-2.5 pl-3 border-l border-warm-200">
              <span className="w-9 h-9 rounded-full bg-primary-400 text-white flex items-center justify-center font-bold text-sm">
                {(user?.fullName || user?.email || '?').charAt(0).toUpperCase()}
              </span>
              <span className="leading-tight text-left">
                <span className="block text-sm font-semibold text-gray-900 max-w-[9rem] truncate">{user?.fullName}</span>
                <span className="block text-xs text-warm-500">{ROLE_LABELS[user?.role] || user?.role}</span>
              </span>
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-x-hidden overflow-y-auto bg-warm-50 p-4 sm:p-6 lg:p-8">
          <UnsavedChangesGuard />
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default AdminLayout;
