import { useContext, useMemo } from 'react';
import { AuthContext } from '../app/providers/authContext';
import { buildAuthProfile, resolveAuthStatus } from '../utils/authProfile';


/**
 * Custom `useAuth` hook providing easy access to the authenticated user's profile,
 * authentication status, role flags, and auth actions across components.
 */
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside <AuthProvider>');
  }

  return useMemo(() => {
    const profile = context.profile ?? buildAuthProfile(context.user);
    const authStatus =
      context.authStatus ??
      resolveAuthStatus({
        user: context.user,
        initializing: context.initializing,
        isExpired: context.isTokenExpired,
      });

    return {
      ...context,
      profile,
      authStatus,
      loading: context.loading ?? context.initializing,
      isAuthenticated: Boolean(context.isAuthenticated ?? context.user),
      hasRole: context.hasRole ?? ((role) => Boolean(context.user && context.user.role === role)),
    };
  }, [context]);
}

export default useAuth;

