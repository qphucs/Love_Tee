// Invoice statuses (invoices.invoice_status) with labels and badge colours.
export const INVOICE_STATUS = {
  pending: { label: 'Chờ xác nhận', badge: 'bg-amber-100 text-amber-700', dot: 'bg-amber-500' },
  confirmed: { label: 'Đã xác nhận', badge: 'bg-blue-100 text-blue-700', dot: 'bg-blue-500' },
  processing: { label: 'Đang xử lý', badge: 'bg-indigo-100 text-indigo-700', dot: 'bg-indigo-500' },
  shipping: { label: 'Đang giao', badge: 'bg-purple-100 text-purple-700', dot: 'bg-purple-500' },
  completed: { label: 'Hoàn thành', badge: 'bg-green-100 text-green-700', dot: 'bg-green-600' },
  cancelled: { label: 'Đã hủy', badge: 'bg-red-100 text-red-700', dot: 'bg-red-500' },
  refunded: { label: 'Đã hoàn tiền', badge: 'bg-gray-100 text-gray-600', dot: 'bg-gray-400' },
};

export const PAYMENT_STATUS = {
  unpaid: 'Chưa thanh toán',
  partial: 'Thanh toán một phần',
  paid: 'Đã thanh toán',
  refunded: 'Đã hoàn tiền',
};

export const invoiceStatusLabel = (status) => INVOICE_STATUS[status]?.label || status;
