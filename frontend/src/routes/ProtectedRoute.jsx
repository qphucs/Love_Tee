import { Navigate, Outlet, useLocation } from 'react-router-dom';
import useAuth from '../hooks/useAuth';
import Loading from '../components/shared/Loading';
import Forbidden from '../pages/Forbidden';
import { loginPathFor } from './routePaths';

/**
 * Customer-only pages (cart, checkout, my orders).
 * Guests are sent to login; admin-area accounts get the "no permission" page.
 */
const ProtectedRoute = ({ children }) => {
  const { initializing, isAuthenticated, isCustomer } = useAuth();
  const location = useLocation();

  if (initializing) return <Loading text="Đang kiểm tra đăng nhập..." />;
  if (!isAuthenticated) return <Navigate to={loginPathFor(location)} replace />;
  if (!isCustomer) {
    return <Forbidden message="Trang này dành cho tài khoản khách hàng. Tài khoản quản trị không thể mua hàng." />;
  }

  return children || <Outlet />;
};

export default ProtectedRoute;
