// Keeps the signed-in session in localStorage so it survives page reloads,
// enforces single active session across all browser tabs, and handles inactivity timeout.

const ACCESS_TOKEN_KEY = 'lovetee_access_token';
const REFRESH_TOKEN_KEY = 'lovetee_refresh_token';
const USER_KEY = 'lovetee_user';
const LAST_ACTIVITY_KEY = 'lovetee_last_activity';

/** Default inactivity timeout: 20 minutes of no user interaction */
export const INACTIVITY_TIMEOUT_MS = 20 * 60 * 1000;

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

  getLastActivity() {
    const raw = safeRead(LAST_ACTIVITY_KEY);
    return raw ? Number(raw) : null;
  },

  /** Update last interaction timestamp (mouse, keyboard, touch, scroll) */
  touchActivity() {
    safeWrite(LAST_ACTIVITY_KEY, Date.now());
  },

  /**
   * True when the signed-in user did nothing for INACTIVITY_TIMEOUT_MS. The lifetime of the session itself is the one of
   * the tokens (the access token is renewed with the refresh token), so it is not limited here.
   */
  isSessionExpired() {
    if (!safeRead(ACCESS_TOKEN_KEY)) return false;
    const lastActivity = this.getLastActivity();
    return Boolean(lastActivity && Date.now() - lastActivity > INACTIVITY_TIMEOUT_MS);
  },

  saveSession({ accessToken, refreshToken, user }) {
    const now = Date.now();

    try {
      if (accessToken) safeWrite(ACCESS_TOKEN_KEY, accessToken);
      if (refreshToken) safeWrite(REFRESH_TOKEN_KEY, refreshToken);
      if (user) safeWrite(USER_KEY, JSON.stringify(user));
      safeWrite(LAST_ACTIVITY_KEY, now);

      // Notify all other tabs in this browser to immediately switch/sync to this account
      if (channel) {
        channel.postMessage({
          type: 'SESSION_LOGIN',
          user,
          timestamp: now,
        });
      }
    } catch {
      // Storage unavailable fallback
    }
  },

  saveUser(user) {
    try {
      if (user) safeWrite(USER_KEY, JSON.stringify(user));
    } catch {
      // ignore
    }
  },

  clear(reason = 'manual') {
    try {
      safeWrite(ACCESS_TOKEN_KEY, null);
      safeWrite(REFRESH_TOKEN_KEY, null);
      safeWrite(USER_KEY, null);
      safeWrite(LAST_ACTIVITY_KEY, null);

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
