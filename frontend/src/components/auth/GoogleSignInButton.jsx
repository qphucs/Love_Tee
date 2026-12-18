import { useEffect, useRef, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { authApi } from '../../services/authApi';
import useAuth from '../../hooks/useAuth';

const SCRIPT_SRC = 'https://accounts.google.com/gsi/client';
let scriptPromise = null;
let configPromise = null;

/** Google Identity Services, loaded once for the whole app. */
const loadScript = () => {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = SCRIPT_SRC;
      script.async = true;
      script.defer = true;
      script.onload = () => resolve();
      script.onerror = () => {
        scriptPromise = null;
        reject(new Error('Không tải được nút Google'));
      };
      document.head.appendChild(script);
    });
  }
  return scriptPromise;
};

/** { enabled, clientId } from the backend; asked once per page load. */
const loadConfig = () => {
  if (!configPromise) {
    configPromise = authApi.googleConfig().catch(() => {
      configPromise = null;
      return { enabled: false };
    });
  }
  return configPromise;
};

/**
 * "Tiếp tục với Google" (Google's own button). The ID token it returns goes to the backend, which signs in, links or
 * creates the customer account. Hidden when the shop has no Google Client ID configured.
 * @param {'signin'|'signup'} mode wording of the button
 * @param {(user) => void} onSuccess called with the signed-in user
 */
const GoogleSignInButton = ({ mode = 'signin', onSuccess }) => {
  const { loginWithGoogle } = useAuth();
  const holder = useRef(null);
  const onSuccessRef = useRef(onSuccess);
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    onSuccessRef.current = onSuccess;
  }, [onSuccess]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const config = await loadConfig();
      if (cancelled || !config?.enabled || !config.clientId) return;
      try {
        await loadScript();
      } catch (loadError) {
        if (!cancelled) setError(loadError.message);
        return;
      }
      if (cancelled || !holder.current) return;
      window.google.accounts.id.initialize({
        client_id: config.clientId,
        ux_mode: 'popup',
        callback: async ({ credential }) => {
          setError('');
          setBusy(true);
          try {
            const user = await loginWithGoogle(credential);
            onSuccessRef.current?.(user);
          } catch (loginError) {
            setError(loginError.message || 'Đăng nhập Google không thành công, vui lòng thử lại.');
          } finally {
            setBusy(false);
          }
        },
      });
      const width = Math.min(400, Math.max(240, holder.current.offsetWidth || 320));
      window.google.accounts.id.renderButton(holder.current, {
        type: 'standard',
        theme: 'outline',
        size: 'large',
        shape: 'pill',
        text: mode === 'signup' ? 'signup_with' : 'continue_with',
        logo_alignment: 'center',
        locale: 'vi',
        width,
      });
      setVisible(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [loginWithGoogle, mode]);

  return (
    <div className={visible || error ? 'mt-6' : 'hidden'}>
      <div className="flex items-center gap-3 text-xs text-gray-400 mb-4">
        <span className="h-px flex-1 bg-gray-200" />
        hoặc
        <span className="h-px flex-1 bg-gray-200" />
      </div>
      <div ref={holder} className={`flex justify-center min-h-[44px] ${busy ? 'opacity-60 pointer-events-none' : ''}`} />
      {error && (
        <p className="mt-3 flex items-start gap-2 text-sm text-red-700">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
};

export default GoogleSignInButton;
