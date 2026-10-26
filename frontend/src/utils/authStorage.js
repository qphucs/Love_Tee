// Keeps the signed-in session in localStorage so it survives page reloads.
const ACCESS_TOKEN_KEY = 'lovetee_access_token';
const REFRESH_TOKEN_KEY = 'lovetee_refresh_token';
const USER_KEY = 'lovetee_user';

function safeRead(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export const authStorage = {
  getAccessToken: () => safeRead(ACCESS_TOKEN_KEY),
  getRefreshToken: () => safeRead(REFRESH_TOKEN_KEY),

  getUser() {
    const raw = safeRead(USER_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  },

  saveSession({ accessToken, refreshToken, user }) {
    try {
      if (accessToken) localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
      if (refreshToken) localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
      if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
    } catch {
      // Storage may be unavailable (private mode); the session then lasts for this page only.
    }
  },

  saveUser(user) {
    try {
      localStorage.setItem(USER_KEY, JSON.stringify(user));
    } catch {
      // ignore
    }
  },

  clear() {
    try {
      localStorage.removeItem(ACCESS_TOKEN_KEY);
      localStorage.removeItem(REFRESH_TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
    } catch {
      // ignore
    }
  },
};

/** Fired when the backend answers 401 so the app can drop the stale session. */
export const AUTH_EXPIRED_EVENT = 'lovetee:auth-expired';

export default authStorage;
