import { useEffect, useRef, useState, useCallback } from 'react';
import { Loader2, ShieldCheck } from 'lucide-react';

import firebaseConfig from '../../firebase-applet-config.json';
import { saveStoredTokens } from '../../services/googleOAuthService';

// Auto-provisioned Google OAuth Client ID for project gen-lang-client-0138475039
const AUTO_CONFIGURED_CLIENT_ID = '60648280071-5acpoiki7bu27bp216rpqenmqv6qj9p0.apps.googleusercontent.com';
const STORAGE_KEY = 'lovetee_google_client_id';

/**
 * Retrieves the Google OAuth Client ID automatically with priority:
 * 1. Explicit prop passed to component
 * 2. VITE_GOOGLE_CLIENT_ID from environment variables (.env)
 * 3. oAuthClientId from auto-provisioned firebase-applet-config.json
 * 4. Auto-configured Client ID constant
 * 5. LocalStorage cached ID
 */
export function getGoogleClientId(propClientId) {
  if (propClientId && typeof propClientId === 'string' && propClientId.trim()) {
    return propClientId.trim();
  }
  const envId = typeof import.meta !== 'undefined' ? import.meta.env?.VITE_GOOGLE_CLIENT_ID : undefined;
  if (envId && typeof envId === 'string' && envId.trim()) {
    return envId.trim();
  }
  if (firebaseConfig?.oAuthClientId && typeof firebaseConfig.oAuthClientId === 'string' && firebaseConfig.oAuthClientId.trim()) {
    return firebaseConfig.oAuthClientId.trim();
  }
  if (AUTO_CONFIGURED_CLIENT_ID) {
    return AUTO_CONFIGURED_CLIENT_ID;
  }
  try {
    return localStorage.getItem(STORAGE_KEY)?.trim() || '';
  } catch {
    return '';
  }
}

export function saveGoogleClientId(clientId) {
  try {
    if (clientId) {
      localStorage.setItem(STORAGE_KEY, clientId.trim());
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

/**
 * Ensures the Google Identity Services (GSI) script is loaded and ready.
 */
function ensureGsiScript() {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.google?.accounts?.id) return Promise.resolve(true);

  return new Promise((resolve) => {
    const existing = document.querySelector('script[src*="accounts.google.com/gsi/client"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(true), { once: true });
      existing.addEventListener('error', () => resolve(false), { once: true });
      setTimeout(() => resolve(Boolean(window.google?.accounts?.id)), 1000);
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });
}

/**
 * Google Identity Services Login Component
 * Automatically configured with Google Client ID for seamless authentication.
 *
 * Props:
 * - onSuccess: callback(credentialResponse: { credential, select_by })
 * - onCredentialSuccess: alias callback(credentialString)
 * - onError: callback(errorMsg)
 * - clientId: optional override for Client ID
 * - text: 'signin_with' | 'signup_with' | 'continue_with' | 'signin'
 * - theme: 'outline' | 'filled_blue' | 'filled_black'
 * - size: 'large' | 'medium' | 'small'
 * - shape: 'rectangular' | 'pill' | 'circle' | 'square'
 * - width: number | string (width in px or '100%')
 * - useOneTap: boolean (triggers Google One Tap if true)
 * - autoSelect: boolean
 * - disabled: boolean
 */
export function GoogleLogin({
  onSuccess,
  onCredentialSuccess,
  onError,
  clientId: customClientId,
  text = 'continue_with',
  theme = 'outline',
  size = 'large',
  shape = 'rectangular',
  width,
  useOneTap = false,
  autoSelect = false,
  disabled = false,
}) {
  const buttonRef = useRef(null);
  const [loading, setLoading] = useState(false);
  const activeClientId = getGoogleClientId(customClientId);

  const handleCredentialResponse = useCallback(
    async (response) => {
      if (!response?.credential) {
        const msg = 'Không nhận được mã xác thực từ Google.';
        onError?.(msg);
        return;
      }

      setLoading(true);
      try {
        saveStoredTokens({
          access_token: response.credential,
          expires_in: 3600,
          token_type: 'Bearer',
        });

        if (onSuccess) {
          await onSuccess(response);
        }
        if (onCredentialSuccess) {
          await onCredentialSuccess(response.credential);
        }
      } catch (err) {
        const errorMsg = err?.message || 'Xác thực tài khoản Google thất bại.';
        onError?.(errorMsg);
      } finally {
        setLoading(false);
      }
    },
    [onSuccess, onCredentialSuccess, onError]
  );

  // Initialize and render Google Identity Services button
  useEffect(() => {
    let cancelled = false;

    const init = async () => {
      const scriptReady = await ensureGsiScript();
      if (cancelled || !scriptReady || !buttonRef.current) return;

      const effectiveId = activeClientId;
      if (!effectiveId) return;

      try {
        window.google.accounts.id.initialize({
          client_id: effectiveId,
          callback: handleCredentialResponse,
          auto_select: autoSelect,
          cancel_on_tap_outside: true,
        });

        // Clear previous button DOM if re-rendering
        if (buttonRef.current) {
          buttonRef.current.innerHTML = '';
          const computedWidth =
            typeof width === 'number'
              ? width
              : width && !isNaN(Number(width))
                ? Number(width)
                : buttonRef.current.offsetWidth || 340;

          window.google.accounts.id.renderButton(buttonRef.current, {
            type: 'standard',
            theme,
            size,
            text,
            shape,
            logo_alignment: 'left',
            width: computedWidth,
            locale: 'vi',
          });
        }

        if (useOneTap) {
          window.google.accounts.id.prompt();
        }
      } catch (err) {
        console.error('[Google Identity Services] Initialization failed:', err);
      }
    };

    init();

    return () => {
      cancelled = true;
    };
  }, [
    activeClientId,
    handleCredentialResponse,
    text,
    theme,
    size,
    shape,
    width,
    useOneTap,
    autoSelect,
  ]);

  return (
    <div className="w-full">
      <div className="relative min-h-[44px] flex items-center justify-center">
        {loading && (
          <div className="absolute inset-0 bg-white/85 backdrop-blur-xs flex items-center justify-center z-10 rounded-xl">
            <Loader2 className="w-5 h-5 animate-spin text-primary-600" />
            <span className="ml-2 text-xs font-medium text-gray-700">Đang xác thực bảo mật với Google...</span>
          </div>
        )}
        <div
          ref={buttonRef}
          className={`w-full flex justify-center [&>div]:w-full ${disabled ? 'pointer-events-none opacity-50' : ''}`}
        />
      </div>

      <div className="mt-2 flex items-center justify-center gap-1.5 text-[11px] text-gray-400">
        <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
        <span>Đăng nhập an toàn bằng tài khoản Google</span>
      </div>
    </div>
  );
}

export default GoogleLogin;
