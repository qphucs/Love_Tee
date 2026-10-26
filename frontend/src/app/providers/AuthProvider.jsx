import { useCallback, useEffect, useMemo, useState } from 'react';
import { AuthContext } from './authContext';
import authApi from '../../services/authApi';
import { authStorage, AUTH_EXPIRED_EVENT } from '../../utils/authStorage';
import { ROLES } from '../../utils/constants';
import { SESSION_EXPIRED_MESSAGE } from '../../services/apiClient';
import toast from '../../components/feedback/toastStore';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => (authStorage.getAccessToken() ? authStorage.getUser() : null));
  // true while the stored token is being re-checked against GET /me on first load
  const [initializing, setInitializing] = useState(() => Boolean(authStorage.getAccessToken()));

  const applySession = useCallback((session) => {
    authStorage.saveSession(session);
    setUser(session.user);
    return session.user;
  }, []);

  const logout = useCallback(() => {
    authStorage.clear();
    setUser(null);
    // Tokens are stateless; telling the backend is informational only.
    authApi.logout().catch(() => {});
  }, []);

  // Re-validate a stored session once (account may have been blocked or the token expired).
  useEffect(() => {
    if (!authStorage.getAccessToken()) return;
    let cancelled = false;
    authApi
      .getMe()
      .then((me) => {
        if (cancelled) return;
        authStorage.saveUser(me);
        setUser(me);
      })
      .catch((err) => {
        if (cancelled) return;
        // only a refused token ends the session; with the server down or failing (status 0 / 5xx) the user stays
        // signed in and each page shows its own error with "Thử lại"
        if (err?.status === 401 || err?.status === 403) {
          authStorage.clear();
          setUser(null);
        }
      })
      .finally(() => {
        if (!cancelled) setInitializing(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // apiClient fires this event on any 401 so the UI drops the expired session.
  useEffect(() => {
    const handleExpired = () => {
      toast.error(SESSION_EXPIRED_MESSAGE);
      setUser(null);
    };
    window.addEventListener(AUTH_EXPIRED_EVENT, handleExpired);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, handleExpired);
  }, []);

  const login = useCallback(
    async (email, password) => applySession(await authApi.login(email, password)),
    [applySession]
  );

  const register = useCallback(
    async (payload) => applySession(await authApi.register(payload)),
    [applySession]
  );

  const refreshUser = useCallback(async () => {
    const me = await authApi.getMe();
    authStorage.saveUser(me);
    setUser(me);
    return me;
  }, []);

  const value = useMemo(
    () => ({
      user,
      initializing,
      isAuthenticated: Boolean(user),
      isCustomer: user?.role === ROLES.CUSTOMER,
      // shopping (cart, orders, vouchers, Love Day): customers and the admin, who also has a customer profile
      canShop: user?.role === ROLES.CUSTOMER || user?.role === ROLES.ADMIN,
      isStaff: user?.role === ROLES.STAFF,
      isAdmin: user?.role === ROLES.ADMIN,
      login,
      register,
      logout,
      refreshUser,
    }),
    [user, initializing, login, register, logout, refreshUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export default AuthProvider;
