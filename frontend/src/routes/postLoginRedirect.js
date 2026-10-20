import { safeRedirectPath } from './routePaths';
import { getHomePathByRole, ROLES } from '../utils/constants';
import desktop from '../services/desktop';

/** Pages an account of this role may be sent back to after signing in. */
const allowedFor = (role, path) => {
  if (role === ROLES.ADMIN) return true; // the admin uses every area: administration, counter and shop
  if (role === ROLES.STAFF) return path.startsWith('/staff');
  return !path.startsWith('/admin') && !path.startsWith('/staff');
};

/**
 * Where to go after login/register: the requested page when it belongs to the account's area, otherwise the home
 * of the role (customer "/", staff "/staff/pos", admin "/admin").
 */
export function postLoginRedirect(user, requestedPath) {
  const redirect = safeRedirectPath(requestedPath);
  // the LoveTee POS app (desktop-pos) is the counter: staff and admin both land on /staff/pos
  if (desktop.available && (user?.role === ROLES.STAFF || user?.role === ROLES.ADMIN)) {
    return redirect && redirect.startsWith('/staff') ? redirect : '/staff/pos';
  }
  return redirect && allowedFor(user?.role, redirect) ? redirect : getHomePathByRole(user?.role);
}
