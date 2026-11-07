import { myOrdersApi } from '../services/myAccountApi';
import useCart from './useCart';
import useConfirm from './useConfirm';
import useToast from './useToast';

/**
 * "Mua lại": confirm, put the shirts / sets of an order back into the cart (today's price), refresh the cart badge,
 * then tell what was added and what was skipped (custom shirts, products no longer sold, not enough stock).
 */
const useReorder = () => {
  const confirm = useConfirm();
  const toast = useToast();
  const { refreshCart } = useCart();

  return async (order) => {
    let outcome = null;
    const ok = await confirm({
      title: `Mua lại đơn ${order.invoiceCode}?`,
      message: 'Các áo / set của đơn được thêm lại vào giỏ với giá hôm nay.',
      details: ['Áo custom, sản phẩm ngừng bán hoặc hết hàng sẽ được bỏ qua và báo lại cho bạn.'],
      confirmText: 'Thêm vào giỏ',
      onConfirm: async () => { outcome = await myOrdersApi.reorder(order.invoiceId); },
    });
    if (!ok || !outcome) return null;
    refreshCart();
    if (outcome.addedLines > 0) toast.success(`Đã thêm ${outcome.addedQuantity} sản phẩm vào giỏ hàng`);
    if (outcome.skipped.length > 0) {
      toast.warning(`Bỏ qua: ${outcome.skipped.map((line) => `${line.productName} (${line.reason})`).join('; ')}`, { duration: 9000 });
    }
    return outcome;
  };
};

export default useReorder;
