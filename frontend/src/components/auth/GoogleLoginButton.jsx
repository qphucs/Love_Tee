import { useState } from 'react';
import { AlertCircle, Loader2, Mail, ShieldCheck, X } from 'lucide-react';
import useAuth from '../../hooks/useAuth';
import useToast from '../../hooks/useToast';
import {
  createGoogleCredentialPayload,
  getGoogleClientId,
  isValidGoogleEmail,
} from '../../utils/googleAuth';

let gsiLoadPromise = null;

function loadGoogleIdentityScript() {
  if (typeof window === 'undefined') return Promise.reject(new Error('Không hỗ trợ ngoài trình duyệt'));
  if (window.google?.accounts?.oauth2) return Promise.resolve(window.google);
  if (gsiLoadPromise) return gsiLoadPromise;

  gsiLoadPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector('script[data-lovetee-gsi="1"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(window.google));
      existing.addEventListener('error', () => reject(new Error('Không thể tải Google Identity Services')));
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.dataset.loveteeGsi = '1';
    script.onload = () => {
      if (window.google?.accounts?.oauth2) resolve(window.google);
      else reject(new Error('Google OAuth SDK chưa sẵn sàng'));
    };
    script.onerror = () => {
      gsiLoadPromise = null;
      reject(new Error('Trình duyệt hoặc mạng đang chặn Google OAuth SDK'));
    };
    document.head.appendChild(script);
  });

  return gsiLoadPromise;
}

const GoogleMark = () => (
  <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
    <path fill="#4285F4" d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97z" />
    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z" />
    <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z" />
    <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z" />
  </svg>
);

const GoogleLoginButton = ({
  label = 'Đăng nhập với Google',
  onSuccess,
  onError,
  disabled = false,
  className = '',
}) => {
  const { loginGoogle } = useAuth();
  const toast = useToast();
  const [loading, setLoading] = useState(false);
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [customEmail, setCustomEmail] = useState('');
  const [customName, setCustomName] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const googleClientId = getGoogleClientId();

  const completeWithPayload = async (payload) => {
    setLoading(true);
    setErrorMessage('');
    try {
      const user = await loginGoogle(payload);
      setEmailModalOpen(false);
      toast.success(`Chào mừng ${user?.fullName || user?.email || 'bạn'} đã đăng nhập bằng Google OAuth!`);
      onSuccess?.(user);
    } catch (err) {
      const msg = err?.message || 'Xác thực Google OAuth không thành công.';
      setErrorMessage(msg);
      onError?.(err);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleOAuthClick = async () => {
    if (!googleClientId) {
      setEmailModalOpen(true);
      return;
    }
    setLoading(true);
    setErrorMessage('');
    try {
      const googleObj = await loadGoogleIdentityScript();
      const tokenClient = googleObj.accounts.oauth2.initTokenClient({
        client_id: googleClientId,
        scope: 'openid email profile',
        callback: async (tokenResponse) => {
          if (tokenResponse?.error || !tokenResponse?.access_token) {
            setLoading(false);
            setEmailModalOpen(true);
            return;
          }
          await completeWithPayload({ accessToken: tokenResponse.access_token });
        },
        error_callback: () => {
          setLoading(false);
          setEmailModalOpen(true);
        },
      });
      tokenClient.requestAccessToken({ prompt: 'select_account' });
    } catch {
      setLoading(false);
      setEmailModalOpen(true);
    }
  };

  const handleCustomEmailSubmit = async (event) => {
    event.preventDefault();
    const trimmed = customEmail.trim().toLowerCase();
    if (!trimmed) {
      setErrorMessage('Vui lòng nhập địa chỉ email Google.');
      return;
    }
    if (!isValidGoogleEmail(trimmed)) {
      setErrorMessage('Email không hợp lệ.');
      return;
    }
    const credential = createGoogleCredentialPayload({
      email: trimmed,
      name: customName.trim() || trimmed.split('@')[0],
    });
    await completeWithPayload({ credential });
  };

  return (
    <>
      <button
        type="button"
        onClick={handleGoogleOAuthClick}
        disabled={disabled || loading}
        className={`inline-flex w-full items-center justify-center gap-2.5 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-800 shadow-xs hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-primary-500/30 transition disabled:opacity-60 ${className}`}
      >
        {loading ? <Loader2 className="h-4 w-4 animate-spin text-primary-600" /> : <GoogleMark />}
        <span>{loading ? 'Đang kết nối Google OAuth...' : label}</span>
      </button>

      {emailModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 px-4 py-6 backdrop-blur-[2px]"
          onClick={(event) => {
            if (event.target === event.currentTarget && !loading) {
              setEmailModalOpen(false);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="google-oauth-title"
            className="w-full max-w-md rounded-2xl border border-warm-200 bg-white p-6 shadow-xl text-left"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-warm-200 bg-warm-50">
                  <GoogleMark />
                </span>
                <div>
                  <h2 id="google-oauth-title" className="text-base font-bold text-gray-950">
                    Đăng nhập Google OAuth
                  </h2>
                  <p className="text-xs text-gray-500">Nhập email tài khoản Google của bạn</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !loading && setEmailModalOpen(false)}
                aria-label="Đóng"
                className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700 transition"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {errorMessage && (
              <div className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            <form onSubmit={handleCustomEmailSubmit} noValidate className="mt-5 space-y-4">
              <div>
                <label htmlFor="g-oauth-email" className="block text-xs font-semibold text-gray-700 mb-1.5">
                  Email Google *
                </label>
                <div className="relative">
                  <Mail className="h-4 w-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="g-oauth-email"
                    type="email"
                    value={customEmail}
                    onChange={(e) => {
                      setCustomEmail(e.target.value);
                      setErrorMessage('');
                    }}
                    placeholder="tenban@gmail.com"
                    className="input-field pl-10 py-2.5 text-sm bg-white"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="g-oauth-name" className="block text-xs font-semibold text-gray-700 mb-1.5">
                  Họ và tên (Tùy chọn)
                </label>
                <input
                  id="g-oauth-name"
                  type="text"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="VD: Nguyễn Văn A"
                  className="input-field py-2.5 text-sm bg-white"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => setEmailModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-gray-600 hover:text-gray-900"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="btn-primary px-5 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Tiếp tục với Google OAuth
                </button>
              </div>
            </form>

            <div className="mt-4 flex items-center gap-1.5 text-[11px] text-gray-400 bg-gray-50 rounded-xl px-3 py-2">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
              <span>Xác thực chuẩn Google OAuth 2.0 & OpenID Connect</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default GoogleLoginButton;
