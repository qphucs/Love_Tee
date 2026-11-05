import { ref, computed, watch, onMounted, toValue } from 'vue';
import { calculateVoucherDiscount, rankVouchers } from '../utils/voucherCalculator.js';

/**
 * Vue 3 Composable: useVoucherManager
 *
 * Manages voucher fetching, eligibility filtering, optimal discount calculations
 * for a dynamic cart total, and exposes a reactive `recommendedVoucher` for the UI.
 *
 * @param {import('vue').MaybeRefOrGetter<number>} cartTotal - Current cart order value (VNĐ)
 * @param {Object} [options]
 * @param {string} [options.apiEndpoint='/api/v1/me/vouchers'] - API URL to fetch vouchers
 * @param {import('vue').MaybeRefOrGetter<number>} [options.shippingFee=0] - Optional shipping fee
 * @param {boolean} [options.immediate=true] - Whether to fetch vouchers automatically on mount
 * @param {boolean} [options.autoApply=false] - Whether to automatically select the recommended voucher
 */
export function useVoucherManager(cartTotal, options = {}) {
  const {
    apiEndpoint = '/api/v1/me/vouchers',
    shippingFee = 0,
    immediate = true,
    autoApply = false,
  } = options;

  // State
  const vouchers = ref([]);
  const loading = ref(false);
  const error = ref(null);
  const selectedVoucher = ref(null);
  const voucherCodeInput = ref('');

  /**
   * Normalize and fetch user vouchers from backend API
   */
  const fetchVouchers = async () => {
    loading.value = true;
    error.value = null;

    try {
      const response = await fetch(apiEndpoint, {
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`HTTP error ${response.status}: Failed to fetch vouchers`);
      }

      const json = await response.json();
      const rawList = Array.isArray(json) ? json : json.data || json.items || [];

      vouchers.value = rawList.map((item) => ({
        id: item.voucherId || item.id,
        code: (item.code || '').trim().toUpperCase(),
        title: item.title || item.name || item.code,
        description: item.description || '',
        discountType: item.discountType || 'FIXED', // 'PERCENT' | 'FIXED' | 'FREE_SHIPPING'
        discountValue: Number(item.discountValue || 0),
        maxDiscountAmount: item.maxDiscountAmount ? Number(item.maxDiscountAmount) : null,
        minInvoiceValue: Number(item.minInvoiceValue || item.minOrderValue || 0),
        startDate: item.startDate || null,
        endDate: item.endDate || item.expiredAt || null,
        usageLeft: item.usageLeft !== undefined ? Number(item.usageLeft) : null,
        isActive: item.isActive !== false,
      }));
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Không thể tải danh sách voucher';
      vouchers.value = [];
    } finally {
      loading.value = false;
    }
  };

  /**
   * Calculate discount amount using pure logic
   */
  const calculateDiscount = (voucher, subtotal, shipFee = 0) => {
    return calculateVoucherDiscount(voucher, subtotal, shipFee);
  };

  /**
   * Computed list of all currently eligible vouchers, sorted by best discount first
   */
  const eligibleVouchers = computed(() => {
    const total = Math.max(0, Number(toValue(cartTotal)) || 0);
    const ship = Math.max(0, Number(toValue(shippingFee)) || 0);
    return rankVouchers(vouchers.value, total, ship);
  });

  /**
   * Reactive state: The top recommended voucher yielding the highest savings
   */
  const recommendedVoucher = computed(() => {
    if (eligibleVouchers.value.length === 0) return null;
    const best = eligibleVouchers.value[0];
    return {
      ...best,
      savingsBadge: `Giảm ${best.discountAmount.toLocaleString('vi-VN')}₫`,
      isBestDeal: true,
    };
  });

  /**
   * Discount amount of the currently active/selected voucher
   */
  const appliedDiscount = computed(() => {
    if (!selectedVoucher.value) return 0;
    const total = Math.max(0, Number(toValue(cartTotal)) || 0);
    const ship = Math.max(0, Number(toValue(shippingFee)) || 0);
    return calculateDiscount(selectedVoucher.value, total, ship);
  });

  /**
   * Final cart total after applying voucher discount
   */
  const finalTotal = computed(() => {
    const total = Math.max(0, Number(toValue(cartTotal)) || 0);
    const ship = Math.max(0, Number(toValue(shippingFee)) || 0);
    return Math.max(0, total + ship - appliedDiscount.value);
  });

  /**
   * Apply a voucher by its code or object
   */
  const applyVoucher = (target) => {
    const code = (typeof target === 'string' ? target : target?.code || '').trim().toUpperCase();
    if (!code) {
      return { success: false, message: 'Vui lòng nhập mã voucher' };
    }

    const total = Math.max(0, Number(toValue(cartTotal)) || 0);
    const ship = Math.max(0, Number(toValue(shippingFee)) || 0);

    const found = vouchers.value.find((v) => v.code === code);
    if (!found) {
      return { success: false, message: 'Mã voucher không tồn tại' };
    }

    if (total < (found.minInvoiceValue || 0)) {
      const diff = (found.minInvoiceValue || 0) - total;
      return {
        success: false,
        message: `Đơn hàng cần mua thêm ${diff.toLocaleString('vi-VN')}₫ để áp dụng mã này`,
      };
    }

    const discount = calculateDiscount(found, total, ship);
    if (discount <= 0) {
      return { success: false, message: 'Mã voucher không thể áp dụng cho đơn hàng này' };
    }

    selectedVoucher.value = {
      ...found,
      discountAmount: discount,
    };
    voucherCodeInput.value = found.code;

    return {
      success: true,
      message: `Áp dụng thành công mã ${found.code} (giảm ${discount.toLocaleString('vi-VN')}₫)`,
      voucher: selectedVoucher.value,
    };
  };

  /**
   * Apply the top recommended voucher directly
   */
  const applyRecommended = () => {
    if (!recommendedVoucher.value) return false;
    return applyVoucher(recommendedVoucher.value);
  };

  /**
   * Remove the applied voucher
   */
  const removeVoucher = () => {
    selectedVoucher.value = null;
    voucherCodeInput.value = '';
  };

  // Watch for cart changes and validate/auto-apply
  watch(
    () => [toValue(cartTotal), toValue(shippingFee)],
    () => {
      // Re-validate currently applied voucher
      if (selectedVoucher.value) {
        const total = Math.max(0, Number(toValue(cartTotal)) || 0);
        if (total < (selectedVoucher.value.minInvoiceValue || 0)) {
          selectedVoucher.value = null;
        }
      }

      // If autoApply is enabled and user doesn't have an active manual selection
      if (autoApply && !selectedVoucher.value && recommendedVoucher.value) {
        applyRecommended();
      }
    },
    { immediate: false }
  );

  onMounted(() => {
    if (immediate) {
      fetchVouchers().then(() => {
        if (autoApply && recommendedVoucher.value) {
          applyRecommended();
        }
      });
    }
  });

  return {
    // State
    vouchers,
    loading,
    error,
    selectedVoucher,
    voucherCodeInput,
    recommendedVoucher,
    eligibleVouchers,

    // Computed totals
    appliedDiscount,
    finalTotal,

    // Actions
    fetchVouchers,
    applyVoucher,
    applyRecommended,
    removeVoucher,
    calculateDiscount,
  };
}

export default useVoucherManager;
