import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import useAuth from './useAuth';
import useConfirm from './useConfirm';
import toast from '../components/feedback/toastStore';

/**
 * Sign out after "Bạn có chắc muốn đăng xuất?" (every area: shop, staff, admin, POS app).
 * signOut({ to, details }): details = what will be lost (e.g. the POS cart, the open shift), shown in the box.
 */
const useLogout = () => {
  const { logout } = useAuth();
  const confirm = useConfirm();
  const navigate = useNavigate();

  return useCallback(async ({ to = '/login', details = [] } = {}) => {
    const ok = await confirm({
      title: 'Đăng xuất?',
      message: 'Bạn có chắc muốn đăng xuất?',
      details,
      confirmText: 'Đăng xuất',
      tone: details.length ? 'warning' : 'default',
    });
    if (!ok) return false;
    logout();
    toast.success('Đã đăng xuất');
    navigate(to, { replace: true });
    return true;
  }, [confirm, logout, navigate]);
};

export default useLogout;
