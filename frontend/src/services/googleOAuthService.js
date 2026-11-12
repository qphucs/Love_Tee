/**
 * Google OAuth 2.0 Service for LoveTee
 * Handles the complete 3-legged OAuth 2.0 flow:
 * Step 1: Authorization Code Request (getAuthUrl / GIS Code client)
 * Step 2: HTTP POST exchange of authorization code for Access & Refresh tokens
 * Step 3: Automatic expiration check (expires_in) and HTTP POST token refresh
 * Step 4: Token persistence & user profile fetching
 */

import firebaseConfig from '../firebase-applet-config.json';

export const GOOGLE_OAUTH_STORAGE_KEY = 'lovetee_google_oauth_tokens';
export const GOOGLE_USER_PROFILE_KEY = 'lovetee_google_oauth_user';

export const DEFAULT_CLIENT_ID =
  firebaseConfig?.oAuthClientId ||
  '60648280071-5acpoiki7bu27bp216rpqenmqv6qj9p0.apps.googleusercontent.com';

export function getClientId() {
  if (typeof import.meta !== 'undefined' && import.meta.env?.VITE_GOOGLE_CLIENT_ID) {
    return import.meta.env.VITE_GOOGLE_CLIENT_ID.trim();
  }
  return DEFAULT_CLIENT_ID;
}

/**
 * Step 1: Generate the Google OAuth 2.0 Authorization URL
 */
export function getAuthUrl({
  clientId = getClientId(),
  redirectUri = typeof window !== 'undefined' ? `${window.location.origin}/login` : 'http://localhost:3000/login',
  scope = 'openid email profile',
  accessType = 'offline',
  prompt = 'consent',
  state = '',
} = {}) {
  const base = 'https://accounts.google.com/o/oauth2/auth';
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope,
    access_type: accessType,
    prompt,
    ...(state ? { state } : {}),
  });
  return `${base}?${params.toString()}`;
}

/**
 * Persists OAuth tokens into localStorage with expiration calculation
 */
export function saveStoredTokens(tokenData) {
  if (!tokenData || typeof window === 'undefined') return null;

  const expiresInSeconds = Number(tokenData.expires_in) || 3600;
  const tokensToSave = {
    access_token: tokenData.access_token,
    refresh_token: tokenData.refresh_token || getStoredTokens()?.refresh_token || null,
    token_type: tokenData.token_type || 'Bearer',
    expires_in: expiresInSeconds,
    // Calculate exact timestamp when token will expire
    expires_at: Date.now() + expiresInSeconds * 1000,
    saved_at: Date.now(),
    scope: tokenData.scope || 'openid email profile',
  };

  try {
    localStorage.setItem(GOOGLE_OAUTH_STORAGE_KEY, JSON.stringify(tokensToSave));
  } catch (err) {
    console.warn('[GoogleOAuthService] Unable to save tokens to localStorage:', err);
  }
  return tokensToSave;
}

/**
 * Retrieves persisted tokens from localStorage
 */
export function getStoredTokens() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(GOOGLE_OAUTH_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/**
 * Clears stored OAuth tokens
 */
export function clearStoredTokens() {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(GOOGLE_OAUTH_STORAGE_KEY);
    localStorage.removeItem(GOOGLE_USER_PROFILE_KEY);
  } catch {
    // Ignore storage errors
  }
}

/**
 * Step 2: Exchange Authorization Code for AccessToken and RefreshToken
 * MUST be sent as HTTP POST with grant_type=authorization_code
 */
export async function exchangeCodeForTokens({
  code,
  clientId = getClientId(),
  clientSecret = '',
  redirectUri = typeof window !== 'undefined' ? `${window.location.origin}/login` : 'http://localhost:3000/login',
}) {
  if (!code) throw new Error('Mã Authorization Code không được để trống.');

  // Send HTTP POST via backend API proxy to ensure safe communication and no CORS blocking
  const response = await fetch('/api/v2/auth/google/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    }),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.message || `Đổi mã xác thực thất bại (HTTP ${response.status})`);
  }

  const tokenData = await response.json();
  return saveStoredTokens(tokenData);
}

/**
 * Step 3: Use RefreshToken to get a fresh AccessToken
 * MUST be sent as HTTP POST with grant_type=refresh_token
 */
export async function refreshAccessToken(refreshTokenInput) {
  const stored = getStoredTokens();
  const refreshToken = refreshTokenInput || stored?.refresh_token;

  if (!refreshToken) {
    throw new Error('Không có refresh_token để làm mới access_token.');
  }

  const response = await fetch('/api/v2/auth/google/refresh', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      refresh_token: refreshToken,
      client_id: getClientId(),
      grant_type: 'refresh_token',
    }),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.message || `Làm mới token thất bại (HTTP ${response.status})`);
  }

  const freshData = await response.json();
  return saveStoredTokens({
    ...freshData,
    refresh_token: refreshToken, // Preserves the existing refresh_token
  });
}

/**
 * Automatically checks if an access token is expired using the expires_in / expires_at field
 * @param {number} bufferSeconds - Safety window in seconds before actual expiry (default 60s)
 */
export function isTokenExpired(bufferSeconds = 60) {
  const tokens = getStoredTokens();
  if (!tokens || !tokens.access_token) return true;
  if (!tokens.expires_at) return false;

  const now = Date.now();
  const expiryWithBuffer = tokens.expires_at - bufferSeconds * 1000;
  return now >= expiryWithBuffer;
}

/**
 * Automatically checks expiration and triggers token refresh when necessary
 * Returns a valid, fresh access token or null if unauthenticated
 */
export async function getValidAccessToken() {
  const tokens = getStoredTokens();
  if (!tokens || !tokens.access_token) return null;

  // If not expired, return current token immediately
  if (!isTokenExpired(60)) {
    return tokens.access_token;
  }

  // Token is expired or about to expire: trigger refresh flow if refresh_token exists
  if (tokens.refresh_token) {
    try {
      const refreshed = await refreshAccessToken(tokens.refresh_token);
      return refreshed?.access_token || null;
    } catch (err) {
      console.warn('[GoogleOAuthService] Auto-refresh failed:', err);
      return null;
    }
  }

  return null;
}

/**
 * Fetches user profile (name, email, picture) using the access token
 * Queries https://www.googleapis.com/oauth2/v3/userinfo
 */
export async function fetchUserProfile(customAccessToken) {
  const token = customAccessToken || (await getValidAccessToken());
  if (!token) {
    throw new Error('Chưa có Access Token hợp lệ để lấy thông tin tài khoản Google.');
  }

  // If token is a Google JWT (ID Token), decode it directly for instant profile extraction
  if (typeof token === 'string' && token.split('.').length === 3) {
    const decoded = decodeGoogleJwt(token);
    if (decoded?.email) {
      const profile = {
        sub: decoded.sub,
        name: decoded.name || decoded.given_name || decoded.email.split('@')[0],
        email: decoded.email,
        picture: decoded.picture || null,
        email_verified: decoded.email_verified,
        locale: decoded.locale || 'vi',
      };
      if (typeof window !== 'undefined') {
        localStorage.setItem(GOOGLE_USER_PROFILE_KEY, JSON.stringify(profile));
      }
      return profile;
    }
  }

  try {
    const response = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (response.ok) {
      const profile = await response.json();
      if (typeof window !== 'undefined') {
        localStorage.setItem(GOOGLE_USER_PROFILE_KEY, JSON.stringify(profile));
      }
      return profile;
    }
  } catch (err) {
    console.warn('[GoogleOAuthService] UserInfo fetch direct error, trying fallback:', err);
  }

  // Fallback to cached profile if available
  if (typeof window !== 'undefined') {
    const cached = localStorage.getItem(GOOGLE_USER_PROFILE_KEY);
    if (cached) return JSON.parse(cached);
  }

  throw new Error('Không thể tải thông tin hồ sơ người dùng từ Google.');
}

/**
 * Decodes a Google JWT Token (ID token) safely with UTF-8 character support
 */
export function decodeGoogleJwt(jwt) {
  if (!jwt || typeof jwt !== 'string') return null;
  try {
    const parts = jwt.split('.');
    if (parts.length < 2) return null;
    const base64Url = parts[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonStr = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    return JSON.parse(jsonStr);
  } catch (err) {
    console.warn('[GoogleOAuthService] JWT decode error:', err);
    return null;
  }
}

export const googleOAuthService = {
  getClientId,
  getAuthUrl,
  exchangeCodeForTokens,
  refreshAccessToken,
  isTokenExpired,
  getValidAccessToken,
  fetchUserProfile,
  decodeGoogleJwt,
  getStoredTokens,
  saveStoredTokens,
  clearStoredTokens,
};

export default googleOAuthService;
