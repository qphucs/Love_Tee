/**
 * Google OAuth helper utilities for decoding JWT credentials,
 * storing OAuth tokens in localStorage, and validating token expiry.
 */

const GOOGLE_TOKENS_STORAGE_KEY = 'lovetee_google_oauth_tokens';

/**
 * Decodes a Google JWT credential (ID Token) safely in the browser.
 *
 * @param {string} token
 * @returns {object|null}
 */
export function decodeGoogleJwt(token) {
  if (!token || typeof token !== 'string') return null;
  try {
    const parts = token.split('.');
    if (parts.length < 2) return null;
    const base64Url = parts[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    return JSON.parse(jsonPayload);
  } catch {
    return null;
  }
}

/**
 * Retrieves stored Google OAuth tokens from localStorage.
 *
 * @returns {object|null}
 */
export function getStoredTokens() {
  try {
    const raw = localStorage.getItem(GOOGLE_TOKENS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/**
 * Stores Google OAuth tokens in localStorage.
 *
 * @param {object|null} tokens
 */
export function setStoredTokens(tokens) {
  try {
    if (!tokens) {
      localStorage.removeItem(GOOGLE_TOKENS_STORAGE_KEY);
    } else {
      localStorage.setItem(GOOGLE_TOKENS_STORAGE_KEY, JSON.stringify(tokens));
    }
  } catch {
    // Storage unavailable
  }
}

/**
 * Clears stored Google OAuth tokens from localStorage.
 */
export function clearStoredTokens() {
  try {
    localStorage.removeItem(GOOGLE_TOKENS_STORAGE_KEY);
  } catch {
    // Storage unavailable
  }
}

/**
 * Checks if stored Google OAuth token is expired.
 *
 * @param {number} [skewSeconds=60]
 * @returns {boolean}
 */
export function isTokenExpired(skewSeconds = 60) {
  const tokens = getStoredTokens();
  if (!tokens || !tokens.expires_at) return true;
  return Date.now() >= (tokens.expires_at - skewSeconds * 1000);
}

/**
 * Gets a valid access token or null if expired or missing.
 *
 * @returns {Promise<string|null>}
 */
export async function getValidAccessToken() {
  const tokens = getStoredTokens();
  if (!tokens || !tokens.access_token) return null;
  if (isTokenExpired(60)) {
    return null;
  }
  return tokens.access_token;
}

export default {
  decodeGoogleJwt,
  getStoredTokens,
  setStoredTokens,
  clearStoredTokens,
  isTokenExpired,
  getValidAccessToken,
};
