import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Heart,
  Mail,
  Lock,
  Eye,
  EyeOff,
  AlertCircle,
  Loader2,
  ShieldCheck,
  ShieldAlert,
  ArrowRight,
  UserCheck,
  Sparkles,
  LogOut,
  RefreshCw,
} from 'lucide-react';
import useAuth from '../hooks/useAuth';
import { postLoginRedirect } from '../routes/postLoginRedirect';
import desktop from '../services/desktop';
import { ROLES, ROLE_LABELS } from '../utils/constants';
import GoogleLoginButton from '../components/auth/GoogleLoginButton';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const DEMO_ACCOUNTS = [
  {
    role: 'customer',
    roleLabel: 'Khách hàng',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    fullName: 'Nguyễn Trọng Anh',
    email: 'cus1@gmail.com',
    password: '123456',
    note: 'Mua sắm & tích điểm',
  },
  {
    role: 'customer',
    roleLabel: 'Khách hàng',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    fullName: 'Phạm Thu Hiền',
    email: 'cus2@gmail.com',
    password: '123456',
    note: 'Cặp đôi Anh & Hiền',
  },
  {
    role: 'staff',
    roleLabel: 'Thu ngân POS',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
    fullName: 'Lê Thu Ngân',
    email: 'pos1@lovetee.com',
    password: '123456',
    note: 'Quầy bán hàng tại shop',
  },
  {
    role: 'admin',
    roleLabel: 'Quản trị viên',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    fullName: 'LoveTee Admin',
    email: 'admin@lovetee.com',
    password: '123456',
    note: 'Toàn quyền hệ thống',
  },
  {
    role: 'admin',
    roleLabel: 'Quản lý',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    fullName: 'Trần Quản Lý',
    email: 'manager@lovetee.com',
    password: '123456',
    note: 'Báo cáo & vận hành',
  },
];

const Login = () => {
  const { login, logout, isAuthenticated, user, initializing } = useAuth();
  const inApp = desktop.available;
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirect = searchParams.get('redirect');
  const allowSwitch = searchParams.get('switch') === '1';

  const [form, setForm] = useState({ email: '', password: '' });
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [quickLoadingEmail, setQuickLoadingEmail] = useState('');

  // If already logged in and not explicitly requesting to switch accounts, auto redirect
  if (!initializing && isAuthenticated && !allowSwitch && !(inApp && user?.role === ROLES.CUSTOMER)) {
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

  const handlePerformLogin = async (targetEmail, targetPassword) => {
    setSubmitting(true);
    setFormError('');
    try {
      const signedInUser = await login(targetEmail.trim(), targetPassword);
      if (inApp && signedInUser?.role === ROLES.CUSTOMER) {
        logout();
        setFormError('App LoveTee POS chỉ dành cho nhân viên bán hàng. Hãy đăng nhập bằng tài khoản nhân viên.');
        return;
      }
      navigate(postLoginRedirect(signedInUser, redirect), { replace: true });
    } catch (err) {
      setFormError(err.message || 'Đăng nhập không thành công, vui lòng thử lại.');
    } finally {
      setSubmitting(false);
      setQuickLoadingEmail('');
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!validate()) return;
    await handlePerformLogin(form.email, form.password);
  };

  const handleQuickLogin = async (acc) => {
    setForm({ email: acc.email, password: acc.password });
    setQuickLoadingEmail(acc.email);
    await handlePerformLogin(acc.email, acc.password);
  };

  const registerLink = redirect ? `/register?redirect=${encodeURIComponent(redirect)}` : '/register';

  return (
    <div className="min-h-[75vh] flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-lg bg-white rounded-3xl border border-gray-100 shadow-soft p-6 sm:p-10">
        
        {/* Active Browser Account Banner (Enforce 1 browser = 1 account) */}
        {isAuthenticated && user && (
          <div className="mb-6 p-4 rounded-2xl bg-amber-50/90 border border-amber-200 text-amber-900 text-sm">
            <div className="flex items-center gap-2 font-semibold text-amber-800">
              <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0" />
              <span>Trình duyệt đang có tài khoản đăng nhập</span>
            </div>
            <div className="mt-2 text-xs text-amber-800 leading-relaxed space-y-1">
              <p>
                Tài khoản hiện tại: <strong className="font-semibold">{user.fullName || user.email}</strong> ({user.email})
              </p>
              <p className="text-[11px] text-amber-700">
                🔒 <strong>Quy tắc bảo mật:</strong> Mỗi trình duyệt chỉ duy trì <strong>1 tài khoản duy nhất</strong>. Đăng nhập tài khoản mới sẽ tự động đăng xuất tài khoản trên toàn bộ các tab.
              </p>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => navigate(postLoginRedirect(user, redirect), { replace: true })}
                className="px-3.5 py-1.5 text-xs font-medium rounded-xl bg-amber-700 text-white hover:bg-amber-800 transition flex items-center gap-1.5 shadow-sm"
              >
                <span>Tiếp tục với {user.fullName ? user.fullName.split(' ')[0] : 'tài khoản này'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => logout('Đã đăng xuất tài khoản trên trình duyệt')}
                className="px-3.5 py-1.5 text-xs font-medium rounded-xl bg-white border border-amber-300 text-amber-800 hover:bg-amber-100 transition flex items-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Đăng xuất ngay</span>
              </button>
            </div>
          </div>
        )}

        {/* Brand / Header */}
        <div className="text-center mb-7">
          <div className="w-14 h-14 mx-auto mb-3 rounded-2xl bg-primary-50 flex items-center justify-center">
            <Heart className="w-7 h-7 text-primary-500 fill-primary-100" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900">{inApp ? 'Đăng nhập LoveTee POS' : 'Đăng nhập LoveTee'}</h1>
          <p className="text-sm text-gray-500 mt-1">
            {inApp ? 'Dành cho nhân viên bán hàng' : redirect ? 'Vui lòng đăng nhập để tiếp tục' : 'Đăng nhập bằng Google hoặc các tài khoản hệ thống'}
          </p>
          <div className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-medium text-warm-600 bg-warm-50 px-3 py-1 rounded-full border border-warm-200">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>Bảo mật phiên: Tự động hết hạn sau 15 phút không hoạt động</span>
          </div>
        </div>

        {formError && (
          <div className="mb-5 flex items-start gap-2 rounded-xl bg-red-50 border border-red-100 px-4 py-3 text-sm text-red-700">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        {/* Form Login */}
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1.5">Email tài khoản</label>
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
                placeholder="ban@example.com hoặc chọn tài khoản mẫu bên dưới"
              />
            </div>
            {fieldErrors.email && <p className="mt-1 text-xs text-red-600">{fieldErrors.email}</p>}
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="password" className="block text-sm font-medium text-gray-700">Mật khẩu</label>
              <span className="text-xs text-gray-400 font-mono">Mặc định demo: 123456</span>
            </div>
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
                placeholder="•••••• (123456)"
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
            className="btn-primary w-full flex items-center justify-center gap-2 disabled:opacity-60 py-2.5 text-sm font-medium"
          >
            {submitting && !quickLoadingEmail && <Loader2 className="w-4 h-4 animate-spin" />}
            {submitting && !quickLoadingEmail ? 'Đang xác thực đăng nhập...' : 'Đăng nhập'}
          </button>
        </form>

        {!inApp && (
          <>
            {/* Divider: Or with Google */}
            <div className="relative my-6">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-gray-200" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-white px-3 text-gray-400 font-medium">Hoặc đăng nhập với Google</span>
              </div>
            </div>

            <GoogleLoginButton label="Đăng nhập nhanh với Google" />

            {/* Quick Demo Accounts Selector ("Hoặc các tài khoản") */}
            <div className="mt-7 pt-5 border-t border-gray-100">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-700">
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  <span>Hoặc chọn nhanh các tài khoản mẫu (1-Click)</span>
                </div>
                <span className="text-[11px] text-gray-400">MK: 123456</span>
              </div>

              <div className="space-y-2">
                {DEMO_ACCOUNTS.map((acc) => (
                  <div
                    key={acc.email}
                    className="flex items-center justify-between p-2.5 rounded-xl border border-gray-100 hover:border-primary-200 hover:bg-primary-50/30 transition text-left group"
                  >
                    <div className="min-w-0 pr-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-gray-900 truncate">{acc.fullName}</span>
                        <span className={`text-[10px] px-1.5 py-0.5 rounded-md font-medium border ${acc.badgeClass}`}>
                          {acc.roleLabel}
                        </span>
                      </div>
                      <p className="text-[11px] text-gray-500 truncate font-mono">{acc.email}</p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleQuickLogin(acc)}
                        disabled={submitting}
                        className="px-2.5 py-1 text-xs font-medium rounded-lg bg-warm-100 hover:bg-btn hover:text-white text-ink transition flex items-center gap-1 disabled:opacity-50"
                        title={`Đăng nhập nhanh tài khoản ${acc.fullName}`}
                      >
                        {quickLoadingEmail === acc.email ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <UserCheck className="w-3 h-3" />
                        )}
                        <span>Đăng nhập</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <p className="mt-6 text-center text-xs text-gray-500">
              Chưa có tài khoản?{' '}
              <Link to={registerLink} className="font-semibold text-primary-600 hover:text-primary-700">
                Đăng ký ngay
              </Link>
            </p>
          </>
        )}
      </div>
    </div>
  );
};

export default Login;
