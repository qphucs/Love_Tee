import { useEffect } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Heart, Settings } from 'lucide-react';
import Header from './Header';
import Footer from './Footer';
import desktop from '../services/desktop';
import toast from '../components/feedback/toastStore';
import UnsavedChangesGuard from '../components/feedback/UnsavedChangesGuard';
import ScrollToTop from '../components/ScrollToTop';
import AnalyticsTracker from '../components/analytics/AnalyticsTracker';

import NavigationBar from '../components/layout/NavigationBar';

const MainLayout = () => {
  const location = useLocation();
  const navigate = useNavigate();

  // RequireRole sends a customer who opened /staff or /admin back here with a message
  useEffect(() => {
    if (location.state?.accessDenied) {
      toast.warning(location.state.accessDenied);
      navigate(`${location.pathname}${location.search}`, { replace: true, state: null });
    }
  }, [location, navigate]);

  // LoveTee POS app: no shop menu, cart or footer around the sign-in page
  if (desktop.available) {
    return (
      <div className="min-h-screen flex flex-col font-sans bg-lavender-50">
        <UnsavedChangesGuard />
        <header className="h-14 bg-white border-b border-gray-100 flex items-center justify-between px-6">
          <span className="flex items-center gap-2 text-lg font-bold text-primary-600">
            <Heart className="w-6 h-6 text-primary-500 fill-primary-100" /> LoveTee POS
          </span>
          <button
            type="button"
            onClick={desktop.openSettings}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-gray-200 text-sm text-gray-600 hover:text-primary-600"
          >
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
    <div className="min-h-screen flex flex-col font-sans bg-warm-50/40 w-full overflow-x-clip">
      <AnalyticsTracker />
      <UnsavedChangesGuard />
      <Header />
      <main className="flex-grow w-full pb-14 md:pb-0">
        <Outlet />
      </main>
      {/* Persistent mobile navigation bar */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-warm-200 px-3 py-1.5 flex items-center justify-center shadow-lg">
        <NavigationBar />
      </div>
      <Footer />
      <ScrollToTop />
    </div>
  );
};

export default MainLayout;
