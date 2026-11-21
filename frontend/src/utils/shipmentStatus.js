/**
 * Shipment Tracking Steps and Status Resolver
 */

export const SHIPMENT_STEPS = [
  {
    key: 'processing',
    step: 1,
    label: 'Đang xử lý',
    description: 'Đơn hàng đã được xác nhận và đang đóng gói tại kho',
  },
  {
    key: 'shipped',
    step: 2,
    label: 'Đang giao hàng',
    description: 'Bưu tá đã lấy hàng và đang trên đường vận chuyển',
  },
  {
    key: 'delivered',
    step: 3,
    label: 'Đã giao hàng',
    description: 'Kiện hàng đã giao thành công đến người nhận',
  },
];

/**
 * Resolves shipment tracking progress based on backend invoice/shipping data
 * @param {Object} invoice
 * @returns {{ currentStep: number, isCancelled: boolean, progressPercent: number, activeStepKey: string, statusText: string, steps: Array }}
 */
export function resolveShipmentProgress(invoice = {}) {
  const invoiceStatus = String(invoice.invoiceStatus || '').toLowerCase();
  const shippingStatus = String(invoice.shippingStatus || '').toLowerCase();

  const isCancelled = ['cancelled', 'canceled', 'refunded'].includes(invoiceStatus);

  if (isCancelled) {
    return {
      currentStep: 0,
      isCancelled: true,
      progressPercent: 0,
      activeStepKey: 'cancelled',
      statusText: invoiceStatus === 'refunded' ? 'Đã hoàn tiền'
        : shippingStatus === 'returned' ? 'Giao không thành công, hàng đã về cửa hàng' : 'Đơn hàng đã hủy',
      steps: SHIPMENT_STEPS.map((s) => ({ ...s, status: 'cancelled' })),
    };
  }

  // Waiting for the shop (or for the bank transfer): nothing is packed yet
  if (invoiceStatus === 'pending') {
    return {
      currentStep: 0,
      isCancelled: false,
      progressPercent: 0,
      activeStepKey: 'pending',
      statusText: 'Chờ xác nhận',
      steps: SHIPMENT_STEPS.map((s) => ({ ...s, status: 'upcoming' })),
    };
  }

  // Determine current step index (1: Processing, 2: Shipped, 3: Delivered)
  let currentStep = 1;
  let activeStepKey = 'processing';
  let progressPercent = 16;

  // Delivered
  if (
    shippingStatus === 'delivered' ||
    shippingStatus === 'completed' ||
    invoiceStatus === 'completed'
  ) {
    currentStep = 3;
    activeStepKey = 'delivered';
    progressPercent = 100;
  }
  // Shipped / In Transit
  else if (
    shippingStatus === 'shipped' ||
    shippingStatus === 'shipping' ||
    shippingStatus === 'delivering' ||
    shippingStatus === 'in_transit' ||
    invoiceStatus === 'shipping'
  ) {
    currentStep = 2;
    activeStepKey = 'shipped';
    progressPercent = 58;
  }
  // Processing
  else {
    currentStep = 1;
    activeStepKey = 'processing';
    progressPercent = 16;
  }

  const steps = SHIPMENT_STEPS.map((s) => {
    let status = 'upcoming';
    if (s.step < currentStep) status = 'completed';
    else if (s.step === currentStep) status = 'active';

    return {
      ...s,
      status, // 'completed' | 'active' | 'upcoming'
    };
  });

  const activeStepObj = SHIPMENT_STEPS.find((s) => s.step === currentStep);

  return {
    currentStep,
    isCancelled: false,
    progressPercent,
    activeStepKey,
    statusText: activeStepObj ? activeStepObj.label : 'Đang xử lý',
    steps,
  };
}
