/**
 * Pure helpers to derive a normalized user profile and authentication status
 * from LoveTee session data and Google OAuth profile/tokens.
 */

export function buildAuthProfile(user, googleProfile = null) {
  if (!user && !googleProfile) return null;

  const email = (user?.email || googleProfile?.email || '').trim();
  const name =
    user?.fullName ||
    user?.name ||
    googleProfile?.name ||
    googleProfile?.given_name ||
    (email ? email.split('@')[0] : '');
  const photo = user?.avatarUrl || user?.picture || googleProfile?.picture || null;
  const googleSub = user?.googleSub || googleProfile?.sub || null;
  const provider =
    user?.provider ||
    (googleSub || email.toLowerCase().endsWith('@gmail.com') || photo?.includes('googleusercontent.com')
      ? 'google'
      : 'local');

  return {
    accountId: user?.accountId ?? null,
    customerId: user?.customerId ?? null,
    customerCode: user?.customerCode ?? null,
    loveId: user?.loveId ?? null,
    name,
    fullName: name,
    email,
    photo,
    avatarUrl: photo,
    role: user?.role || 'customer',
    status: user?.status || 'active',
    phone: user?.phone || '',
    totalPoints: Number(user?.totalPoints ?? 0),
    googleSub,
    provider,
  };
}

export function resolveAuthStatus({ user, initializing = false, isExpired = false } = {}) {
  if (initializing) return 'loading';
  if (!user) return 'unauthenticated';
  if (isExpired) return 'expired';
  return 'authenticated';
}
