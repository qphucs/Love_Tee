import { NavLink, useNavigate } from 'react-router-dom';
import { Heart, X, LogOut } from 'lucide-react';
import useAuth from '../hooks/useAuth';
import { ROLE_LABELS } from '../utils/constants';
import { ADMIN_MENU } from './adminMenu';

const AdminSidebar = ({ onClose }) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const visibleItems = ADMIN_MENU.filter((item) => item.roles.includes(user?.role));

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <aside className="w-64 bg-white border-r border-gray-100 flex flex-col h-full shrink-0 shadow-lg lg:shadow-none">
      <div className="p-6 flex items-center justify-between border-b border-gray-50">
        <div className="flex items-center gap-2">
          <Heart className="w-8 h-8 text-primary-500 fill-primary-100" />
          <span className="text-2xl font-bold bg-gradient-to-r from-primary-600 to-pinky-300 bg-clip-text text-transparent">
            LoveTee
          </span>
        </div>
        {onClose && (
          <button className="lg:hidden text-gray-400 hover:text-gray-600" onClick={onClose} aria-label="Đóng menu">
            <X size={20} />
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto py-6 px-4 space-y-1">
        {visibleItems.map(({ name, path, icon: Icon, end, sub }) => (
          <NavLink
            key={path}
            to={path}
            end={end}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-xl transition-all duration-200 ${sub ? 'ml-6 px-3 py-2 text-sm' : 'px-4 py-3'} ${isActive
                ? 'bg-primary-50 text-primary-600 font-medium'
                : 'text-gray-500 hover:bg-gray-50 hover:text-gray-900'
              }`
            }
          >
            <Icon size={sub ? 16 : 20} />
            <span>{name}</span>
          </NavLink>
        ))}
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
          <button
            type="button"
            onClick={handleLogout}
            className="p-2 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors"
            title="Đăng xuất"
            aria-label="Đăng xuất"
          >
            <LogOut size={18} />
          </button>
        </div>
      </div>
    </aside>
  );
};

export default AdminSidebar;
