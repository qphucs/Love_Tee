import LogoMark from '../components/ui/LogoMark';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { CalendarDays, LogOut, Menu, PanelLeftClose, PanelLeftOpen, ReceiptText, Settings, Store, Users, Wallet, X } from 'lucide-react';
import { posApi } from '../services/storeApi';
import useAuth from '../hooks/useAuth';
import useLogout from '../hooks/useLogout';
import useStoreInfo from '../hooks/useStoreInfo';
import UnsavedChangesGuard from '../components/feedback/UnsavedChangesGuard';
import desktop from '../services/desktop';
import { ROLE_LABELS } from '../utils/constants';
import AreaSwitcher from './AreaSwitcher';
import { StaffPosContext } from './staffPosContext';

const COLLAPSE_KEY = 'lovetee_staff_menu_collapsed';

const STAFF_MENU = [
  { name: 'Bán hàng tại quầy', path: '/staff/pos', icon: Store },
  { name: 'Quản lý hóa đơn', path: '/staff/invoices', icon: ReceiptText },
  { name: 'Quản lý khách hàng', path: '/staff/customers', icon: Users },
  { name: 'Ca bán hàng', path: '/staff/shifts', icon: Wallet },
  { name: 'Lịch làm của tôi', path: '/staff/schedule', icon: CalendarDays },
];

/**
 * Layout of the counter (/staff): collapsible sidebar, header with the staff member, the shop name (/store-info),
 * "Chuyển khu vực" for an admin and sign out. The open cash-desk shift of the seller (opened and closed with a cash
 * count on the POS page) is read here and shared with the POS page. On phones the sidebar becomes a menu.
 */
const StaffLayout = () => {
  const { user, isAdmin } = useAuth();
  const logoutWithConfirm = useLogout();
  const storeInfo = useStoreInfo();
  const [posCartCount, setPosCartCount] = useState(0);
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem(COLLAPSE_KEY) === '1'; } catch { return false; }
  });

  const toggleCollapsed = () => setCollapsed((value) => {
    const next = !value;
    try { localStorage.setItem(COLLAPSE_KEY, next ? '1' : '0'); } catch { /* storage unavailable */ }
    return next;
  });

  const [shift, setShift] = useState(undefined); // undefined = loading, null = no open shift
  const [shiftError, setShiftError] = useState(null);
  const refreshShift = useCallback(async () => {
    try {
      setShift(await posApi.getCurrentShift());
      setShiftError(null);
    } catch (err) {
      setShift(null);
      setShiftError(err.message);
    }
  }, []);

  // bảng màu quầy (index.css: html.theme-staff)
  useEffect(() => {
    document.documentElement.classList.add("theme-staff");
    return () => document.documentElement.classList.remove("theme-staff");
  }, []);

  useEffect(() => {
    refreshShift();
  }, [refreshShift]);

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  // what signing out leaves behind at the counter is said in the box
  const signOut = () => logoutWithConfirm({
    details: [
      posCartCount > 0 && `Giỏ hàng đang bán có ${posCartCount} sản phẩm chưa thanh toán sẽ bị bỏ.`,
      shift && `Ca #${shift.shiftId} vẫn đang mở (đăng xuất không đóng ca; muốn kết thúc ca hãy bấm "Đóng ca").`,
    ].filter(Boolean),
  });

  const posContext = useMemo(() => ({ setPosCartCount, shift, shiftError, setShift, refreshShift }),
    [shift, shiftError, refreshShift]);
  const current = STAFF_MENU.find((item) => location.pathname.startsWith(item.path));

  const sidebar = (
    <aside className={`flex flex-col h-full bg-white border-r border-warm-200 shadow-lg lg:shadow-none transition-[width] duration-200 ${collapsed ? 'lg:w-20' : 'lg:w-64'} w-64`}>
      {/* Logo */}
      <div className={`p-5 flex items-center border-b border-warm-200 ${collapsed ? 'lg:justify-center lg:px-3' : 'gap-3'}`}>
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary-600 text-cream"><LogoMark className="h-5 w-6" /></span>
        <div className={`flex-1 min-w-0 ${collapsed ? 'lg:hidden' : ''}`}>
          <span className="font-display text-xl font-semibold uppercase tracking-[0.06em] text-ink">LoveTee</span>
          <p className="text-[11px] text-gray-400 -mt-0.5 truncate" title={storeInfo.storeName}>Khu bán hàng · {storeInfo.storeName}</p>
        </div>
        <button type="button" className="lg:hidden text-gray-400 hover:text-gray-600 ml-auto" onClick={() => setMenuOpen(false)} aria-label="Đóng menu">
          <X size={20} />
        </button>
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-1">
        {STAFF_MENU.map(({ name, path, icon: Icon }) => (
          <NavLink key={path} to={path} title={collapsed ? name : undefined}
            className={({ isActive }) => `relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors ${collapsed ? 'lg:justify-center lg:px-0' : ''} ${isActive
              ? `bg-primary-50 text-primary-700 font-semibold ${collapsed ? '' : 'before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:rounded-full before:bg-primary-600'}` : 'text-gray-600 hover:bg-warm-50 hover:text-primary-700'}`}>
            <Icon size={20} className="shrink-0" />
            <span className={`truncate ${collapsed ? 'lg:hidden' : ''}`}>{name}</span>
          </NavLink>
        ))}
      </nav>

      {/* Footer: user info + sign out */}
      <div className="p-3 border-t border-warm-200 space-y-2">
        <div className={`flex items-center gap-3 px-2 py-2 ${collapsed ? 'lg:flex-col lg:px-0' : ''}`}>
          <div className="w-9 h-9 rounded-full bg-primary-600 flex items-center justify-center text-cream font-semibold shrink-0 text-sm">
            {(user?.fullName || user?.email || '?').charAt(0).toUpperCase()}
          </div>
          <div className={`flex-1 min-w-0 ${collapsed ? 'lg:hidden' : ''}`}>
            <p className="text-sm font-medium text-gray-900 truncate">{user?.fullName}</p>
            <p className="text-xs text-gray-500 truncate">{ROLE_LABELS[user?.role] || user?.role}</p>
          </div>
          <button type="button" onClick={signOut} className="p-2 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 shrink-0" title="Đăng xuất" aria-label="Đăng xuất">
            <LogOut size={18} />
          </button>
        </div>
      </div>
    </aside>
  );

  return (
    <div className="flex h-screen bg-page overflow-hidden font-sans">
      {/* Mobile backdrop */}
      {menuOpen && <div className="animate-fade-in fixed inset-0 bg-gray-900/40 z-20 lg:hidden" onClick={() => setMenuOpen(false)} />}

      {/* Sidebar — fixed on mobile (slide in), relative on desktop */}
      <div className={`fixed inset-y-0 left-0 z-30 transform transition-transform duration-200 lg:relative lg:translate-x-0 ${menuOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        {sidebar}
      </div>

      {/* Main */}
      <div className="flex-1 flex flex-col overflow-hidden w-full">
        <header className="h-16 bg-white border-b border-warm-200 flex items-center justify-between gap-3 px-4 sm:px-6 relative z-30 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {/* Mobile hamburger */}
            <button type="button" className="p-2 -ml-2 text-gray-500 hover:text-primary-500 lg:hidden" onClick={() => setMenuOpen(true)} aria-label="Mở menu">
              <Menu size={24} />
            </button>

            {/* Desktop collapse toggle — same style as AdminLayout */}
            <button
              type="button"
              onClick={toggleCollapsed}
              className="hidden lg:flex p-2 -ml-2 text-gray-400 hover:text-primary-600 rounded-xl hover:bg-gray-50 transition-colors"
              title={collapsed ? 'Mở rộng thanh menu' : 'Thu gọn thanh menu'}
              aria-label={collapsed ? 'Mở rộng thanh menu' : 'Thu gọn thanh menu'}
            >
              {collapsed ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}
            </button>

            <h1 className="text-lg sm:text-xl font-semibold text-gray-800 truncate">{current?.name || 'Khu bán hàng'}</h1>
          </div>

          <div className="flex items-center gap-3 text-sm min-w-0">
            <div className="hidden md:block text-right min-w-0">
              <p className="font-medium text-gray-900 truncate">{user?.fullName}</p>
              <p className="text-xs text-gray-500 truncate">{storeInfo.storeName}{isAdmin ? ' · Quản trị viên' : ''}</p>
            </div>
            {isAdmin && <AreaSwitcher current="staff" />}
            {desktop.available && (
              <button type="button" onClick={desktop.openSettings} title="Cài đặt máy bán hàng (Ctrl+Shift+S)" aria-label="Cài đặt máy bán hàng"
                className="p-2 rounded-xl border border-gray-200 text-gray-500 hover:text-primary-600 hover:border-primary-200">
                <Settings className="w-4 h-4" />
              </button>
            )}
            <button type="button" onClick={signOut} className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-warm-300 text-gray-600 hover:text-primary-700 hover:border-primary-300">
              <LogOut className="w-4 h-4" /> Đăng xuất
            </button>
          </div>
        </header>

        <main className="flex-1 overflow-x-hidden overflow-y-auto bg-page p-4 sm:p-6">
          <StaffPosContext.Provider value={posContext}>
            <UnsavedChangesGuard />
            <Outlet />
          </StaffPosContext.Provider>
        </main>
      </div>
    </div>
  );
};

export default StaffLayout;
