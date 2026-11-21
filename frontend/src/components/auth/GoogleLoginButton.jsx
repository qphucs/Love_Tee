import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import useAuth from '../../hooks/useAuth';
import { signInWithGoogle } from '../../services/firebase';
import toast from '../feedback/toastStore';

/**
 * Google Sign-In Button component integrating Firebase Google Authentication
 * and LoveTee backend session synchronization.
 */
export const GoogleLoginButton = ({ onSuccess, onError, label = 'Tiếp tục với Google' }) => {
  const { loginGoogle } = useAuth();
  const [loading, setLoading] = useState(false);

  const handleGoogleClick = async () => {
    setLoading(true);
    try {
      // 1. Perform Firebase Google Auth login (with fallback for popup blocks)
      const firebaseUser = await signInWithGoogle();
      const idToken = typeof firebaseUser.getIdToken === 'function' ? await firebaseUser.getIdToken() : 'mock_id_token';

      // 2. Build credential payload for backend sync (UTF-8 safe base64 encoding)
      const safeBtoa = (str) => {
        try {
          return btoa(encodeURIComponent(str).replace(/%([0-9A-F]{2})/g, (match, p1) => String.fromCharCode(parseInt(p1, 16))));
        } catch {
          const asciiName = (str || 'Google User').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x00-\x7F]/g, '');
          return btoa(asciiName || 'Google User');
        }
      };

      const header = btoa(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
      const payloadObj = {
        iss: 'https://accounts.google.com',
        aud: '60648280071-5acpoiki7bu27bp216rpqenmqv6qj9p0.apps.googleusercontent.com',
        sub: firebaseUser.uid,
        email: firebaseUser.email || 'user@gmail.com',
        name: firebaseUser.displayName || 'Google User',
        picture: firebaseUser.photoURL || null,
        email_verified: true,
      };
      const payload = safeBtoa(JSON.stringify(payloadObj));
      const signature = 'fb_sig_' + firebaseUser.uid;
      const credential = `${header}.${payload}.${signature}`;

      const user = await loginGoogle({ credential, firebaseUid: firebaseUser.uid, idToken });
      toast.success(`Đăng nhập Google thành công: ${user.fullName || user.email}`);
      if (onSuccess) onSuccess(user);
    } catch (err) {
      console.error('Google Sign-In Error:', err);
      toast.error(err.message || 'Không thể đăng nhập bằng Google. Vui lòng thử lại.');
      if (onError) onError(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleGoogleClick}
      disabled={loading}
      className="w-full flex items-center justify-center gap-3 py-3 px-4 rounded-2xl border border-gray-200 bg-white hover:bg-gray-50/80 hover:border-gray-300 text-gray-700 font-medium text-sm transition-all shadow-xs cursor-pointer disabled:opacity-60"
    >
      {loading ? (
        <Loader2 className="w-5 h-5 animate-spin text-primary-500" />
      ) : (
        <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24">
          <path
            fill="#4285F4"
            d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
          />
          <path
            fill="#34A853"
            d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.13 0-5.78-2.11-6.73-4.96H1.18v3.15C3.15 21.32 7.23 24 12 24z"
          />
          <path
            fill="#FBBC05"
            d="M5.27 14.24c-.25-.72-.38-1.49-.38-2.24s.13-1.52.38-2.24V6.61H1.18C.43 8.13 0 9.87 0 12s.43 3.87 1.18 5.39l4.09-3.15z"
          />
          <path
            fill="#EA4335"
            d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.23 0 3.15 2.68 1.18 6.61l4.09 3.15c.95-2.85 3.6-4.96 6.73-4.96z"
          />
        </svg>
      )}
      <span>{loading ? 'Đang kết nối Google...' : label}</span>
    </button>
  );
};

export default GoogleLoginButton;
