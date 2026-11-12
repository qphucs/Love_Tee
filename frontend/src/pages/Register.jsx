import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Heart, AlertCircle, Loader2, ShieldCheck } from 'lucide-react';
import useAuth from '../hooks/useAuth';
import { postLoginRedirect } from '../routes/postLoginRedirect';
import { trackAuth } from '../utils/analytics';
import GoogleLogin from '../components/auth/GoogleLogin';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^0\d{9}$/;

const INITIAL_FORM = {
  fullName: '',
  email: '',
  phone: '',
  password: '',
  confirmPassword: '',
  gender: '',
  dob: '',
};

const Register = () => {
  const { register, loginGoogle, isAuthenticated, user, initializing } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirect = searchParams.get('redirect');

  const [form, setForm] = useState(INITIAL_FORM);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!initializing && isAuthenticated) {
    return <Navigate to={postLoginRedirect(user, redirect)} replace />;
  }

  const validate = () => {
    const errors = {};
    if (!form.fullName.trim()) errors.fullName = 'Vui lòng nhập họ tên';
    if (!form.email.trim()) errors.email = 'Vui lòng nhập email';
    else if (!EMAIL_PATTERN.test(form.email.trim())) errors.email = 'Email không hợp lệ';
    if (!form.phone.trim()) errors.phone = 'Vui lòng nhập số điện thoại';
    else if (!PHONE_PATTERN.test(form.phone.trim())) errors.phone = 'Số điện thoại gồm 10 chữ số và bắt đầu bằng 0';
    if (form.password.length < 6) errors.password = 'Mật khẩu phải có ít nhất 6 ký tự';
    if (form.confirmPassword !== form.password) errors.confirmPassword = 'Mật khẩu xác nhận không khớp';
    if (form.dob && new Date(form.dob) >= new Date()) errors.dob = 'Ngày sinh phải là ngày trong quá khứ';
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
      const newUser = await register({
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        password: form.password,
        gender: form.gender || null,
        dob: form.dob || null,
      });
      trackAuth('email', true);
      navigate(postLoginRedirect(newUser, redirect), { replace: true });
    } catch (err) {
      setFormError(err.message || 'Đăng ký không thành công, vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSuccess = async (credential) => {
    setFormError('');
    try {
      const googleUser = await loginGoogle({ credential });
      trackAuth('google', true);
      navigate(postLoginRedirect(googleUser, redirect), { replace: true });
    } catch (err) {
      setFormError(err.message || 'Đăng ký bằng Google không thành công. Vui lòng thử lại.');
      throw err;
    }
  };

  const loginLink = redirect ? `/login?redirect=${encodeURIComponent(redirect)}` : '/login';

  const renderInput = (name, label, props = {}) => (
    <div>
      <label htmlFor={name} className="block text-sm font-medium text-gray-700 mb-1.5">{label}</label>
      <input
        id={name}
        name={name}
        value={form[name]}
        onChange={handleChange}
        className={`input-field ${fieldErrors[name] ? 'border-red-300' : ''}`}
        {...props}
      />
      {fieldErrors[name] && <p className="mt-1 text-xs text-red-600">{fieldErrors[name]}</p>}
    </div>
  );

  return (
    <div className="min-h-[75vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-lg bg-white rounded-3xl border border-gray-100 shadow-soft p-8 sm:p-10">
        <div className="text-center mb-8">
          <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-primary-50 flex items-center justify-center shadow-inner">
            <Heart className="w-7 h-7 text-primary-500 fill-primary-100" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900">Tạo tài khoản LoveTee</h1>
          <p className="text-sm text-gray-500 mt-1">Mua sắm, theo dõi đơn hàng và nhận ưu đãi cặp đôi</p>
        </div>

        {formError && (
          <div className="mb-5 flex items-start gap-2 rounded-xl bg-red-50 border border-red-100 px-4 py-3 text-sm text-red-700">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        {/* Real Google Signup via Google Identity Services */}
        <div className="mb-6">
          <GoogleLogin
            text="signup_with"
            onCredentialSuccess={handleGoogleSuccess}
            onError={(msg) => setFormError(msg)}
            disabled={submitting}
          />

          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-gray-200" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-white px-3 text-gray-400 font-medium">Hoặc điền thông tin chi tiết</span>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {renderInput('fullName', 'Họ và tên *', { autoComplete: 'name', placeholder: 'Nguyễn Văn A' })}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {renderInput('email', 'Email *', { type: 'email', autoComplete: 'email', placeholder: 'ban@example.com' })}
            {renderInput('phone', 'Số điện thoại *', { type: 'tel', autoComplete: 'tel', placeholder: '0912345678' })}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {renderInput('password', 'Mật khẩu *', { type: 'password', autoComplete: 'new-password' })}
            {renderInput('confirmPassword', 'Xác nhận mật khẩu *', { type: 'password', autoComplete: 'new-password' })}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="gender" className="block text-sm font-medium text-gray-700 mb-1.5">Giới tính</label>
              <select id="gender" name="gender" value={form.gender} onChange={handleChange} className="input-field">
                <option value="">Không chọn</option>
                <option value="male">Nam</option>
                <option value="female">Nữ</option>
                <option value="other">Khác</option>
              </select>
            </div>
            {renderInput('dob', 'Ngày sinh', { type: 'date' })}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="btn-primary w-full flex items-center justify-center gap-2 disabled:opacity-60 py-3 rounded-xl font-semibold mt-2"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            {submitting ? 'Đang tạo tài khoản...' : 'Đăng ký tài khoản'}
          </button>
        </form>

        {/* Security policy badge */}
        <div className="mt-6 rounded-2xl bg-gray-50 border border-gray-200/80 p-3 text-xs text-gray-600 flex items-start gap-2.5">
          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="font-semibold text-gray-800">Chính sách bảo mật phiên duy nhất</p>
            <p className="text-gray-500 leading-relaxed">
              Tài khoản được bảo vệ với phiên làm việc đơn trên trình duyệt, tự động kết thúc sau 20 phút không hoạt động để tránh rò rỉ dữ liệu.
            </p>
          </div>
        </div>

        <p className="mt-6 text-center text-sm text-gray-500">
          Đã có tài khoản?{' '}
          <Link to={loginLink} className="font-semibold text-primary-600 hover:text-primary-700">
            Đăng nhập
          </Link>
        </p>
      </div>
    </div>
  );
};

export default Register;
