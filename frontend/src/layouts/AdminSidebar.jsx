import { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { Heart, X, LogOut, ChevronLeft, ChevronRight, ChevronDown, Sparkles } from 'lucide-react';
import useAuth from '../hooks/useAuth';
import useLogout from '../hooks/useLogout';
import { ROLE_LABELS } from '../utils/constants';
import { ADMIN_MENU_GROUPS } from './adminMenu';

const OPEN_KEY = 'lovetee_admin_menu_open';

/** Drop-downs the admin opened or closed, remembered per browser (falls back to "open on its own pages"). */
const readOpenState = () => {
  try {
    return JSON.parse(localStorage.getItem(OPEN_KEY)) || {};
  } catch {
    return {};
  }
};

/** One page of the menu. nested: child of a drop-down ("Quản lý sản phẩm" → "Danh mục"). */
const MenuLink = ({ item, tooltipGroup, isCollapsed, nested = false }) => {
  const { name, path, icon: Icon, end, sub } = item;
  const small = sub || nested;
  return (
    <NavLink
      to={path}
      end={end}
      title={isCollapsed ? `${tooltipGroup}: ${name}` : undefined}
      className={({ isActive }) =>
        `flex items-center rounded-xl transition-all duration-200 group relative ${
          isCollapsed
            ? 'justify-center w-12 h-12 mx-auto'
            : nested
            ? 'ml-4 pl-4 pr-3 py-2 text-sm gap-2.5'
            : sub
            ? 'ml-5 px-3 py-2 text-xs gap-2.5'
            : 'px-3.5 py-2.5 gap-3 text-sm'
        } ${
          isActive
            ? 'bg-gradient-to-r from-rose-50 via-pinky-50/60 to-rose-50/20 text-primary-600 font-semibold shadow-xs border-r-3 border-primary-500'
            : 'text-gray-600 hover:bg-rose-50/50 hover:text-primary-600'
        }`
      }
    >
      <Icon size={isCollapsed ? 20 : small ? 16 : 18} className="shrink-0 transition-transform group-hover:scale-110" />

      {!isCollapsed && <span className="truncate flex-1">{name}</span>}

      {/* Collapsed Tooltip on hover */}
      {isCollapsed && (
        <div className="absolute left-full ml-3 px-2.5 py-1.5 bg-gray-900 text-white text-xs font-medium rounded-lg shadow-lg opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-50 whitespace-nowrap">
          <p className="text-[10px] text-rose-300 font-bold uppercase">{tooltipGroup}</p>
          <p>{name}</p>
        </div>
      )}
    </NavLink>
  );
};

/** A parent item ("Quản lý sản phẩm") opening its pages below it, with a chevron. */
const MenuDropdown = ({ item, groupName, isCollapsed, open, onToggle }) => {
  const { pathname } = useLocation();
  const { name, icon: Icon, children } = item;
  const containsCurrent = children.some((child) => pathname.startsWith(child.path));

  // Collapsed sidebar: no room for a drop-down, the pages are shown as icons (tooltip "Quản lý sản phẩm: Danh mục").
  if (isCollapsed) {
    return children.map((child) => (
      <MenuLink key={child.path} item={child} tooltipGroup={`${groupName} · ${name}`} isCollapsed />
    ));
  }

  const panelId = `admin-menu-${item.id}`;
  return (
    <div>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={panelId}
        className={`w-full flex items-center px-3.5 py-2.5 gap-3 text-sm rounded-xl transition-all duration-200 group ${
          containsCurrent ? 'text-primary-600 font-semibold' : 'text-gray-600 hover:bg-rose-50/50 hover:text-primary-600'
        }`}
      >
        <Icon size={18} className="shrink-0 transition-transform group-hover:scale-110" />
        <span className="truncate flex-1 text-left">{name}</span>
        <ChevronDown size={16} className={`shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && (
        <div id={panelId} className="mt-1 space-y-1 relative before:absolute before:left-[1.6rem] before:top-1 before:bottom-1 before:w-px before:bg-rose-100">
          {children.map((child) => (
            <MenuLink key={child.path} item={child} tooltipGroup={name} isCollapsed={false} nested />
          ))}
        </div>
      )}
    </div>
  );
};

const AdminSidebar = ({ onClose, isCollapsed, onToggleCollapse }) => {
  const { pathname } = useLocation();
  const [openState, setOpenState] = useState(readOpenState);
  // Open when the admin opened it, or (never toggled) when the current page is one of its pages.
  const isOpen = (item) => openState[item.id] ?? item.children.some((child) => pathname.startsWith(child.path));
  const toggle = (item) => {
    const next = { ...openState, [item.id]: !isOpen(item) };
    setOpenState(next);
    try {
      localStorage.setItem(OPEN_KEY, JSON.stringify(next));
    } catch {
      // storage unavailable (private window): the choice lasts until reload
    }
  };
  const { user } = useAuth();
  const signOut = useLogout();
  const handleLogout = () => signOut();

  return (
    <aside
      className={`bg-white/95 backdrop-blur-md border-r border-rose-100/90 flex flex-col h-full shrink-0 shadow-[4px_0_24px_rgba(244,63,94,0.03)] transition-all duration-300 ease-in-out relative ${
        isCollapsed ? 'w-20' : 'w-64'
      }`}
    >
      {/* Brand Header */}
      <div className={`p-4 border-b border-rose-100/70 flex items-center ${isCollapsed ? 'justify-center' : 'justify-between'}`}>
        <div className={`flex items-center gap-2.5 min-w-0 ${isCollapsed ? 'justify-center' : ''}`}>
          <div className="relative group shrink-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-rose-100 to-pinky-100 flex items-center justify-center border border-rose-200/60 shadow-xs">
              <Heart className="w-5 h-5 text-primary-500 fill-primary-400/30 group-hover:scale-110 transition-transform duration-300" />
            </div>
            {isCollapsed && (
              <span className="absolute -bottom-1 -right-1 w-3.5 h-3.5 bg-primary-500 border-2 border-white rounded-full flex items-center justify-center">
                <Sparkles className="w-2 h-2 text-white" />
              </span>
            )}
          </div>

          {!isCollapsed && (
            <div className="min-w-0">
              <span className="text-xl font-extrabold bg-gradient-to-r from-primary-600 via-rose-500 to-pinky-400 bg-clip-text text-transparent block leading-tight">
                LoveTee
              </span>
              <span className="text-[10px] uppercase font-bold tracking-widest text-rose-400/90 block -mt-0.5">
                Thời Trang Cặp Đôi
              </span>
            </div>
          )}
        </div>

        {/* Mobile Close Button */}
        {onClose && (
          <button
            type="button"
            className="lg:hidden p-1.5 rounded-xl text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
            onClick={onClose}
            aria-label="Đóng menu"
          >
            <X size={18} />
          </button>
        )}

        {/* Desktop Collapse Toggle on Sidebar Header */}
        {onToggleCollapse && !onClose && !isCollapsed && (
          <button
            type="button"
            onClick={onToggleCollapse}
            className="hidden lg:flex p-1.5 rounded-xl text-rose-400 hover:text-primary-600 hover:bg-rose-50 transition-colors"
            title="Thu gọn menu"
            aria-label="Thu gọn menu"
          >
            <ChevronLeft size={18} />
          </button>
        )}
      </div>

      {/* Navigation Groups */}
      <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-4 scrollbar-thin scrollbar-thumb-rose-100">
        {ADMIN_MENU_GROUPS.map((grp) => (
          <div key={grp.id} className="space-y-1">
            {/* Group Label */}
            {!isCollapsed ? (
              <div className="px-3 pt-2 pb-1 text-[11px] font-bold uppercase tracking-wider text-rose-400/90 flex items-center justify-between">
                <span>{grp.group}</span>
              </div>
            ) : (
              <div className="my-2 border-t border-rose-100/60" title={grp.group} />
            )}

            {/* Group Items */}
            {grp.items.map((item) => (item.children ? (
              <MenuDropdown key={item.id} item={item} groupName={grp.group} isCollapsed={isCollapsed}
                open={isOpen(item)} onToggle={() => toggle(item)} />
            ) : (
              <MenuLink key={item.path} item={item} tooltipGroup={grp.group} isCollapsed={isCollapsed} />
            )))}
          </div>
        ))}
      </nav>

      {/* Sidebar Footer with Collapse Button & User Profile */}
      <div className="p-3 border-t border-rose-100/70 bg-gradient-to-b from-white to-rose-50/30">
        {/* Toggle Expand/Collapse for desktop */}
        {onToggleCollapse && (
          <div className="hidden lg:flex mb-2 justify-center">
            <button
              type="button"
              onClick={onToggleCollapse}
              className={`w-full flex items-center justify-center gap-2 p-2 rounded-xl text-xs font-medium text-rose-500 hover:text-primary-700 hover:bg-rose-100/60 transition-all ${
                isCollapsed ? 'px-2' : 'px-3'
              }`}
              title={isCollapsed ? 'Mở rộng thanh menu' : 'Thu gọn thanh menu'}
            >
              {isCollapsed ? (
                <>
                  <ChevronRight size={18} />
                </>
              ) : (
                <>
                  <ChevronLeft size={16} />
                  <span>Thu gọn menu</span>
                </>
              )}
            </button>
          </div>
        )}

        {/* User Profile Card */}
        <div
          className={`flex items-center rounded-2xl bg-white border border-rose-100/80 shadow-2xs ${
            isCollapsed ? 'justify-center p-2' : 'gap-3 p-2.5'
          }`}
        >
          <div
            className="w-9 h-9 rounded-xl bg-gradient-to-tr from-primary-500 to-rose-400 flex items-center justify-center text-white font-bold shrink-0 shadow-xs text-sm"
            title={`${user?.fullName} (${ROLE_LABELS[user?.role] || user?.role})`}
          >
            {(user?.fullName || user?.email || '?').charAt(0).toUpperCase()}
          </div>

          {!isCollapsed && (
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-gray-900 truncate leading-snug">{user?.fullName}</p>
              <p className="text-[11px] text-rose-500 font-medium truncate leading-tight">
                {ROLE_LABELS[user?.role] || user?.role}
              </p>
            </div>
          )}

          <button
            type="button"
            onClick={handleLogout}
            className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors shrink-0"
            title="Đăng xuất"
            aria-label="Đăng xuất"
          >
            <LogOut size={16} />
          </button>
        </div>
      </div>
    </aside>
  );
};

export default AdminSidebar;
