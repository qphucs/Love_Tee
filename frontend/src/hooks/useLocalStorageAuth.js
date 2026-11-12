import { useState, useEffect, useCallback } from 'react';
import { authStorage } from '../utils/authStorage';

const DEFAULT_KEY = 'user';

/**
 * useLocalStorageAuth Hook
 *
 * Saves and synchronizes the user's authentication state to localStorage
 * so that the user profile, credentials, and session persist across page refreshes.
 *
 * @param {string} storageKey - Primary localStorage key to sync (default: 'user')
 * @param {object|null} initialValue - Fallback value if localStorage is empty
 * @returns {object} { user, setUser, setAuthUser, clearAuthUser, isAuthenticated, initializing }
 */
export function useLocalStorageAuth(storageKey = DEFAULT_KEY, initialValue = null) {
  const [user, setUserState] = useState(() => {
    try {
      // 1. Try authStorage first (handles lovetee_user, user, authUser)
      const storedUser = authStorage.getUser();
      if (storedUser) return storedUser;

      // 2. Fallback to direct localStorage read for the specified key
      if (typeof window !== 'undefined') {
        const item = localStorage.getItem(storageKey);
        if (item) return JSON.parse(item);
      }
      return initialValue;
    } catch (err) {
      console.warn('[useLocalStorageAuth] Failed to read from localStorage:', err);
      return initialValue;
    }
  });

  const [initializing, setInitializing] = useState(false);

  // Sync state to localStorage whenever `user` changes
  useEffect(() => {
    try {
      if (user) {
        authStorage.saveUser(user);
        if (typeof window !== 'undefined') {
          localStorage.setItem(storageKey, JSON.stringify(user));
        }
      } else {
        if (typeof window !== 'undefined') {
          localStorage.removeItem(storageKey);
        }
      }
    } catch (err) {
      console.warn('[useLocalStorageAuth] Failed to write to localStorage:', err);
    }
  }, [user, storageKey]);

  // Synchronize across browser tabs via window storage event
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleStorageChange = (event) => {
      if (
        event.key === storageKey ||
        event.key === 'lovetee_user' ||
        event.key === 'user' ||
        event.key === 'authUser'
      ) {
        try {
          if (event.newValue) {
            const parsed = JSON.parse(event.newValue);
            setUserState(parsed);
          } else {
            setUserState(null);
          }
        } catch {
          // Ignore parse errors from partial writes
        }
      }
    };

    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, [storageKey]);

  /**
   * Updates authentication state and immediately persists to localStorage.
   */
  const setAuthUser = useCallback(
    (newUser) => {
      setUserState(newUser);
      if (newUser) {
        authStorage.saveUser(newUser);
        try {
          if (typeof window !== 'undefined') {
            localStorage.setItem(storageKey, JSON.stringify(newUser));
          }
        } catch {}
      } else {
        authStorage.clear();
        try {
          if (typeof window !== 'undefined') {
            localStorage.removeItem(storageKey);
          }
        } catch {}
      }
    },
    [storageKey]
  );

  /**
   * Clears authentication state from localStorage and memory.
   */
  const clearAuthUser = useCallback(() => {
    setUserState(null);
    authStorage.clear();
    try {
      if (typeof window !== 'undefined') {
        localStorage.removeItem(storageKey);
      }
    } catch {}
  }, [storageKey]);

  return {
    user,
    setUser: setAuthUser,
    setAuthUser,
    clearAuthUser,
    isAuthenticated: Boolean(user),
    initializing,
    setInitializing,
  };
}

export default useLocalStorageAuth;
