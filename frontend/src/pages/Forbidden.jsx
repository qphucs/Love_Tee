import { Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import useAuth from '../hooks/useAuth';

const Forbidden = ({ message }) => {
  const { isAdmin, isStaff, isCustomer } = useAuth();

  return (
    <div className="min-h-[60vh] flex items-center justify-center px-4 py-16">
      <div className="text-center max-w-md bg-white rounded-3xl border border-gray-100 shadow-sm p-10">
        <div className="w-16 h-16 mx-auto mb-5 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center">
          <ShieldAlert className="w-8 h-8" />
        </div>
        <h1 className="text-2xl font-bold text-gray-900 mb-2">Bạn không có quyền truy cập</h1>
        <p className="text-gray-500 text-sm mb-8">
          {message || 'Tài khoản của bạn không được phép mở trang này.'}
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Link to="/" className="btn-secondary">Về trang chủ</Link>
          {isAdmin && <Link to="/admin" className="btn-primary">Vào trang quản trị</Link>}
          {isStaff && <Link to="/staff/pos" className="btn-primary">Vào khu bán hàng</Link>}
          {isCustomer && <Link to="/products" className="btn-primary">Tiếp tục mua sắm</Link>}
        </div>
      </div>
    </div>
  );
};

export default Forbidden;
