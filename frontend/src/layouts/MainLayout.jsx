import { useEffect, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Heart, Settings, ShieldAlert, X } from 'lucide-react';
import Header from './Header';
import Footer from './Footer';
import desktop from '../services/desktop';

const MainLayout = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [accessDenied, setAccessDenied] = useState(null);

  // RequireRole sends a customer who opened /staff or /admin back here with a message
  useEffect(() => {
    if (location.state?.accessDenied) {
      setAccessDenied(location.state.accessDenied);
      navigate(`${location.pathname}${location.search}`, { replace: true, state: null });
    }
  }, [location, navigate]);

  // LoveTee POS app: no shop menu, cart or footer around the sign-in page
  if (desktop.available) {
    return (
      <div className="min-h-screen flex flex-col font-sans bg-lavender-50">
        <header className="h-14 bg-white border-b border-gray-100 flex items-center justify-between px-6">
          <span className="flex items-center gap-2 text-lg font-bold text-primary-600">
            <Heart className="w-6 h-6 text-primary-500 fill-primary-100" /> LoveTee POS
          </span>
          <button type="button" onClick={desktop.openSettings}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-gray-200 text-sm text-gray-600 hover:text-primary-600">
            <Settings className="w-4 h-4" /> Cài đặt máy bán hàng
          </button>
        </header>
        <main className="flex-grow">
          <Outlet />
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col font-sans bg-lavender-50">
      <Header />
      {accessDenied && (
        <div role="alert" className="bg-red-50 border-b border-red-100 text-red-700 text-sm">
          <div className="max-w-7xl mx-auto px-4 py-2.5 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span className="flex-1">{accessDenied}</span>
            <button type="button" onClick={() => setAccessDenied(null)} className="p-1 rounded hover:bg-red-100" aria-label="Đóng thông báo">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
      <main className="flex-grow">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
};

export default MainLayout;
