import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Boxes, Heart, LayoutDashboard, LogOut, Menu, ReceiptText, Settings, Store, Users, X } from 'lucide-react';
import useAuth from '../hooks/useAuth';
import useLogout from '../hooks/useLogout';
import useStoreInfo from '../hooks/useStoreInfo';
import UnsavedChangesGuard from '../components/feedback/UnsavedChangesGuard';
import desktop from '../services/desktop';
import { posApi } from '../services/storeApi';
import { ROLE_LABELS } from '../utils/constants';
import { formatDateTime } from '../utils/formatDate';
import { StaffShiftContext } from './staffShiftContext';

const STAFF_MENU = [
  { name: 'Bán hàng tại quầy', path: '/staff/pos', icon: Store },
  { name: 'Hóa đơn', path: '/staff/invoices', icon: ReceiptText },
  { name: 'Kho hàng', path: '/staff/inventory', icon: Boxes },
  { name: 'Khách hàng', path: '/staff/customers', icon: Users },
];

/**
 * Layout of the counter (/staff): sidebar with the 4 areas, header with the staff member, the shop name (/store-info),
 * the shift status, "Về trang quản trị" for an admin and sign out. On phones the sidebar becomes a menu. The open shift is shared with the pages (POS).
 */
const StaffLayout = () => {
  const { user, isAdmin } = useAuth();
  const logoutWithConfirm = useLogout();
  const storeInfo = useStoreInfo();
  const [posCartCount, setPosCartCount] = useState(0);
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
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
      shift && `Ca #${shift.shiftId} vẫn đang mở: đăng xuất không đóng ca. Hãy đóng ca nếu đã hết giờ làm.`,
    ].filter(Boolean),
  });

  const shiftContext = useMemo(() => ({ shift, shiftError, setShift, refreshShift, setPosCartCount }), [shift, shiftError, refreshShift]);
  const current = STAFF_MENU.find((item) => location.pathname.startsWith(item.path));

  const sidebar = (
    <aside className="w-64 bg-white border-r border-gray-100 flex flex-col h-full shadow-lg lg:shadow-none">
      <div className="p-6 flex items-center justify-between border-b border-gray-50">
        <div className="flex items-center gap-2">
          <Heart className="w-8 h-8 text-primary-500 fill-primary-100" />
          <div>
            <span className="text-2xl font-bold bg-gradient-to-r from-primary-600 to-pinky-300 bg-clip-text text-transparent">LoveTee</span>
            <p className="text-[11px] text-gray-400 -mt-1 truncate max-w-[150px]" title={storeInfo.storeName}>Khu bán hàng · {storeInfo.storeName}</p>
          </div>
        </div>
        <button type="button" className="lg:hidden text-gray-400 hover:text-gray-600" onClick={() => setMenuOpen(false)} aria-label="Đóng menu">
          <X size={20} />
        </button>
      </div>
      <nav className="flex-1 overflow-y-auto py-6 px-4 space-y-1">
        {STAFF_MENU.map(({ name, path, icon: Icon }) => (
          <NavLink key={path} to={path}
            className={({ isActive }) => `flex items-center gap-3 rounded-xl px-4 py-3 transition-all ${isActive
              ? 'bg-primary-50 text-primary-600 font-medium' : 'text-gray-500 hover:bg-gray-50 hover:text-gray-900'}`}>
            <Icon size={20} />
            <span>{name}</span>
          </NavLink>
        ))}
        {isAdmin && (
          <NavLink to="/admin" className="flex items-center gap-3 rounded-xl px-4 py-3 text-gray-500 hover:bg-gray-50 hover:text-gray-900">
            <LayoutDashboard size={20} /> <span>Về trang quản trị</span>
          </NavLink>
        )}
      </nav>
      <div className="p-4 border-t border-gray-50">
        <div className="flex items-center gap-3 px-2 py-2">
          <div className="w-10 h-10 rounded-full bg-primary-100 flex items-center justify-center text-primary-600 font-bold shrink-0">
            {(user?.fullName || user?.email || '?').charAt(0).toUpperCase()}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-gray-900 truncate">{user?.fullName}</p>
            <p className="text-xs text-gray-500 truncate">{ROLE_LABELS[user?.role] || user?.role}</p>
          </div>
          <button type="button" onClick={signOut} className="p-2 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50" title="Đăng xuất" aria-label="Đăng xuất">
            <LogOut size={18} />
          </button>
        </div>
      </div>
    </aside>
  );

  return (
    <div className="flex h-screen bg-gray-50 overflow-hidden font-sans">
      {menuOpen && <div className="fixed inset-0 bg-gray-900/50 z-20 lg:hidden" onClick={() => setMenuOpen(false)} />}
      <div className={`fixed inset-y-0 left-0 z-30 transform transition-transform duration-300 lg:relative lg:translate-x-0 ${menuOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        {sidebar}
      </div>
      <div className="flex-1 flex flex-col overflow-hidden w-full">
        <header className="h-16 bg-white border-b border-gray-100 flex items-center justify-between gap-3 px-4 sm:px-8 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button type="button" className="p-2 -ml-2 text-gray-500 hover:text-primary-500 lg:hidden" onClick={() => setMenuOpen(true)} aria-label="Mở menu">
              <Menu size={24} />
            </button>
            <h1 className="text-lg sm:text-xl font-semibold text-gray-800 truncate">{current?.name || 'Khu bán hàng'}</h1>
          </div>
          <div className="flex items-center gap-3 text-sm min-w-0">
            <div className="hidden md:block text-right min-w-0">
              <p className="font-medium text-gray-900 truncate">{user?.fullName}</p>
              <p className="text-xs text-gray-500 truncate">{storeInfo.storeName}{isAdmin ? ' · Quản trị viên' : ''}</p>
            </div>
            <span title={shift ? `Mở lúc ${formatDateTime(shift.openedAt)}` : shiftError || ''}
              className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap ${shift ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-500'}`}>
              {shift === undefined ? 'Đang kiểm tra ca...' : shift ? `Ca #${shift.shiftId} đang mở` : 'Chưa mở ca'}
            </span>
            {isAdmin && (
              <Link to="/admin" className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-primary-200 text-primary-600 hover:bg-primary-50 whitespace-nowrap">
                <LayoutDashboard className="w-4 h-4" /> Về trang quản trị
              </Link>
            )}
            {desktop.available && (
              <button type="button" onClick={desktop.openSettings} title="Cài đặt máy bán hàng (Ctrl+Shift+S)" aria-label="Cài đặt máy bán hàng"
                className="p-2 rounded-xl border border-gray-200 text-gray-500 hover:text-primary-600 hover:border-primary-200">
                <Settings className="w-4 h-4" />
              </button>
            )}
            <button type="button" onClick={signOut} className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-gray-200 text-gray-600 hover:text-red-600 hover:border-red-200">
              <LogOut className="w-4 h-4" /> Đăng xuất
            </button>
          </div>
        </header>
        <main className="flex-1 overflow-x-hidden overflow-y-auto bg-gray-50 p-4 sm:p-6">
          <StaffShiftContext.Provider value={shiftContext}>
            <UnsavedChangesGuard />
            <Outlet />
          </StaffShiftContext.Provider>
        </main>
      </div>
    </div>
  );
};

export default StaffLayout;
