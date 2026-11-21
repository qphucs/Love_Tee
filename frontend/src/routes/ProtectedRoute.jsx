import { Navigate, Outlet, useLocation } from 'react-router-dom';
import useAuth from '../hooks/useAuth';
import Loading from '../components/shared/Loading';
import Forbidden from '../pages/Forbidden';
import { loginPathFor } from './routePaths';

/**
 * Shopping pages (cart, checkout, my orders...): customers and the admin (who also has a customer profile).
 * Guests are sent to login; staff never reach them (the shop layout sends them to /staff/pos).
 */
const ProtectedRoute = ({ children }) => {
  const { initializing, isAuthenticated, canShop } = useAuth();
  const location = useLocation();

  if (initializing) return <Loading text="Đang kiểm tra đăng nhập..." />;
  if (!isAuthenticated) return <Navigate to={loginPathFor(location)} replace />;
  if (!canShop) {
    return <Forbidden message="Trang này dành cho tài khoản mua hàng." />;
  }

  return children || <Outlet />;
};

export default ProtectedRoute;
