import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Heart, Mail, Lock, Eye, EyeOff, AlertCircle, Loader2, ShieldCheck, Sparkles } from 'lucide-react';
import useAuth from '../hooks/useAuth';
import { postLoginRedirect } from '../routes/postLoginRedirect';
import desktop from '../services/desktop';
import { ROLES } from '../utils/constants';
import { trackAuth } from '../utils/analytics';
import GoogleLogin from '../components/auth/GoogleLogin';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const DEMO_ACCOUNTS = [
  { label: 'Quản trị viên', email: 'admin@lovetee.com', password: 'password', role: 'admin', badge: 'Admin' },
  { label: 'Khách hàng', email: 'cus1@gmail.com', password: 'password', role: 'customer', badge: 'Customer' },
  { label: 'Thu ngân POS', email: 'pos1@lovetee.com', password: 'password', role: 'staff', badge: 'POS' },
];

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

  const handleGoogleSuccess = async (credential) => {
    setFormError('');
    try {
      const googleUser = await loginGoogle({ credential });
      if (inApp && googleUser?.role === ROLES.CUSTOMER) {
        logout();
        setFormError('App LoveTee POS chỉ dành cho nhân viên bán hàng. Hãy đăng nhập bằng tài khoản nhân viên.');
        return;
      }
      trackAuth('google', false);
      navigate(postLoginRedirect(googleUser, redirect), { replace: true });
    } catch (err) {
      setFormError(err.message || 'Đăng nhập bằng Google không thành công. Vui lòng thử lại.');
      throw err;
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

        {/* Real Google Sign In via Google Identity Services */}
        {!inApp && (
          <div className="mb-6">
            <GoogleLogin
              text="signin_with"
              onCredentialSuccess={handleGoogleSuccess}
              onError={(msg) => setFormError(msg)}
              disabled={submitting}
            />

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
            disabled={submitting}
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
