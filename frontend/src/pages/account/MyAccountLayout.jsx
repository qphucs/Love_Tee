import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Copy, Heart, Info } from 'lucide-react';
import { ROLES } from '../../utils/constants';
import useAuth from '../../hooks/useAuth';
import { coupleApi } from '../../services/coupleApi';
import { assetUrl } from '../../services/apiClient';
import { copyText } from '../../utils/shareText';
import { ACCOUNT_MENU, currentAccountItem } from './accountMenu';
import PageHero from '../../components/layout/PageHero';
import PageContainer from '../../components/layout/PageContainer';

/** Profile picture or the initials of the name. */
export const ProfileAvatar = ({ name, url, size = 56, className = '' }) => {
  const initials = (name || '?').trim().split(/\s+/).slice(-2).map((word) => word.charAt(0)).join('').toUpperCase();
  return url ? (
    <img src={assetUrl(url)} alt="" className={`rounded-full object-cover bg-warm-100 ${className}`} style={{ width: size, height: size }} />
  ) : (
    <span className={`rounded-full bg-primary-600 text-cream font-bold flex items-center justify-center ${className}`}
      style={{ width: size, height: size, fontSize: size * 0.36 }} aria-hidden="true">{initials}</span>
  );
};

/** Avatar, name, ID LoveTee (copy) and "Đang bên nhau X ngày" when in a couple. */
const UserCard = ({ user, loveDays }) => (
  <div className="flex items-center gap-3 p-4">
    <ProfileAvatar name={user?.fullName} url={user?.avatarUrl} size={52} />
    <div className="min-w-0">
      <p className="font-semibold text-warm-900 truncate">{user?.fullName}</p>
      {user?.loveId && (
        <button type="button" onClick={() => copyText(user.loveId, `Đã sao chép ${user.loveId}`)}
          className="mt-0.5 inline-flex items-center gap-1 text-xs font-mono text-warm-600 hover:text-primary-600" title="Sao chép ID LoveTee">
          {user.loveId} <Copy className="w-3 h-3" aria-hidden="true" />
        </button>
      )}
      {loveDays != null && (
        <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-primary-700 bg-primary-50 rounded-full px-2 py-0.5">
          <Heart className="w-3 h-3 fill-primary-300" aria-hidden="true" /> Đang bên nhau {loveDays} ngày
        </p>
      )}
    </div>
  </div>
);

/**
 * Account signed up with Google: no password yet (needed to confirm phone / email / wallet changes) and no phone
 * (needed for delivery and to pair as a couple). Tells what to complete, in that order.
 */
const CompleteAccountNotice = ({ user, pathname }) => {
  if (user?.role !== ROLES.CUSTOMER) return null;
  const needsPassword = user.hasPassword === false;
  const needsPhone = !user.phone;
  if (!needsPassword && !needsPhone) return null;
  const step = needsPassword
    ? { to: '/me/password', text: needsPhone
      ? 'Bạn đăng nhập bằng Google. Hãy đặt mật khẩu, rồi bổ sung số điện thoại trong Hồ sơ để nhận hàng và ghép đôi.'
      : 'Bạn đăng nhập bằng Google. Đặt thêm mật khẩu để xác nhận các thay đổi quan trọng (SĐT, email, ví).', action: 'Đặt mật khẩu' }
    : { to: '/me/profile', text: 'Bổ sung số điện thoại để nhận hàng và ghép đôi.', action: 'Bổ sung SĐT' };
  if (pathname.startsWith(step.to)) return null;
  return (
    <div className="mb-5 flex flex-col sm:flex-row sm:items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      <Info className="w-4 h-4 shrink-0 hidden sm:block" aria-hidden="true" />
      <span className="flex-1">{step.text}</span>
      <Link to={step.to} className="self-start sm:self-auto font-semibold text-primary-700 hover:text-primary-800 whitespace-nowrap">{step.action} →</Link>
    </div>
  );
};

/** One menu entry; the active one gets the sliding indicator (shared layoutId). */
const MenuLink = ({ item, active }) => {
  const Icon = item.icon;
  if (item.soon) {
    return (
      <span className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-warm-400 cursor-not-allowed" aria-disabled="true">
        <Icon className="w-[18px] h-[18px]" aria-hidden="true" />
        <span className="flex-1 text-[15px]">{item.label}</span>
        <span className="text-[10px] font-semibold uppercase tracking-wide bg-warm-100 text-warm-500 rounded-full px-2 py-0.5">Sắp có</span>
      </span>
    );
  }
  return (
    <NavLink to={item.to} end={item.end}
      className={`relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors ${
        active ? 'bg-primary-50 font-semibold text-primary-700 before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:rounded-full before:bg-primary-600' : 'text-warm-700 hover:bg-warm-50 hover:text-ink'}`}>
      <Icon className="relative w-[18px] h-[18px]" aria-hidden="true" />
      <span className="relative flex-1">{item.label}</span>
    </NavLink>
  );
};

const Menu = ({ current }) => (
  <nav aria-label="Tài khoản của tôi" className="p-2 space-y-4">
    {ACCOUNT_MENU.map((section) => (
      <div key={section.group || 'other'}>
        {section.group && <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-warm-400">{section.group}</p>}
        <div className="space-y-0.5">
          {section.items.map((item) => <MenuLink key={item.key} item={item} active={current?.key === item.key} />)}
        </div>
      </div>
    ))}
  </nav>
);

/** Phones: /me is a list of cards; each entry opens its own page with "back". */
const MobileMenu = ({ user, loveDays }) => (
  <div className="space-y-4 lg:hidden">
    <div className="bg-white rounded-xl border border-warm-200"><UserCard user={user} loveDays={loveDays} /></div>
    {ACCOUNT_MENU.map((section) => (
      <div key={section.group || 'other'}>
        {section.group && <p className="px-1 pb-1.5 text-xs font-semibold uppercase tracking-wider text-warm-500">{section.group}</p>}
        <div className="bg-white rounded-xl border border-warm-200 divide-y divide-warm-100 overflow-hidden">
          {section.items.map((item) => {
            const Icon = item.icon;
            const body = (
              <>
                <span className="w-9 h-9 rounded-xl bg-primary-50 text-primary-600 flex items-center justify-center"><Icon className="w-[18px] h-[18px]" /></span>
                <span className="flex-1 text-[15px] text-warm-900">{item.label}</span>
                {item.soon ? <span className="text-[11px] text-warm-400">Sắp có</span> : <ChevronRight className="w-4 h-4 text-warm-400" />}
              </>
            );
            return item.soon
              ? <div key={item.key} className="flex items-center gap-3 px-4 py-3 opacity-60">{body}</div>
              // on phones /me is this menu, so the overview opens at its own address
              : <Link key={item.key} to={item.key === 'overview' ? '/me/overview' : item.to} className="flex items-center gap-3 px-4 py-3 active:bg-warm-50">{body}</Link>;
          })}
        </div>
      </div>
    ))}
  </div>
);

/**
 * /me — "Tài khoản của tôi". Desktop: user card and grouped menu on the left, the chosen section on the right (fades in). Phones: /me is the menu; a section page has a "back" link.
 */
const MyAccountLayout = () => {
  const { user } = useAuth();
  const location = useLocation();
  const [loveDays, setLoveDays] = useState(null);
  const current = currentAccountItem(location.pathname);
  const atRoot = location.pathname === '/me' || location.pathname === '/me/';

  useEffect(() => {
    let cancelled = false;
    coupleApi.getMyCouple()
      .then((couple) => { if (!cancelled) setLoveDays(couple?.status === 'active' ? couple.loveDays ?? null : null); })
      .catch(() => { if (!cancelled) setLoveDays(null); });
    return () => { cancelled = true; };
  }, []);

  return (
    <div className="min-h-[70vh]">
      <PageHero eyebrow={current?.label || 'Tài khoản'} title="Tài khoản của tôi" compact />
      <PageContainer className="py-8 sm:py-10">
        <div className="grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] gap-8 items-start">
          <aside className="hidden lg:block sticky top-24 rounded-xl border border-warm-200 bg-white">
            <UserCard user={user} loveDays={loveDays} />
            <div className="border-t border-warm-100" />
            <Menu current={current} />
          </aside>

          <main className="min-w-0">
            <CompleteAccountNotice user={user} pathname={location.pathname} />
            {atRoot && <MobileMenu user={user} loveDays={loveDays} />}
            {!atRoot && (
              <Link to="/me" className="lg:hidden inline-flex items-center gap-1 mb-3 text-sm font-medium text-warm-700 hover:text-primary-600">
                <ChevronLeft className="w-4 h-4" /> Tài khoản của tôi
              </Link>
            )}
            <div key={location.pathname} className={`animate-fade-in ${atRoot ? 'hidden lg:block' : ''}`}>
              <Outlet />
            </div>
          </main>
        </div>
      </PageContainer>
    </div>
  );
};

export default MyAccountLayout;
