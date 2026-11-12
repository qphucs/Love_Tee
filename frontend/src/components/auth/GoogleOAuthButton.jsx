import { useState, useRef, useEffect, useCallback } from 'react';
import { Loader2, ShieldCheck } from 'lucide-react';
import {
  getClientId,
  getAuthUrl,
  decodeGoogleJwt,
  saveStoredTokens,
} from '../../services/googleOAuthService';
import useAuth from '../../hooks/useAuth';

/**
 * Reusable Google Login / Sign-In Button Component
 * Initiates the Google OAuth 2.0 flow using Google Identity Services (GSI)
 * and seamless token management via googleOAuthService.
 *
 * Props:
 * - onSuccess: callback(user, session)
 * - onError: callback(errorMsg)
 * - text: 'signin_with' | 'signup_with' | 'continue_with'
 * - theme: 'outline' | 'filled_blue' | 'filled_black'
 * - size: 'large' | 'medium' | 'small'
 * - disabled: boolean
 * - className: string
 */
export function GoogleOAuthButton({
  onSuccess,
  onError,
  text = 'signin_with',
  theme = 'outline',
  size = 'large',
  disabled = false,
  className = '',
}) {
  const buttonRef = useRef(null);
  const [loading, setLoading] = useState(false);
  const { loginGoogle } = useAuth();
  const clientId = getClientId();

  const handleCredentialResponse = useCallback(
    async (response) => {
      if (!response?.credential) {
        const msg = 'Không nhận được mã xác thực từ Google.';
        onError?.(msg);
        return;
      }

      setLoading(true);
      try {
        const credential = response.credential;
        // Parse user profile from JWT ID token
        const decoded = decodeGoogleJwt(credential);

        // Store tokens if present in response
        if (decoded) {
          saveStoredTokens({
            access_token: credential,
            expires_in: 3600,
            token_type: 'Bearer',
            scope: 'openid email profile',
          });
        }

        // Complete application login
        let userResult = null;
        if (loginGoogle) {
          userResult = await loginGoogle({ credential });
        }

        onSuccess?.(userResult || decoded);
      } catch (err) {
        console.error('[GoogleOAuthButton] Login error:', err);
        const errorMsg = err?.message || 'Đăng nhập bằng Google không thành công.';
        onError?.(errorMsg);
      } finally {
        setLoading(false);
      }
    },
    [loginGoogle, onSuccess, onError]
  );

  useEffect(() => {
    let cancelled = false;

    const initGsi = () => {
      if (!window.google?.accounts?.id || !buttonRef.current || cancelled) return;

      try {
        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: handleCredentialResponse,
          auto_select: false,
          cancel_on_tap_outside: true,
        });

        buttonRef.current.innerHTML = '';
        window.google.accounts.id.renderButton(buttonRef.current, {
          type: 'standard',
          theme,
          size,
          text,
          shape: 'rectangular',
          logo_alignment: 'left',
          width: buttonRef.current.offsetWidth || 340,
          locale: 'vi',
        });
      } catch (err) {
        console.error('[GoogleOAuthButton] GSI render error:', err);
      }
    };

    if (window.google?.accounts?.id) {
      initGsi();
    } else {
      const existing = document.querySelector('script[src*="accounts.google.com/gsi/client"]');
      if (existing) {
        existing.addEventListener('load', initGsi, { once: true });
      } else {
        const script = document.createElement('script');
        script.src = 'https://accounts.google.com/gsi/client';
        script.async = true;
        script.defer = true;
        script.onload = initGsi;
        document.head.appendChild(script);
      }
    }

    return () => {
      cancelled = true;
    };
  }, [clientId, handleCredentialResponse, text, theme, size]);

  const handleManualOAuthClick = () => {
    // Fallback direct OAuth 2.0 authorization URL
    const authUrl = getAuthUrl({
      clientId,
      redirectUri: `${window.location.origin}/login`,
    });
    window.location.href = authUrl;
  };

  return (
    <div className={`w-full ${className}`}>
      <div className="relative min-h-[44px] flex items-center justify-center">
        {loading && (
          <div className="absolute inset-0 bg-white/90 backdrop-blur-xs flex items-center justify-center z-10 rounded-xl">
            <Loader2 className="w-5 h-5 animate-spin text-primary-600" />
            <span className="ml-2 text-xs font-semibold text-gray-700">Đang xác thực với Google...</span>
          </div>
        )}

        <div
          ref={buttonRef}
          className={`w-full flex justify-center [&>div]:w-full ${disabled || loading ? 'pointer-events-none opacity-50' : ''}`}
        >
          {/* Fallback button if Google script is blocked or still loading */}
          <button
            type="button"
            onClick={handleManualOAuthClick}
            disabled={disabled || loading}
            className="w-full flex items-center justify-center gap-3 py-2.5 px-4 bg-white border border-gray-300 rounded-xl hover:bg-gray-50 text-gray-700 text-sm font-semibold transition shadow-xs"
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
              />
            </svg>
            <span>{text === 'signup_with' ? 'Đăng ký với Google' : 'Đăng nhập với Google'}</span>
          </button>
        </div>
      </div>

      <div className="mt-2 flex items-center justify-center gap-1.5 text-[11px] text-gray-400">
        <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
        <span>Đăng nhập an toàn qua Google OAuth 2.0</span>
      </div>
    </div>
  );
}

export default GoogleOAuthButton;
