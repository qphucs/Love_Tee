// Labels shared by the invoice screens of the admin and the store counter.
export const CHANNEL_LABELS = { online: 'Online', pos: 'Tại quầy' };

export const PAYMENT_METHOD_LABELS = {
  cod: 'Thanh toán khi nhận hàng',
  cash: 'Tiền mặt',
  bank_transfer: 'Chuyển khoản',
  card_pos: 'Thẻ (máy POS)',
  vnpay: 'VNPay',
  momo: 'MoMo',
  wallet: 'Ví LoveTee',
  exchange: 'Đổi hàng (giá trị hàng trả)',
};

export const PAYMENT_TX_STATUS = { pending: 'Chờ thanh toán', success: 'Thành công', failed: 'Thất bại', refunded: 'Đã hoàn' };
