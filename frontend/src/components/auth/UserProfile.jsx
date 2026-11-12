import { useState, useEffect, useCallback } from 'react';
import { User, Mail, ShieldCheck, RefreshCw, LogOut, Heart, Clock, AlertCircle, Loader2 } from 'lucide-react';
import useAuth from '../../hooks/useAuth';
import {
  fetchUserProfile,
  getStoredTokens,
  isTokenExpired,
  refreshAccessToken,
  clearStoredTokens,
} from '../../services/googleOAuthService';

/**
 * UserProfile Component
 * Fetches and displays the authenticated user's name, email, and photo
 * using the tokens obtained from the Google OAuth service.
 */
export function UserProfile({ accessToken: customAccessToken, className = '', onLogout }) {
  const { user: authUser, logout } = useAuth();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [tokenInfo, setTokenInfo] = useState(null);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const storedTokens = getStoredTokens();
      setTokenInfo(storedTokens);

      // If user is logged in through app context, initialize default state
      if (authUser?.email) {
        setProfile({
          name: authUser.fullName || authUser.name,
          email: authUser.email,
          picture: authUser.avatarUrl || authUser.picture,
          role: authUser.role || 'customer',
          totalPoints: authUser.totalPoints || 0,
          customerCode: authUser.customerCode || 'CUS-GGL',
        });
      }

      // Fetch fresh profile from Google API using customAccessToken or stored OAuth access token
      const activeToken = customAccessToken || storedTokens?.access_token;
      if (activeToken) {
        try {
          const googleUser = await fetchUserProfile(activeToken);
          setProfile((prev) => ({
            ...prev,
            name: googleUser.name || googleUser.given_name || prev?.name,
            email: googleUser.email || prev?.email,
            picture: googleUser.picture || prev?.picture,
            googleSub: googleUser.sub,
          }));
        } catch (googleErr) {
          console.warn('[UserProfile] Could not fetch live Google userinfo:', googleErr);
        }
      }
    } catch (err) {
      setError(err?.message || 'Không thể tải thông tin hồ sơ.');
    } finally {
      setLoading(false);
    }
  }, [authUser, customAccessToken]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const handleManualRefreshToken = async () => {
    setRefreshing(true);
    setError('');
    try {
      const stored = getStoredTokens();
      if (!stored?.refresh_token) {
        throw new Error('Chưa có Refresh Token để gia hạn phiên.');
      }
      const refreshed = await refreshAccessToken(stored.refresh_token);
      setTokenInfo(refreshed);
      await loadProfile();
    } catch (err) {
      setError(err?.message || 'Làm mới token thất bại.');
    } finally {
      setRefreshing(false);
    }
  };

  const handleSignOut = () => {
    clearStoredTokens();
    if (logout) logout();
    onLogout?.();
  };

  if (loading) {
    return (
      <div className={`p-8 bg-white rounded-3xl border border-gray-100 shadow-soft flex items-center justify-center ${className}`}>
        <Loader2 className="w-6 h-6 animate-spin text-primary-600" />
        <span className="ml-3 text-sm font-medium text-gray-600">Đang tải thông tin tài khoản Google...</span>
      </div>
    );
  }

  const name = profile?.name || authUser?.fullName || 'Người dùng LoveTee';
  const email = profile?.email || authUser?.email || 'Chưa liên kết email';
  const picture = profile?.picture || authUser?.avatarUrl;
  const isExpired = isTokenExpired(60);

  return (
    <div className={`bg-white rounded-3xl border border-gray-100 shadow-soft overflow-hidden ${className}`}>
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-primary-600 to-rose-500 h-24 sm:h-28 relative">
        <div className="absolute top-3 right-4 flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 backdrop-blur-md text-white text-xs font-medium">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />
          <span>Google OAuth 2.0</span>
        </div>
      </div>

      {/* Main Profile Info */}
      <div className="px-6 pb-6 pt-0 relative">
        <div className="flex flex-col sm:flex-row items-center sm:items-end justify-between -mt-12 sm:-mt-14 mb-4 gap-4">
          <div className="relative group">
            {picture ? (
              <img
                src={picture}
                alt={name}
                className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl sm:rounded-3xl border-4 border-white shadow-md object-cover bg-gray-100"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl sm:rounded-3xl border-4 border-white shadow-md bg-primary-50 text-primary-600 flex items-center justify-center font-bold text-3xl">
                {name.charAt(0).toUpperCase()}
              </div>
            )}
            <div className="absolute -bottom-1 -right-1 p-1 bg-white rounded-full shadow-xs">
              <div className="w-4 h-4 bg-emerald-500 rounded-full border-2 border-white" title="Trạng thái hoạt động" />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleManualRefreshToken}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50 transition shadow-xs disabled:opacity-60"
              title="Kiểm tra & Làm mới Access Token"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-primary-600 ${refreshing ? 'animate-spin' : ''}`} />
              <span>{refreshing ? 'Đang làm mới...' : 'Làm mới Token'}</span>
            </button>

            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gray-100 hover:bg-red-50 text-gray-700 hover:text-red-600 text-xs font-semibold transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Đăng xuất</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="mb-4 flex items-center gap-2 rounded-xl bg-red-50 border border-red-100 p-3 text-xs text-red-700">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-xl font-bold text-gray-900">{name}</h2>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-primary-50 text-primary-700 text-xs font-semibold">
              <Heart className="w-3 h-3 fill-primary-600 text-primary-600" /> Thành viên LoveTee
            </span>
          </div>

          <div className="flex items-center gap-2 text-sm text-gray-600">
            <Mail className="w-4 h-4 text-gray-400" />
            <span>{email}</span>
          </div>
        </div>

        {/* OAuth 2.0 Token Health Card */}
        <div className="mt-6 rounded-2xl bg-gray-50 border border-gray-200/80 p-4 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-gray-700 flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-primary-600" /> Trạng thái phiên Google OAuth:
            </span>
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-semibold text-[11px] ${
                isExpired
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-emerald-100 text-emerald-800'
              }`}
            >
              {isExpired ? 'Cần làm mới' : 'Đang hoạt động (Tự động gia hạn)'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-gray-600">
            <div className="bg-white p-2.5 rounded-xl border border-gray-200/70">
              <p className="text-[11px] text-gray-400">Thời hạn Access Token:</p>
              <p className="font-mono font-medium text-gray-800 mt-0.5">
                {tokenInfo?.expires_at
                  ? new Date(tokenInfo.expires_at).toLocaleTimeString('vi-VN')
                  : '3600 giây (1 giờ)'}
              </p>
            </div>
            <div className="bg-white p-2.5 rounded-xl border border-gray-200/70">
              <p className="text-[11px] text-gray-400">Cơ chế Refresh Token:</p>
              <p className="font-medium text-emerald-700 mt-0.5 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> Tự động duy trì đăng nhập
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default UserProfile;
