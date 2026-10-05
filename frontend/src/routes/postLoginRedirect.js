import { safeRedirectPath } from './routePaths';

/**
 * Where to go after login/register:
 *  - admin-area accounts: the requested /admin page, otherwise the dashboard
 *  - customers: the page they were on (never /admin), otherwise the home page
 */
export function postLoginRedirect(user, requestedPath) {
  const redirect = safeRedirectPath(requestedPath);
  if (user?.adminArea) {
    return redirect && redirect.startsWith('/admin') ? redirect : '/admin';
  }
  return redirect && !redirect.startsWith('/admin') ? redirect : '/';
}
