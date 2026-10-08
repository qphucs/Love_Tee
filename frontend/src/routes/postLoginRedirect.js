import { safeRedirectPath } from './routePaths';
import { getHomePathByRole, ROLES } from '../utils/constants';

/** Pages an account of this role may be sent back to after signing in. */
const allowedFor = (role, path) => {
  if (role === ROLES.ADMIN) return path.startsWith('/admin') || path.startsWith('/staff');
  if (role === ROLES.STAFF) return path.startsWith('/staff');
  return !path.startsWith('/admin') && !path.startsWith('/staff');
};

/**
 * Where to go after login/register: the requested page when it belongs to the account's area, otherwise the home
 * of the role (customer "/", staff "/staff/pos", admin "/admin").
 */
export function postLoginRedirect(user, requestedPath) {
  const redirect = safeRedirectPath(requestedPath);
  return redirect && allowedFor(user?.role, redirect) ? redirect : getHomePathByRole(user?.role);
}
