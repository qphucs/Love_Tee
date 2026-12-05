import { useEffect } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Gift, Heart, Settings } from 'lucide-react';
import Header from './Header';
import Footer from './Footer';
import desktop from '../services/desktop';
import toast from '../components/feedback/toastStore';
import UnsavedChangesGuard from '../components/feedback/UnsavedChangesGuard';
import ChatBot from '../components/chatbot/ChatBot';
import ScrollToTop from '../components/ScrollToTop';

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
      <UnsavedChangesGuard />
      <Header />
      <main className="flex-grow w-full">
        <Outlet />
      </main>
      <Footer />
      <ChatBot />
      <ScrollToTop />
      {location.pathname !== '/minigame' && (
        <Link
          to="/minigame"
          aria-label="Lật thẻ nhận quà"
          title="Lật thẻ nhận quà"
          className={`fixed right-4 sm:right-6 z-40 flex h-12 w-12 rounded-full items-center justify-center bg-primary-600 text-white shadow-lg hover:bg-primary-700 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary-600 ${location.pathname.startsWith('/custom') ? 'bottom-[calc(6rem+env(safe-area-inset-bottom))] lg:bottom-6' : 'bottom-[calc(1.5rem+env(safe-area-inset-bottom))]'}`}
        >
          <Gift size={23} strokeWidth={1.8} aria-hidden="true" />
        </Link>
      )}
    </div>
  );
};

export default MainLayout;
