import { useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldCheck,
  Mail,
  Copy,
  Check,
  LogOut,
  User as UserIcon,
  Sparkles,
  ExternalLink,
  Heart,
  RefreshCw,
} from 'lucide-react';
import useAuth from '../../hooks/useAuth';
import { assetUrl } from '../../services/apiClient';
import { copyText } from '../../utils/shareText';

const GoogleGIcon = ({ className = 'w-4 h-4' }) => (
  <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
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

const ROLE_LABELS = {
  admin: 'Quản trị viên',
  staff: 'Thu ngân POS',
  customer: 'Khách hàng',
};

/**
 * UserProfile component
 *
 * Retrieves and displays the authenticated user's Google account name, email,
 * and profile picture with Google Identity verification details while matching
 * LoveTee's warm, modern design language.
 *
 * Props:
 * - user: optional user object override (defaults to current user from useAuth())
 * - variant: 'card' (default) | 'compact' | 'inline'
 * - showActions: boolean (default true) - whether to display action buttons (settings, logout)
 * - showMeta: boolean (default true) - whether to display LoveTee couple/points metadata
 * - onLogout: custom logout callback override
 * - className: additional wrapper classes
 */
export function UserProfile({
  user: propUser,
  variant = 'card',
  showActions = true,
  showMeta = true,
  onLogout,
  className = '',
}) {
  const auth = useAuth();
  const currentUser = propUser || auth?.user;
  const logout = onLogout || auth?.logout;
  const refreshUser = auth?.refreshUser;

  const [copiedEmail, setCopiedEmail] = useState(false);
  const [copiedLoveId, setCopiedLoveId] = useState(false);
  const [imgError, setImgError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const handleCopyEmail = useCallback(async () => {
    if (!currentUser?.email) return;
    await copyText(currentUser.email, 'Đã sao chép email');
    setCopiedEmail(true);
    setTimeout(() => setCopiedEmail(false), 2000);
  }, [currentUser?.email]);

  const handleCopyLoveId = useCallback(async () => {
    if (!currentUser?.loveId) return;
    await copyText(currentUser.loveId, `Đã sao chép ${currentUser.loveId}`);
    setCopiedLoveId(true);
    setTimeout(() => setCopiedLoveId(false), 2000);
  }, [currentUser?.loveId]);

  const handleRefresh = async () => {
    if (!refreshUser || refreshing) return;
    setRefreshing(true);
    try {
      await refreshUser();
    } finally {
      setRefreshing(false);
    }
  };

  if (!currentUser) {
    return (
      <div
        className={`bg-white rounded-3xl border border-warm-100 p-6 text-center shadow-soft ${className}`}
      >
        <div className="w-12 h-12 mx-auto mb-3 rounded-2xl bg-warm-50 text-warm-400 flex items-center justify-center">
          <UserIcon className="w-6 h-6" />
        </div>
        <p className="font-semibold text-warm-900 text-sm">Chưa đăng nhập</p>
        <p className="text-xs text-warm-500 mt-1 mb-4">
          Vui lòng đăng nhập bằng Google hoặc tài khoản LoveTee để xem thông tin hồ sơ.
        </p>
        <Link
          to="/login"
          className="btn-primary inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold"
        >
          <GoogleGIcon className="w-3.5 h-3.5" />
          <span>Đăng nhập ngay</span>
        </Link>
      </div>
    );
  }

  const displayName = currentUser.fullName || currentUser.name || 'Người dùng LoveTee';
  const displayEmail = currentUser.email || '';
  const avatarUrl = currentUser.avatarUrl || currentUser.picture;
  const isGoogleAccount = Boolean(
    currentUser.googleSub ||
      currentUser.provider === 'google' ||
      displayEmail.endsWith('@gmail.com') ||
      avatarUrl?.includes('googleusercontent.com')
  );

  // Initials fallback
  const initials = displayName
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((word) => word.charAt(0))
    .join('')
    .toUpperCase() || '?';

  // 1. INLINE VARIANT: Simple chip/badge
  if (variant === 'inline') {
    return (
      <div
        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white border border-warm-200/80 shadow-xs ${className}`}
      >
        <div className="relative w-6 h-6 rounded-full overflow-hidden bg-warm-100 shrink-0">
          {avatarUrl && !imgError ? (
            <img
              src={assetUrl(avatarUrl)}
              alt={displayName}
              onError={() => setImgError(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <span className="w-full h-full flex items-center justify-center text-[10px] font-bold text-primary-700 bg-primary-50">
              {initials}
            </span>
          )}
          {isGoogleAccount && (
            <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-white flex items-center justify-center shadow-xs">
              <GoogleGIcon className="w-2 h-2" />
            </span>
          )}
        </div>
        <span className="text-xs font-semibold text-warm-900 max-w-[120px] truncate">{displayName}</span>
        {isGoogleAccount && (
          <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-blue-50 text-blue-700 font-medium border border-blue-100/60">
            Google
          </span>
        )}
      </div>
    );
  }

  // 2. COMPACT VARIANT: Clean row for dropdowns/sidebars
  if (variant === 'compact') {
    return (
      <div className={`p-4 bg-white rounded-2xl border border-warm-100 shadow-soft flex items-center gap-3.5 ${className}`}>
        <div className="relative shrink-0">
          <div className="w-12 h-12 rounded-full overflow-hidden ring-2 ring-primary-100 bg-warm-100 shadow-xs">
            {avatarUrl && !imgError ? (
              <img
                src={assetUrl(avatarUrl)}
                alt={displayName}
                onError={() => setImgError(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="w-full h-full flex items-center justify-center text-sm font-bold text-white bg-gradient-to-br from-primary-400 to-pinky-300">
                {initials}
              </span>
            )}
          </div>
          {isGoogleAccount && (
            <div
              className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-white p-0.5 shadow-sm ring-1 ring-gray-100 flex items-center justify-center"
              title="Tài khoản Google đã xác thực"
            >
              <GoogleGIcon className="w-3.5 h-3.5" />
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <p className="text-sm font-bold text-warm-900 truncate">{displayName}</p>
            {isGoogleAccount && (
              <ShieldCheck className="w-3.5 h-3.5 text-blue-600 shrink-0" title="Google Verified" />
            )}
          </div>
          <p className="text-xs text-warm-500 truncate flex items-center gap-1 mt-0.5">
            <Mail className="w-3 h-3 shrink-0 text-warm-400" />
            <span className="truncate">{displayEmail}</span>
          </p>
        </div>

        {showActions && (
          <Link
            to="/me/profile"
            className="p-2 rounded-xl text-warm-400 hover:text-primary-600 hover:bg-warm-50 transition"
            title="Quản lý hồ sơ"
          >
            <ExternalLink className="w-4 h-4" />
          </Link>
        )}
      </div>
    );
  }

  // 3. FULL CARD VARIANT (Default)
  return (
    <div
      className={`relative overflow-hidden bg-white rounded-3xl border border-warm-100/90 shadow-soft p-6 sm:p-7 ${className}`}
    >
      {/* Top Background Gradient Aura */}
      <div
        className="absolute top-0 left-0 right-0 h-24 bg-gradient-to-r from-primary-50/80 via-rose-50/60 to-amber-50/40 pointer-events-none"
        aria-hidden="true"
      />

      <div className="relative space-y-5">
        {/* Header Header & Badges */}
        <div className="flex items-center justify-between">
          {isGoogleAccount ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/95 border border-blue-100 text-blue-700 text-xs font-semibold shadow-xs">
              <GoogleGIcon className="w-3.5 h-3.5 shrink-0" />
              <span>Tài khoản Google đã xác thực</span>
              <ShieldCheck className="w-3.5 h-3.5 text-blue-600 shrink-0" />
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/95 border border-warm-200 text-warm-700 text-xs font-semibold shadow-xs">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>Tài khoản LoveTee</span>
            </span>
          )}

          {refreshUser && (
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              className="p-1.5 rounded-xl bg-white/90 border border-warm-200/60 text-warm-500 hover:text-primary-600 hover:bg-warm-50 transition shadow-xs disabled:opacity-50"
              title="Làm mới thông tin tài khoản"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-primary-600' : ''}`} />
            </button>
          )}
        </div>

        {/* Profile Identity Section */}
        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 sm:gap-5 text-center sm:text-left">
          {/* Picture / Avatar */}
          <div className="relative shrink-0">
            <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full overflow-hidden ring-4 ring-white shadow-md bg-warm-100">
              {avatarUrl && !imgError ? (
                <img
                  src={assetUrl(avatarUrl)}
                  alt={displayName}
                  onError={() => setImgError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-xl sm:text-2xl font-extrabold text-white bg-gradient-to-br from-primary-500 via-rose-400 to-pinky-300">
                  {initials}
                </div>
              )}
            </div>

            {/* Google Badge on Picture */}
            {isGoogleAccount && (
              <div
                className="absolute bottom-0 right-0 w-7 h-7 rounded-full bg-white p-1 shadow-md ring-2 ring-white flex items-center justify-center"
                title="Đã đồng bộ ảnh từ tài khoản Google"
              >
                <GoogleGIcon className="w-4 h-4" />
              </div>
            )}
          </div>

          {/* User Details */}
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
              <h3 className="text-lg sm:text-xl font-bold text-warm-900 truncate">
                {displayName}
              </h3>
              <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-primary-50 text-primary-700 border border-primary-100">
                {ROLE_LABELS[currentUser.role] || currentUser.role || 'Thành viên'}
              </span>
            </div>

            {/* Email with copy button */}
            <div className="inline-flex items-center gap-1.5 text-xs sm:text-sm text-warm-600 font-medium">
              <Mail className="w-4 h-4 text-warm-400 shrink-0" />
              <span className="truncate max-w-[220px] sm:max-w-[280px]">{displayEmail}</span>
              <button
                type="button"
                onClick={handleCopyEmail}
                className="p-1 rounded-lg text-warm-400 hover:text-warm-700 hover:bg-warm-100/80 transition"
                title={copiedEmail ? 'Đã sao chép' : 'Sao chép email'}
              >
                {copiedEmail ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            {/* Google ID sub or verification notice */}
            {isGoogleAccount && (
              <p className="text-[11px] text-warm-400 flex items-center justify-center sm:justify-start gap-1">
                <span>Xác thực bởi Google Identity Services</span>
                {currentUser.googleSub && (
                  <span className="font-mono text-[10px] text-warm-400/80">
                    (ID: {currentUser.googleSub.slice(0, 8)}...)
                  </span>
                )}
              </p>
            )}
          </div>
        </div>

        {/* LoveTee Metadata Grid (Love ID, Points, Active Status) */}
        {showMeta && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-2 border-t border-warm-100/90 text-xs">
            {currentUser.loveId ? (
              <div className="bg-warm-50/70 rounded-2xl p-3 border border-warm-100">
                <p className="text-[11px] text-warm-500 font-medium">ID LoveTee</p>
                <button
                  type="button"
                  onClick={handleCopyLoveId}
                  className="mt-0.5 font-mono font-bold text-warm-800 hover:text-primary-600 flex items-center gap-1"
                >
                  <span>{currentUser.loveId}</span>
                  {copiedLoveId ? (
                    <Check className="w-3 h-3 text-emerald-600" />
                  ) : (
                    <Copy className="w-3 h-3 opacity-60" />
                  )}
                </button>
              </div>
            ) : null}

            <div className="bg-warm-50/70 rounded-2xl p-3 border border-warm-100">
              <p className="text-[11px] text-warm-500 font-medium flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-amber-500" /> Điểm tích lũy
              </p>
              <p className="mt-0.5 font-bold text-warm-900">
                {currentUser.totalPoints || 0} <span className="text-[10px] text-warm-500 font-normal">điểm</span>
              </p>
            </div>

            <div className="bg-warm-50/70 rounded-2xl p-3 border border-warm-100 col-span-2 sm:col-span-1">
              <p className="text-[11px] text-warm-500 font-medium">Phiên đăng nhập</p>
              <p className="mt-0.5 font-semibold text-emerald-700 flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>Bảo mật đơn phiên</span>
              </p>
            </div>
          </div>
        )}

        {/* Action Controls */}
        {showActions && (
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-warm-100">
            <Link
              to="/me/profile"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-warm-700 bg-warm-50 hover:bg-warm-100/90 border border-warm-200/80 transition"
            >
              <Heart className="w-3.5 h-3.5 text-primary-500" />
              <span>Chỉnh sửa hồ sơ</span>
            </Link>

            {logout && (
              <button
                type="button"
                onClick={() => logout()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-red-600 hover:text-red-700 hover:bg-red-50 transition"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Đăng xuất</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default UserProfile;
