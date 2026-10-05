import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard, ShoppingBag, Paintbrush, Users, UserCheck,
  PackageSearch, Tags, Settings, Heart, CalendarHeart, X
} from 'lucide-react';

const AdminSidebar = ({ onClose }) => {
  const menuItems = [
    { name: 'Tổng quan', path: '/admin', icon: <LayoutDashboard size={20} />, end: true },
    { name: 'Đơn hàng', path: '/admin/invoices', icon: <ShoppingBag size={20} /> },
    { name: 'Yêu cầu Custom', path: '/admin/custom', icon: <Paintbrush size={20} /> },
    { name: 'Khách hàng', path: '/admin/customers', icon: <Users size={20} /> },
    { name: 'Nhân viên', path: '/admin/staff', icon: <UserCheck size={20} /> },
    { name: 'Sản phẩm', path: '/admin/products', icon: <PackageSearch size={20} /> },
    { name: 'Voucher & Ưu đãi', path: '/admin/vouchers', icon: <Tags size={20} /> },
    { name: 'Love Milestone', path: '/admin/milestones', icon: <CalendarHeart size={20} /> },
    { name: 'Cài đặt', path: '/admin/settings', icon: <Settings size={20} /> },
  ];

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
          <button className="lg:hidden text-gray-400 hover:text-gray-600" onClick={onClose}>
            <X size={20} />
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto py-6 px-4 space-y-1">
        {menuItems.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.end}
            className={({ isActive }) =>
              `flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 ${isActive
                ? 'bg-primary-50 text-primary-600 font-medium'
                : 'text-gray-500 hover:bg-gray-50 hover:text-gray-900'
              }`
            }
          >
            {item.icon}
            <span>{item.name}</span>
          </NavLink>
        ))}
      </div>

      <div className="p-4 border-t border-gray-50">
        <div className="flex items-center gap-3 px-4 py-3">
          <div className="w-10 h-10 rounded-full bg-primary-100 flex items-center justify-center text-primary-600 font-bold">
            AD
          </div>
          <div className="flex-1">
            <p className="text-sm font-medium text-gray-900">Admin</p>
            <p className="text-xs text-gray-500">admin@lovetee.com</p>
          </div>
        </div>
      </div>
    </aside>
  );
};

export default AdminSidebar;
