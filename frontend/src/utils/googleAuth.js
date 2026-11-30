const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const DEFAULT_GOOGLE_ACCOUNTS = [
  {
    id: 'google_demo_user_1',
    email: 'google.user@lovetee.vn',
    name: 'Google User (LoveTee)',
    picture: null,
  },
  {
    id: 'google_demo_user_2',
    email: 'minhthu.genz@gmail.com',
    name: 'Minh Thư Nguyễn',
    picture: null,
  },
];

export function getGoogleClientId() {
  try {
    return (typeof import.meta !== 'undefined' && import.meta.env?.VITE_GOOGLE_CLIENT_ID) || '';
  } catch {
    return '';
  }
}

export function isValidGoogleEmail(email) {
  return EMAIL_PATTERN.test(String(email || '').trim());
}

function toBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 = typeof btoa === 'function'
    ? btoa(binary)
    : Buffer.from(bytes).toString('base64');
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(segment) {
  const normalized = String(segment || '').replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), '=');
  if (typeof atob === 'function') {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  }
  return Buffer.from(padded, 'base64').toString('utf8');
}

export function decodeJwtPayload(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const json = fromBase64Url(parts[1]);
    const parsed = JSON.parse(json);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function createGoogleCredentialPayload({ email, name, sub, picture = null }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!isValidGoogleEmail(cleanEmail)) {
    throw new Error('Email Google không hợp lệ');
  }
  const cleanName = String(name || '').trim() || cleanEmail.split('@')[0];
  const nowSec = Math.floor(Date.now() / 1000);
  const header = toBase64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = toBase64Url(
    JSON.stringify({
      sub: sub || `g_${cleanEmail.replace(/[^a-z0-9]/gi, '_')}`,
      email: cleanEmail,
      email_verified: true,
      name: cleanName,
      picture,
      iat: nowSec,
      exp: nowSec + 3600,
    }),
  );
  return `${header}.${payload}.lovetee_google_sig`;
}
