import { useEffect, useRef, useState, useCallback } from 'react';
import { AlertCircle, ExternalLink, Key, Loader2, Settings2, ShieldCheck, X } from 'lucide-react';

const STORAGE_KEY = 'lovetee_google_client_id';

/**
 * Retrieves the Google OAuth Client ID with priority:
 * 1. Explicit prop passed to component
 * 2. VITE_GOOGLE_CLIENT_ID from .env / environment variables
 * 3. LocalStorage value set via setup dialog
 */
export function getGoogleClientId(propClientId) {
  if (propClientId && typeof propClientId === 'string' && propClientId.trim()) {
    return propClientId.trim();
  }
  const envId = typeof import.meta !== 'undefined' ? import.meta.env?.VITE_GOOGLE_CLIENT_ID : undefined;
  if (envId && typeof envId === 'string' && envId.trim()) {
    return envId.trim();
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
      // In case already loaded between check and handler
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
 * Integrates with VITE_GOOGLE_CLIENT_ID provided in the .env file.
 *
 * Props:
 * - onSuccess: callback(credentialResponse: { credential, select_by })
 * - onCredentialSuccess: alias callback(credentialString)
 * - onError: callback(errorMsg)
 * - clientId: optional override for VITE_GOOGLE_CLIENT_ID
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
  const [activeClientId, setActiveClientId] = useState(() => getGoogleClientId(customClientId));
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [inputClientId, setInputClientId] = useState('');
  const [configNotice, setConfigNotice] = useState('');

  // Keep activeClientId updated if customClientId prop changes
  useEffect(() => {
    const resolved = getGoogleClientId(customClientId);
    if (resolved && resolved !== activeClientId) {
      setActiveClientId(resolved);
    }
  }, [customClientId, activeClientId]);

  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';

  const handleCredentialResponse = useCallback(
    async (response) => {
      if (!response?.credential) {
        const msg = 'Không nhận được mã xác thực (ID Token) từ Google.';
        onError?.(msg);
        return;
      }

      setLoading(true);
      try {
        // Support both onSuccess ({ credential, select_by }) and onCredentialSuccess(credential)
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

      const effectiveId = getGoogleClientId(customClientId) || activeClientId;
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
    customClientId,
    handleCredentialResponse,
    text,
    theme,
    size,
    shape,
    width,
    useOneTap,
    autoSelect,
  ]);

  const handleSaveClientId = (e) => {
    e.preventDefault();
    const trimmed = inputClientId.trim();
    if (!trimmed) {
      setConfigNotice('Vui lòng nhập Google Client ID.');
      return;
    }
    saveGoogleClientId(trimmed);
    setActiveClientId(trimmed);
    setShowConfigModal(false);
    setConfigNotice('');
  };

  const hasClientId = Boolean(activeClientId);

  return (
    <div className="w-full">
      {hasClientId ? (
        <div className="space-y-2">
          {/* Container where Google GSI iframe button is injected */}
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

          <div className="flex items-center justify-between px-1 text-[11px] text-gray-400">
            <span className="flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> Google Identity Services
            </span>
            <button
              type="button"
              onClick={() => {
                setInputClientId(activeClientId || '');
                setShowConfigModal(true);
              }}
              className="text-gray-400 hover:text-gray-600 inline-flex items-center gap-0.5"
              title="Cập nhật Google Client ID"
            >
              <Settings2 className="w-3 h-3" /> Cấu hình Client ID
            </button>
          </div>
        </div>
      ) : (
        /* Configuration helper when VITE_GOOGLE_CLIENT_ID is not configured in .env */
        <div className="rounded-2xl border border-gray-200 bg-gray-50/80 p-3.5 text-center">
          <p className="text-xs font-semibold text-gray-700 flex items-center justify-center gap-1.5">
            <Key className="w-4 h-4 text-amber-500" /> Google Identity Services (VITE_GOOGLE_CLIENT_ID)
          </p>
          <p className="text-[11px] text-gray-500 mt-1 leading-relaxed">
            Để người dùng đăng nhập bằng tài khoản Google thật an toàn, hãy cấu hình <code className="px-1 py-0.5 bg-gray-200/80 rounded font-mono text-[10px]">VITE_GOOGLE_CLIENT_ID</code> trong file <code className="px-1 py-0.5 bg-gray-200/80 rounded font-mono text-[10px]">.env</code> hoặc nhập trực tiếp bên dưới.
          </p>
          <button
            type="button"
            onClick={() => {
              setInputClientId(activeClientId || '');
              setShowConfigModal(true);
            }}
            className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-xl bg-white border border-gray-300 text-gray-700 hover:bg-gray-100 transition shadow-xs"
          >
            <Settings2 className="w-3.5 h-3.5 text-primary-600" /> Nhập Google Client ID
          </button>
        </div>
      )}

      {/* Google Client ID Setup Modal */}
      {showConfigModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-white rounded-3xl shadow-xl border border-gray-100 p-6 sm:p-7 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-primary-50 text-primary-600 flex items-center justify-center">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-gray-900">Cấu hình Google OAuth Client ID</h3>
                  <p className="text-xs text-gray-500">Google Identity Services (VITE_GOOGLE_CLIENT_ID)</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowConfigModal(false)}
                className="p-1 rounded-lg text-gray-400 hover:text-gray-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="text-xs text-gray-600 space-y-2 bg-amber-50/70 border border-amber-200/80 rounded-2xl p-4">
              <p className="font-semibold text-amber-900">Cách lấy Google Client ID (2 phút):</p>
              <ol className="list-decimal pl-4 space-y-1.5 text-amber-800">
                <li>
                  Vào{' '}
                  <a
                    href="https://console.cloud.google.com/apis/credentials"
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold underline inline-flex items-center gap-0.5 text-primary-700"
                  >
                    Google Cloud Console <ExternalLink className="w-3 h-3 inline" />
                  </a>
                </li>
                <li>Chọn <strong>Create Credentials &gt; OAuth client ID</strong> (Application type: <strong>Web application</strong>).</li>
                <li>
                  Thêm URL hiện tại vào mục <strong>Authorized JavaScript origins</strong>:
                  <div className="mt-1 font-mono text-[11px] bg-white p-2 rounded-lg border border-amber-200 select-all break-all">
                    {currentOrigin}
                  </div>
                </li>
                <li>Sao chép Client ID (dạng <code className="font-mono">xxxx.apps.googleusercontent.com</code>) và dán vào bên dưới hoặc điền vào <code className="font-mono">VITE_GOOGLE_CLIENT_ID</code> trong file <code className="font-mono">.env</code>.</li>
              </ol>
            </div>

            <form onSubmit={handleSaveClientId} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Google Client ID:
                </label>
                <input
                  type="text"
                  value={inputClientId}
                  onChange={(e) => setInputClientId(e.target.value)}
                  placeholder="123456789-xxxxxxxx.apps.googleusercontent.com"
                  className="w-full text-xs font-mono p-3 rounded-xl border border-gray-300 focus:outline-none focus:ring-2 focus:ring-primary-500"
                />
              </div>

              {configNotice && (
                <div className="flex items-center gap-1.5 text-xs text-amber-700 bg-amber-50 p-2 rounded-lg">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{configNotice}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowConfigModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-gray-600 hover:bg-gray-100"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="btn-primary px-5 py-2 rounded-xl text-xs font-semibold"
                >
                  Lưu Client ID & Kích hoạt
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default GoogleLogin;
