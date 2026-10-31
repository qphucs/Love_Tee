import { useCallback } from 'react';
import { adminProductApi } from '../services/adminApi';
import { formatNumber } from '../utils/numberFormat';
import useConfirm from './useConfirm';
import useToast from './useToast';

/**
 * "Xoá" = "Ngừng kinh doanh" of a product or a variant, and "Kinh doanh lại", through the shared confirmation box.
 * Discontinuing first asks the backend what would happen ("Số tồn của X SKU (tổng N sản phẩm) sẽ về 0") or which
 * pending online orders block it. changeStatus({ kind: 'product' | 'variant', id, code, name, isActive }) resolves to
 * true once the change is saved (a toast says so), false when cancelled or refused.
 */
const useProductStatusChange = () => {
  const confirm = useConfirm();
  const toast = useToast();

  return useCallback(async (target) => {
    const isProduct = target.kind === 'product';
    const what = isProduct ? 'sản phẩm' : 'biến thể';
    const discontinuing = Boolean(target.isActive);
    let check = null;
    if (discontinuing) {
      try {
        check = isProduct ? await adminProductApi.checkDiscontinue(target.id) : await adminProductApi.checkVariantDiscontinue(target.id);
      } catch (err) {
        toast.error(err.message);
        return false;
      }
    }
    let response = null;
    const ok = await confirm(discontinuing ? {
      title: `Ngừng kinh doanh ${target.code}?`,
      message: target.name,
      details: check?.blocked ? [] : [
        `Số tồn của ${formatNumber(check?.skuWithStock ?? 0)} SKU (tổng ${formatNumber(check?.units ?? 0)} sản phẩm) sẽ về 0 ở tất cả cửa hàng và kho.`,
        'Mỗi SKU còn hàng được ghi một dòng "Ngừng kinh doanh" vào lịch sử xuất nhập.',
        `${isProduct ? 'Sản phẩm và tất cả biến thể' : 'Biến thể'} biến mất khỏi cửa hàng và máy bán tại quầy; giỏ hàng đang chứa sẽ báo "Sản phẩm đã ngừng bán".`,
        'Dữ liệu và hoá đơn cũ vẫn được giữ nguyên (xoá mềm).',
      ],
      blocked: check?.blocked
        ? `Chưa thể ngừng kinh doanh: còn ${check.pendingInvoiceCodes.length} đơn online chưa xác nhận có ${what} này. Hãy xác nhận hoặc huỷ các đơn sau trước: ${check.pendingInvoiceCodes.join(', ')}`
        : null,
      confirmText: 'Ngừng kinh doanh',
      tone: 'danger',
      onConfirm: async () => {
        response = isProduct
          ? await adminProductApi.updateProductStatus(target.id, false)
          : await adminProductApi.updateVariantStatus(target.id, false);
      },
    } : {
      title: `Kinh doanh lại ${target.code}?`,
<<<<<<< HEAD
      message: `${target.name}\n${isProduct ? 'Sản phẩm và các biến thể' : 'Biến thể'} sẽ được bán lại với số tồn 0. Muốn bán, hãy lập phiếu nhập hàng ở mục Quản lý xuất nhập tồn.`,
=======
      message: `${target.name}\n${isProduct ? 'Sản phẩm và các biến thể' : 'Biến thể'} sẽ được bán lại với tồn kho 0. Muốn bán, hãy lập phiếu nhập kho ở mục Xuất nhập tồn.`,
>>>>>>> origin/feature/cart-checkout-invoice
      confirmText: 'Kinh doanh lại',
      onConfirm: async () => {
        response = isProduct
          ? await adminProductApi.updateProductStatus(target.id, true)
          : await adminProductApi.updateVariantStatus(target.id, true);
      },
    });
    if (!ok) return false;
    toast.success(response?.message || `${discontinuing ? 'Đã ngừng kinh doanh' : 'Đã kinh doanh lại'} ${target.code}`);
    return true;
  }, [confirm, toast]);
};

export default useProductStatusChange;
