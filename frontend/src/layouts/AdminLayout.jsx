import { useState, useEffect } from 'react';
import { Outlet, Link, useLocation } from 'react-router-dom';
import UnsavedChangesGuard from '../components/feedback/UnsavedChangesGuard';
import AdminSidebar from './AdminSidebar';
import { Home, Menu } from 'lucide-react';
import { adminPageTitle } from './adminMenu';
import NotificationBell from '../components/shared/NotificationBell';

const AdminLayout = () => {
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const location = useLocation();

  // Close sidebar on route change
  useEffect(() => {
    setIsMobileOpen(false);
  }, [location.pathname]);

  return (
    <div className="flex h-screen bg-gray-50 overflow-hidden font-sans">
      {/* Mobile Backdrop */}
      {isMobileOpen && (
        <div 
          className="fixed inset-0 bg-gray-900/50 z-20 lg:hidden"
          onClick={() => setIsMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <div className={`fixed inset-y-0 left-0 z-30 transform transition-transform duration-300 lg:relative lg:translate-x-0 ${isMobileOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <AdminSidebar onClose={() => setIsMobileOpen(false)} />
      </div>

      <div className="flex-1 flex flex-col overflow-hidden w-full">
        <header className="h-16 bg-white border-b border-gray-100 flex items-center justify-between px-4 sm:px-8 z-10 shrink-0">
          <div className="flex items-center gap-4">
            <button 
              className="p-2 -ml-2 text-gray-500 hover:text-primary-500 lg:hidden"
              onClick={() => setIsMobileOpen(true)}
            >
              <Menu size={24} />
            </button>
            <h1 className="text-xl font-semibold text-gray-800 hidden sm:block">{adminPageTitle(location.pathname)}</h1>
          </div>
          <div className="flex items-center gap-3">
            <NotificationBell />
            <Link to="/" className="text-gray-500 hover:text-primary-500 transition-colors" title="Trở về trang chủ">
              <Home size={20} />
            </Link>
          </div>
        </header>
        <main className="flex-1 overflow-x-hidden overflow-y-auto bg-gray-50 p-4 sm:p-6">
          <UnsavedChangesGuard />
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default AdminLayout;
