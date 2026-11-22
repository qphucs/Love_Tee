// Keeps the signed-in session in localStorage so it survives page reloads,
// enforces single active session across all browser tabs, and handles inactivity timeout.

const ACCESS_TOKEN_KEY = 'lovetee_access_token';
const REFRESH_TOKEN_KEY = 'lovetee_refresh_token';
const USER_KEY = 'lovetee_user';
const SESSION_EXPIRY_KEY = 'lovetee_session_expiry';
const LAST_ACTIVITY_KEY = 'lovetee_last_activity';
const SESSION_ID_KEY = 'lovetee_session_id';
const ACTIVE_ACCOUNT_KEY = 'lovetee_active_account';

/** Strict inactivity timeout: 30 minutes of no user interaction */
export const INACTIVITY_TIMEOUT_MS = 30 * 60 * 1000;
/** Default session lifetime: 2 hours */
export const DEFAULT_SESSION_LIFETIME_MS = 2 * 60 * 60 * 1000;

function syncBrowserCookies(token, email) {
  if (typeof document === 'undefined') return;
  try {
    if (token) {
      document.cookie = `lovetee_session=${encodeURIComponent(token)}; Path=/; Max-Age=1800; SameSite=Lax`;
    }
    if (email) {
      document.cookie = `lovetee_active_account=${encodeURIComponent(email)}; Path=/; Max-Age=1800; SameSite=Lax`;
    }
  } catch {
    // Ignore cookie write errors
  }
}

function clearBrowserCookies() {
  if (typeof document === 'undefined') return;
  try {
    document.cookie = 'lovetee_session=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Max-Age=0; SameSite=Lax';
    document.cookie = 'lovetee_active_account=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Max-Age=0; SameSite=Lax';
  } catch {
    // Ignore
  }
}

function safeRead(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeWrite(key, value) {
  try {
    if (value === null || value === undefined) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, String(value));
    }
  } catch {
    // Storage may be unavailable (private mode)
  }
}

// Single active browser session broadcast channel
const channel = typeof window !== 'undefined' && 'BroadcastChannel' in window
  ? new BroadcastChannel('lovetee_browser_auth_sync')
  : null;

export const authStorage = {
  getAccessToken: () => safeRead(ACCESS_TOKEN_KEY) || safeRead('accessToken') || safeRead('access_token'),
  getRefreshToken: () => safeRead(REFRESH_TOKEN_KEY),
  getSessionId: () => safeRead(SESSION_ID_KEY),
  getActiveAccount: () => safeRead(ACTIVE_ACCOUNT_KEY),

  getUser() {
    const raw = safeRead(USER_KEY) || safeRead('user') || safeRead('authUser') || safeRead('auth_user');
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  },

  getSessionExpiry() {
    const raw = safeRead(SESSION_EXPIRY_KEY);
    return raw ? Number(raw) : null;
  },

  getLastActivity() {
    const raw = safeRead(LAST_ACTIVITY_KEY);
    return raw ? Number(raw) : null;
  },

  /** Update last interaction timestamp (mouse, keyboard, touch, scroll) */
  touchActivity() {
    safeWrite(LAST_ACTIVITY_KEY, Date.now());
  },

  /** Returns true if user has been inactive > 15 minutes OR session lifetime has expired */
  isSessionExpired() {
    const token = safeRead(ACCESS_TOKEN_KEY);
    if (!token) return false;

    const now = Date.now();
    const lastActivity = this.getLastActivity();
    if (lastActivity && (now - lastActivity > INACTIVITY_TIMEOUT_MS)) {
      return true;
    }

    const expiry = this.getSessionExpiry();
    if (expiry && now > expiry) {
      return true;
    }

    return false;
  },

  saveSession({ accessToken, refreshToken, user, expiresIn }) {
    const sessionId = `sess_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    const now = Date.now();

    try {
      if (accessToken) {
        safeWrite(ACCESS_TOKEN_KEY, accessToken);
        safeWrite('accessToken', accessToken);
      }
      if (refreshToken) safeWrite(REFRESH_TOKEN_KEY, refreshToken);
      if (user) {
        const serialized = JSON.stringify(user);
        safeWrite(USER_KEY, serialized);
        safeWrite('user', serialized);
        safeWrite('authUser', serialized);
        safeWrite(ACTIVE_ACCOUNT_KEY, user.email || '');
        syncBrowserCookies(accessToken, user.email);
      }
      safeWrite(SESSION_ID_KEY, sessionId);
      if (expiresIn) {
        safeWrite(SESSION_EXPIRY_KEY, now + expiresIn);
      } else {
        safeWrite(SESSION_EXPIRY_KEY, null);
      }
      safeWrite(LAST_ACTIVITY_KEY, now);

      // Enforce 1 active account per browser: notify all other tabs to immediately switch to this account
      if (channel) {
        channel.postMessage({
          type: 'SESSION_LOGIN',
          user,
          sessionId,
          timestamp: now,
        });
      }
    } catch {
      // Storage unavailable fallback
    }
  },

  saveUser(user) {
    try {
      if (user) {
        const serialized = JSON.stringify(user);
        safeWrite(USER_KEY, serialized);
        safeWrite('user', serialized);
        safeWrite('authUser', serialized);
        safeWrite(ACTIVE_ACCOUNT_KEY, user.email || '');
      } else {
        safeWrite(USER_KEY, null);
        safeWrite('user', null);
        safeWrite('authUser', null);
        safeWrite(ACTIVE_ACCOUNT_KEY, null);
      }
    } catch {
      // ignore
    }
  },

  clear(reason = 'manual') {
    try {
      safeWrite(ACCESS_TOKEN_KEY, null);
      safeWrite('accessToken', null);
      safeWrite(REFRESH_TOKEN_KEY, null);
      safeWrite(USER_KEY, null);
      safeWrite('user', null);
      safeWrite('authUser', null);
      safeWrite(ACTIVE_ACCOUNT_KEY, null);
      safeWrite(SESSION_ID_KEY, null);
      safeWrite(SESSION_EXPIRY_KEY, null);
      safeWrite(LAST_ACTIVITY_KEY, null);
      clearBrowserCookies();

      // Notify all other tabs to logout as well
      if (channel) {
        channel.postMessage({
          type: 'SESSION_LOGOUT',
          reason,
          timestamp: Date.now(),
        });
      }
    } catch {
      // ignore
    }
  },

  /** Subscribe to cross-tab session changes */
  subscribeSync(callback) {
    if (!channel) return () => {};
    const handler = (event) => {
      if (event?.data) callback(event.data);
    };
    channel.addEventListener('message', handler);
    return () => channel.removeEventListener('message', handler);
  },
};

/** Fired when token or inactivity expires so the UI can redirect and inform user */
export const AUTH_EXPIRED_EVENT = 'lovetee:auth-expired';

export default authStorage;
