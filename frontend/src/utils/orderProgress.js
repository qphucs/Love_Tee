export const ORDER_STEPS = [
  { code: 'pending', label: 'Chờ xác nhận' },
  { code: 'confirmed', label: 'Đã xác nhận' },
  { code: 'processing', label: 'Đang xử lý' },
  { code: 'shipping', label: 'Đang giao' },
  { code: 'completed', label: 'Hoàn thành' },
];

const ENDED_LABELS = {
  cancelled: 'Đã hủy',
  refunded: 'Đã hoàn tiền',
};

/**
 * Resolves the step-by-step progress of an order for OrderProgress.
 *
 * @param {string} status
 * @returns {{ ended: string|null, steps: Array<{ code: string, label: string, state: 'done'|'active'|'upcoming' }> }}
 */
export function resolveOrderProgress(status) {
  const normalized = typeof status === 'string' ? status.trim().toLowerCase() : '';

  if (ENDED_LABELS[normalized]) {
    return {
      ended: ENDED_LABELS[normalized],
      steps: ORDER_STEPS.map((step) => ({ ...step, state: 'upcoming' })),
    };
  }

  if (normalized === 'completed') {
    return {
      ended: null,
      steps: ORDER_STEPS.map((step) => ({ ...step, state: 'done' })),
    };
  }

  const foundIndex = ORDER_STEPS.findIndex((step) => step.code === normalized);
  const activeIndex = foundIndex >= 0 ? foundIndex : 0;

  return {
    ended: null,
    steps: ORDER_STEPS.map((step, index) => ({
      ...step,
      state: index < activeIndex ? 'done' : index === activeIndex ? 'active' : 'upcoming',
    })),
  };
}

export default resolveOrderProgress;
