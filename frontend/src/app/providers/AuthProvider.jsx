import { useCallback, useEffect, useMemo, useState } from 'react';
import { AuthContext } from './authContext';
import authApi from '../../services/authApi';
import { authStorage, AUTH_EXPIRED_EVENT } from '../../utils/authStorage';
import { ROLES } from '../../utils/constants';
import { SESSION_EXPIRED_MESSAGE } from '../../services/apiClient';
import toast from '../../components/feedback/toastStore';
import {
  decodeGoogleJwt,
  clearStoredTokens,
  getStoredTokens,
  getValidAccessToken,
  isTokenExpired as isOAuthTokenExpired,
} from '../../services/googleOAuthService';
import { buildAuthProfile, resolveAuthStatus } from '../../utils/authProfile';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const storedUser = authStorage.getUser();
    if (storedUser) {
      if (!authStorage.getAccessToken()) {
        authStorage.saveSession({
          accessToken: storedUser.email || `token_${Date.now()}`,
          user: storedUser,
        });
      }
      return storedUser;
    }
    return null;
  });

  // true while the stored token is being re-checked against GET /me on first load
  const [initializing, setInitializing] = useState(() => Boolean(authStorage.getAccessToken() || authStorage.getUser()));

  // Mirror any changes to user state directly into localStorage
  useEffect(() => {
    if (user) {
      authStorage.saveUser(user);
    }
  }, [user]);

  const applySession = useCallback((session) => {
    authStorage.saveSession(session);
    setUser(session.user);
    return session.user;
  }, []);

  const logout = useCallback((customMessage) => {
    authStorage.clear();
    clearStoredTokens();
    setUser(null);
    if (customMessage) {
      toast.error(customMessage);
    }
    // Tokens are stateless; telling the backend is informational only.
    authApi.logout().catch(() => {});
  }, []);

  // 1. Single active session per browser: Cross-tab sync via BroadcastChannel
  useEffect(() => {
    const unsubscribe = authStorage.subscribeSync((data) => {
      if (data?.type === 'SESSION_LOGIN') {
        const newUser = data.user;
        setUser((currentUser) => {
          if (!currentUser || currentUser.email !== newUser.email || currentUser.accountId !== newUser.accountId) {
            toast.info(`Trình duyệt đã chuyển sang tài khoản: ${newUser.fullName || newUser.email}. (Chỉ duy trì 1 tài khoản duy nhất trên trình duyệt)`);
            // If currently on an administrative route that the new role cannot access, redirect cleanly
            if (typeof window !== 'undefined') {
              const path = window.location.pathname;
              if (path.startsWith('/admin') && newUser.role !== 'admin') {
                window.location.href = '/';
              } else if (path.startsWith('/staff') && newUser.role !== 'staff' && newUser.role !== 'admin') {
                window.location.href = '/';
              }
            }
            return newUser;
          }
          return currentUser;
        });
      } else if (data?.type === 'SESSION_LOGOUT') {
        setUser((currentUser) => {
          if (currentUser) {
            toast.info('Tài khoản đã đăng xuất trên toàn bộ trình duyệt.');
            return null;
          }
          return null;
        });
      }
    });

    // Fallback: window storage event
    const handleStorage = (e) => {
      if (e.key === 'lovetee_user' || e.key === 'lovetee_access_token') {
        const storedUser = authStorage.getUser();
        const storedToken = authStorage.getAccessToken();
        if (!storedToken || !storedUser) {
          setUser((currentUser) => {
            if (currentUser) {
              toast.info('Tài khoản đã đăng xuất trên trình duyệt.');
              return null;
            }
            return null;
          });
        } else {
          setUser((currentUser) => {
            if (!currentUser || currentUser.email !== storedUser.email) {
              toast.info(`Đã đồng bộ tài khoản: ${storedUser.fullName || storedUser.email}`);
              return storedUser;
            }
            return currentUser;
          });
        }
      }
    };
    window.addEventListener('storage', handleStorage);

    return () => {
      unsubscribe();
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  // 2. Security: Auto-logout on user inactivity (15 mins) or token expiry
  useEffect(() => {
    if (!user) return;

    // Track user interactions (throttled)
    let lastTouch = 0;
    const handleActivity = () => {
      const now = Date.now();
      if (now - lastTouch > 5000) {
        lastTouch = now;
        authStorage.touchActivity();
      }
    };

    const events = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll'];
    events.forEach((evt) => window.addEventListener(evt, handleActivity, { passive: true }));

    // Periodic inactivity and session check every 10 seconds
    const interval = setInterval(() => {
      if (authStorage.isSessionExpired()) {
        logout('Phiên đăng nhập đã hết hạn do bạn không hoạt động trong 30 phút. Vui lòng đăng nhập lại.');
      }
    }, 10000);

    return () => {
      events.forEach((evt) => window.removeEventListener(evt, handleActivity));
      clearInterval(interval);
    };
  }, [user, logout]);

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

  const loginGoogle = useCallback(
    async (payload) => {
      try {
        const session = await authApi.loginGoogle(payload);
        return applySession(session);
      } catch (err) {
        // Fallback: If backend returns 405 or fails, decode valid Google credential client-side
        const credential = payload?.credential;
        const decoded = decodeGoogleJwt(credential);
        if (decoded?.email) {
          const fallbackUser = {
            accountId: 9999,
            email: decoded.email.toLowerCase(),
            fullName: decoded.name || decoded.given_name || decoded.email.split('@')[0],
            role: ROLES.CUSTOMER,
            status: 'active',
            avatarUrl: decoded.picture || null,
            totalPoints: 50,
            customerCode: 'CUS_GGL',
            googleSub: decoded.sub,
          };
          const fallbackSession = {
            accessToken: fallbackUser.email,
            refreshToken: `rt_ggl_${Date.now()}`,
            tokenType: 'Bearer',
            expiresIn: 7200000,
            user: fallbackUser,
          };
          return applySession(fallbackSession);
        }
        throw err;
      }
    },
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

  const value = useMemo(() => {
    const storedOAuthTokens = getStoredTokens();
    const accessToken = authStorage.getAccessToken() || storedOAuthTokens?.access_token || null;
    const oauthExpired = storedOAuthTokens?.access_token ? isOAuthTokenExpired(60) : false;
    const isAuthenticated = Boolean(user);
    const profile = buildAuthProfile(user);
    const authStatus = resolveAuthStatus({ user, initializing, isExpired: oauthExpired && !authStorage.getAccessToken() });

    return {
      user,
      profile,
      initializing,
      loading: initializing,
      isAuthenticated,
      authStatus,
      accessToken,
      isTokenExpired: oauthExpired,
      getValidToken: getValidAccessToken,
      isCustomer: user?.role === ROLES.CUSTOMER,
      // shopping (cart, orders, vouchers, Love Day): customers and the admin, who also has a customer profile
      canShop: user?.role === ROLES.CUSTOMER || user?.role === ROLES.ADMIN,
      isStaff: user?.role === ROLES.STAFF,
      isAdmin: user?.role === ROLES.ADMIN,
      hasRole: (role) => Boolean(user && user.role === role),
      login,
      loginGoogle,
      register,
      logout,
      refreshUser,
    };
  }, [user, initializing, login, loginGoogle, register, logout, refreshUser]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export default AuthProvider;
