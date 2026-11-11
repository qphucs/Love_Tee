import { useLocalStorageAuth } from './useLocalStorageAuth';

/**
 * useAuthPersistence Hook
 * Alias for useLocalStorageAuth to satisfy auth persistence requirements.
 */
export const useAuthPersistence = useLocalStorageAuth;

export default useAuthPersistence;
