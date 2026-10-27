import { useState, useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import UnsavedChangesGuard from '../components/feedback/UnsavedChangesGuard';
import AdminSidebar from './AdminSidebar';
import { Menu, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import AreaSwitcher from './AreaSwitcher';
import { adminPageTitle } from './adminMenu';
import NotificationBell from '../components/shared/NotificationBell';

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
    <div className="flex h-screen bg-warm-50/50 overflow-hidden font-sans">
      {/* Mobile Backdrop */}
      {isMobileOpen && (
        <div 
          className="fixed inset-0 bg-gray-900/40 backdrop-blur-xs z-30 lg:hidden transition-opacity"
          onClick={() => setIsMobileOpen(false)}
        />
      )}

      {/* Sidebar for Desktop & Mobile */}
      <div
        className={`fixed inset-y-0 left-0 z-40 transform transition-all duration-300 ease-in-out lg:relative lg:translate-x-0 ${
          isMobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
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
        <header className="h-16 bg-white/95 backdrop-blur-md border-b border-rose-100/70 flex items-center justify-between px-4 sm:px-8 z-10 shrink-0 shadow-2xs">
          <div className="flex items-center gap-3">
            {/* Mobile Menu Button */}
            <button 
              className="p-2 -ml-2 text-gray-500 hover:text-primary-600 rounded-xl hover:bg-rose-50 lg:hidden transition-colors"
              onClick={() => setIsMobileOpen(true)}
              aria-label="Mở menu quản trị"
            >
              <Menu size={22} />
            </button>

            {/* Desktop Quick Toggle Collapse Button */}
            <button
              type="button"
              onClick={toggleCollapse}
              className="hidden lg:flex p-2 -ml-2 text-rose-400 hover:text-primary-600 rounded-xl hover:bg-rose-50 transition-colors"
              title={isCollapsed ? 'Mở rộng thanh menu' : 'Thu gọn thanh menu'}
              aria-label={isCollapsed ? 'Mở rộng thanh menu' : 'Thu gọn thanh menu'}
            >
              {isCollapsed ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}
            </button>

            <h1 className="text-lg sm:text-xl font-bold text-gray-800 truncate">
              {adminPageTitle(location.pathname)}
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <NotificationBell />
            <AreaSwitcher current="admin" />
          </div>
        </header>

        <main className="flex-1 overflow-x-hidden overflow-y-auto bg-warm-50/40 p-4 sm:p-6 lg:p-8">
          <UnsavedChangesGuard />
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default AdminLayout;
