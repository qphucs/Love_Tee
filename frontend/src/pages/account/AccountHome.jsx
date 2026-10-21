import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import useAuth from '../../hooks/useAuth';
import { ACCOUNT_ITEMS } from './accountMenu';

const greeting = () => {
  const hour = new Date().getHours();
  if (hour < 11) return 'Chào buổi sáng';
  if (hour < 14) return 'Chào buổi trưa';
  if (hour < 18) return 'Chào buổi chiều';
  return 'Chào buổi tối';
};

/** /me on wide screens until the overview page is built: greeting and shortcuts to the sections. */
const AccountHome = () => {
  const { user } = useAuth();
  const shortcuts = ACCOUNT_ITEMS.filter((item) => !item.soon && item.key !== 'overview');
  return (
    <div className="space-y-5">
      <header>
        <h2 className="text-2xl font-bold text-warm-900">{greeting()}, {user?.fullName?.split(' ').slice(-1)[0] || 'bạn'}!</h2>
        <p className="text-sm text-warm-600 mt-1">Quản lý hồ sơ, địa chỉ, đơn hàng và couple của bạn ở cùng một chỗ.</p>
      </header>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
        {shortcuts.map(({ key, label, to, icon: Icon }) => (
          <Link key={key} to={to} className="group flex items-center gap-3 rounded-2xl bg-white border border-warm-200/80 p-4 hover:border-primary-200 hover:shadow-sm transition">
            <span className="w-10 h-10 rounded-xl bg-primary-50 text-primary-600 flex items-center justify-center"><Icon className="w-5 h-5" /></span>
            <span className="flex-1 font-medium text-warm-900">{label}</span>
            <ChevronRight className="w-4 h-4 text-warm-400 group-hover:text-primary-500" />
          </Link>
        ))}
      </div>
    </div>
  );
};

export default AccountHome;
