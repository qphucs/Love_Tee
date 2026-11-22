import { createContext, useContext } from 'react';
import { AuthProvider as BaseAuthProvider } from '../app/providers/AuthProvider';
import { AuthContext } from '../app/providers/authContext';

export { AuthContext, BaseAuthProvider as AuthProvider };

/**
 * Custom hook to access authentication context
 */
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an <AuthProvider>');
  }
  return context;
}

export default AuthContext;
