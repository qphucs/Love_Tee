import { Navigate, Outlet, useLocation } from 'react-router-dom';
import useAuth from '../hooks/useAuth';
import Loading from '../components/shared/Loading';
import { getHomePathByRole } from '../utils/constants';
import { loginPathFor } from './routePaths';

export const ACCESS_DENIED_MESSAGE = 'Bạn không có quyền truy cập trang này.';

/**
 * The one route guard of the app. Signed-in accounts whose role is not in `roles` are sent to the home page of their
 * own role (customer → "/" with a notice, staff → "/staff/pos", admin → "/admin"). Guests go to the login page,
 * unless `allowGuest` (public shop pages). Display only: the backend checks every API call again.
 */
const RequireRole = ({ roles, allowGuest = false, children }) => {
  const { initializing, isAuthenticated, user } = useAuth();
  const location = useLocation();

  if (initializing) return <Loading text="Đang kiểm tra quyền truy cập..." />;
  if (!isAuthenticated) {
    return allowGuest ? children || <Outlet /> : <Navigate to={loginPathFor(location)} replace />;
  }
  if (!roles.includes(user?.role)) {
    return <Navigate to={getHomePathByRole(user?.role)} replace state={{ accessDenied: ACCESS_DENIED_MESSAGE }} />;
  }
  return children || <Outlet />;
};

export default RequireRole;
