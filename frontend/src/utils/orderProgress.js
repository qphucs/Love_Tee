/**
 * Progress of an order through its statuses: Chờ xác nhận → Đã xác nhận → Đang giao → Hoàn thành.
 * A cancelled or refunded order leaves the line: it has no current step.
 */
export const ORDER_STEPS = [
  { code: 'pending', label: 'Chờ xác nhận' },
  { code: 'confirmed', label: 'Đã xác nhận' },
  { code: 'shipping', label: 'Đang giao' },
  { code: 'completed', label: 'Hoàn thành' },
];

const ENDED = { cancelled: 'Đã hủy', refunded: 'Đã hoàn tiền' };

/**
 * @param {string} invoiceStatus code of the invoice status
 * @returns {{ ended: string|null, current: number, steps: Array<{ code, label, state: 'done' | 'active' | 'upcoming' }> }}
 * ended = label of "Đã hủy" / "Đã hoàn tiền" (null when the order is on its way); current = index of the active step (-1 when ended).
 */
export const resolveOrderProgress = (invoiceStatus) => {
  const code = String(invoiceStatus || '').toLowerCase();
  if (ENDED[code]) {
    return { ended: ENDED[code], current: -1, steps: ORDER_STEPS.map((step) => ({ ...step, state: 'upcoming' })) };
  }
  // "processing" is no longer used: an older order in it shows as confirmed
  const found = ORDER_STEPS.findIndex((step) => step.code === (code === 'processing' ? 'confirmed' : code));
  const current = found < 0 ? 0 : found;
  const last = ORDER_STEPS.length - 1;
  return {
    ended: null,
    current,
    // the last step reached is a finished order: every step is done
    steps: ORDER_STEPS.map((step, index) => ({
      ...step,
      state: current === last || index < current ? 'done' : index === current ? 'active' : 'upcoming',
    })),
  };
};
