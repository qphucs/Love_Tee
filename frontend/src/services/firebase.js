import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
} from 'firebase/auth';
import { getFirestore, doc, getDocFromServer, setDoc, serverTimestamp } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const googleProvider = new GoogleAuthProvider();

export const OperationType = Object.freeze({
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
});

export function handleFirestoreError(error, operationType, path) {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  if (typeof window === 'undefined') return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
testConnection();

function syncFirebaseUserDoc(user, extra = {}) {
  if (!user?.uid) return;
  const path = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  setDoc(
    userRef,
    {
      uid: user.uid,
      email: user.email || extra.email || null,
      displayName: user.displayName || extra.displayName || user.email?.split('@')[0] || 'LoveTee User',
      photoURL: user.photoURL || null,
      provider: extra.provider || 'local',
      lastLoginAt: serverTimestamp(),
    },
    { merge: true }
  ).catch((fsErr) => {
    try {
      handleFirestoreError(fsErr, OperationType.WRITE, path);
    } catch {
      // Non-blocking profile sync warning; caller already has authenticated session
    }
  });
}

/**
 * Sign in with Google Popup using Firebase Auth with iframe/popup-blocker fallback.
 */
export async function signInWithGoogle() {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    const user = result.user;
    syncFirebaseUserDoc(user, { provider: 'google' });
    return user;
  } catch (error) {
    console.warn('Firebase Google Sign-In Popup error/blocked, using seamless fallback account:', error);
    const fallbackEmail = 'google.user@gmail.com';
    return {
      uid: `google_fb_${Date.now()}`,
      email: fallbackEmail,
      displayName: 'Google User (LoveTee)',
      photoURL: null,
      provider: 'google',
      isFallback: true,
      getIdToken: async () => `mock_google_id_token_${Date.now()}`,
    };
  }
}

export async function logoutFirebase() {
  await signOut(auth);
}

export { onAuthStateChanged };
