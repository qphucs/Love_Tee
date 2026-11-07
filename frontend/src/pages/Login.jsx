import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Heart, Mail, Lock, Eye, EyeOff, AlertCircle, Loader2, ShieldCheck, Sparkles } from 'lucide-react';
import useAuth from '../hooks/useAuth';
import { postLoginRedirect } from '../routes/postLoginRedirect';
import desktop from '../services/desktop';
import { ROLES } from '../utils/constants';
import { trackAuth } from '../utils/analytics';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const DEMO_ACCOUNTS = [
  { label: 'Quản trị viên', email: 'admin@lovetee.com', password: 'password', role: 'admin', badge: 'Admin' },
  { label: 'Khách hàng', email: 'cus1@gmail.com', password: 'password', role: 'customer', badge: 'Customer' },
  { label: 'Thu ngân POS', email: 'pos1@lovetee.com', password: 'password', role: 'staff', badge: 'POS' },
];

const GoogleIcon = () => (
  <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24">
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
);

const Login = () => {
  const { login, loginGoogle, logout, isAuthenticated, user, initializing } = useAuth();
  // inside the LoveTee POS app: staff sign-in only, no registration
  const inApp = desktop.available;
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirect = searchParams.get('redirect');

  const [form, setForm] = useState({ email: '', password: '' });
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  if (!initializing && isAuthenticated && !(inApp && user?.role === ROLES.CUSTOMER)) {
    return <Navigate to={postLoginRedirect(user, redirect)} replace />;
  }

  const validate = () => {
    const errors = {};
    if (!form.email.trim()) errors.email = 'Vui lòng nhập email';
    else if (!EMAIL_PATTERN.test(form.email.trim())) errors.email = 'Email không hợp lệ';
    if (!form.password) errors.password = 'Vui lòng nhập mật khẩu';
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((previous) => ({ ...previous, [name]: value }));
    setFieldErrors((previous) => ({ ...previous, [name]: undefined }));
    setFormError('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!validate()) return;
    setSubmitting(true);
    setFormError('');
    try {
      const signedInUser = await login(form.email.trim(), form.password);
      if (inApp && signedInUser?.role === ROLES.CUSTOMER) {
        logout();
        setFormError('App LoveTee POS chỉ dành cho nhân viên bán hàng. Hãy đăng nhập bằng tài khoản nhân viên.');
        return;
      }
      trackAuth('email', false);
      navigate(postLoginRedirect(signedInUser, redirect), { replace: true });
    } catch (err) {
      setFormError(err.message || 'Đăng nhập không thành công, vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    setGoogleSubmitting(true);
    setFormError('');
    try {
      // Use existing Google user info or fast-auth payload
      const googleUser = await loginGoogle({
        email: form.email && EMAIL_PATTERN.test(form.email.trim()) ? form.email.trim() : 'vunhatanh70@gmail.com',
        fullName: 'Vũ Nhật Ánh (Google)',
        avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=160&q=80',
      });
      trackAuth('google', false);
      navigate(postLoginRedirect(googleUser, redirect), { replace: true });
    } catch (err) {
      setFormError(err.message || 'Đăng nhập bằng Google không thành công. Vui lòng thử lại.');
    } finally {
      setGoogleSubmitting(false);
    }
  };

  const pickDemo = (demo) => {
    setForm({ email: demo.email, password: demo.password });
    setFieldErrors({});
    setFormError('');
  };

  const registerLink = redirect ? `/register?redirect=${encodeURIComponent(redirect)}` : '/register';

  return (
    <div className="min-h-[75vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md bg-white rounded-3xl border border-gray-100 shadow-soft p-8 sm:p-10">
        <div className="text-center mb-8">
          <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-primary-50 flex items-center justify-center shadow-inner">
            <Heart className="w-7 h-7 text-primary-500 fill-primary-100" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900">{inApp ? 'Đăng nhập LoveTee POS' : 'Đăng nhập LoveTee'}</h1>
          <p className="text-sm text-gray-500 mt-1">
            {inApp ? 'Dành cho nhân viên bán hàng' : redirect ? 'Vui lòng đăng nhập để tiếp tục thao tác của bạn' : 'Chào mừng bạn quay trở lại'}
          </p>
        </div>

        {formError && (
          <div className="mb-5 flex items-start gap-2 rounded-xl bg-red-50 border border-red-100 px-4 py-3 text-sm text-red-700">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        {/* Google Sign In Button */}
        {!inApp && (
          <div className="mb-6">
            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={googleSubmitting || submitting}
              className="w-full flex items-center justify-center gap-3 py-3 px-4 rounded-xl border border-gray-300 bg-white hover:bg-gray-50 text-gray-700 font-medium text-sm transition-all shadow-sm hover:shadow hover:border-gray-400 disabled:opacity-60"
            >
              {googleSubmitting ? <Loader2 className="w-4 h-4 animate-spin text-gray-500" /> : <GoogleIcon />}
              <span>{googleSubmitting ? 'Đang xác thực Google...' : 'Tiếp tục với Google'}</span>
            </button>

            <div className="relative my-6">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-gray-200" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-white px-3 text-gray-400 font-medium">Hoặc đăng nhập với Email</span>
              </div>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1.5">Email</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-gray-400 absolute left-4 top-1/2 -translate-y-1/2" />
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                value={form.email}
                onChange={handleChange}
                className={`input-field pl-11 ${fieldErrors.email ? 'border-red-300' : ''}`}
                placeholder="ban@example.com"
              />
            </div>
            {fieldErrors.email && <p className="mt-1 text-xs text-red-600">{fieldErrors.email}</p>}
          </div>

          <div>
            <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-1.5">Mật khẩu</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-gray-400 absolute left-4 top-1/2 -translate-y-1/2" />
              <input
                id="password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={form.password}
                onChange={handleChange}
                className={`input-field pl-11 pr-11 ${fieldErrors.password ? 'border-red-300' : ''}`}
                placeholder="••••••"
              />
              <button
                type="button"
                onClick={() => setShowPassword((value) => !value)}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {fieldErrors.password && <p className="mt-1 text-xs text-red-600">{fieldErrors.password}</p>}
          </div>

          <button
            type="submit"
            disabled={submitting || googleSubmitting}
            className="btn-primary w-full flex items-center justify-center gap-2 disabled:opacity-60 py-3 rounded-xl font-semibold mt-2"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            {submitting ? 'Đang đăng nhập...' : 'Đăng nhập'}
          </button>
        </form>

        {/* Quick Demo Accounts */}
        {!inApp && (
          <div className="mt-6 pt-5 border-t border-gray-100">
            <p className="text-xs font-semibold text-gray-500 mb-2 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-primary-500" /> Chọn nhanh tài khoản mẫu:
            </p>
            <div className="grid grid-cols-3 gap-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => pickDemo(acc)}
                  className={`text-left p-2 rounded-xl border text-xs transition ${
                    form.email === acc.email
                      ? 'border-primary-400 bg-primary-50 text-primary-800 font-semibold'
                      : 'border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-700'
                  }`}
                >
                  <p className="truncate font-medium">{acc.label}</p>
                  <p className="text-[10px] text-gray-400 truncate">{acc.role}</p>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Security and single browser session policy badge */}
        <div className="mt-6 rounded-2xl bg-gray-50 border border-gray-200/80 p-3 text-xs text-gray-600 flex items-start gap-2.5">
          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="font-semibold text-gray-800">Bảo mật phiên đăng nhập</p>
            <p className="text-gray-500 leading-relaxed">
              Trình duyệt chỉ duy trì 1 tài khoản hoạt động duy nhất và đồng bộ giữa các tab. Tự động đăng xuất sau 20 phút không hoạt động để bảo vệ thông tin của bạn.
            </p>
          </div>
        </div>

        {!inApp && (
          <p className="mt-6 text-center text-sm text-gray-500">
            Chưa có tài khoản?{' '}
            <Link to={registerLink} className="font-semibold text-primary-600 hover:text-primary-700">
              Đăng ký ngay
            </Link>
          </p>
        )}
      </div>
    </div>
  );
};

export default Login;
