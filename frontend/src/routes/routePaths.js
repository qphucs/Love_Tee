/** Builds "/login?redirect=<current page>" so the user comes back after signing in. */
export const loginPathFor = (location) =>
  `/login?redirect=${encodeURIComponent(`${location.pathname}${location.search}`)}`;

/**
 * Only same-site relative paths are accepted as redirect targets after login,
 * so a crafted link cannot send the user to another website.
 */
export const safeRedirectPath = (value) => {
  if (!value || typeof value !== 'string') return null;
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return null;
  return value;
};
