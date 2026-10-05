import { Navigate, Outlet, useLocation } from 'react-router-dom';
import useAuth from '../hooks/useAuth';
import Loading from '../components/shared/Loading';
import Forbidden from '../pages/Forbidden';
import { ADMIN_AREA_ROLES } from '../utils/constants';
import { loginPathFor } from './routePaths';

/**
 * Admin area guard. `roles` narrows access further (e.g. staff management is ADMIN only).
 * Guests are sent to login; signed-in accounts without the role see the "no permission" page.
 */
const AdminRoute = ({ roles = ADMIN_AREA_ROLES, children }) => {
  const { initializing, isAuthenticated, user } = useAuth();
  const location = useLocation();

  if (initializing) return <Loading text="Đang kiểm tra quyền truy cập..." />;
  if (!isAuthenticated) return <Navigate to={loginPathFor(location)} replace />;
  if (!roles.includes(user?.role)) return <Forbidden />;

  return children || <Outlet />;
};

export default AdminRoute;
