import { Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import useAuth from '../hooks/useAuth';

const Forbidden = ({ message }) => {
  const { isAdmin, isStaff, isCustomer } = useAuth();

  return (
    <div className="container-page flex min-h-[60vh] items-center py-20">
      <div className="flex max-w-xl flex-col gap-5">
        <span className="eyebrow text-primary-600"><ShieldAlert className="hidden" aria-hidden="true" />Lỗi 403</span>
        <p className="font-display text-[120px] font-bold leading-none text-primary-600 sm:text-[160px]">403</p>
        <h1 className="font-display text-3xl font-semibold uppercase text-ink">Bạn không có quyền truy cập</h1>
        <p className="text-sm text-warm-500">
          {message || 'Tài khoản của bạn không được phép mở trang này.'}
        </p>
        <div className="flex flex-col gap-3 sm:flex-row">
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
