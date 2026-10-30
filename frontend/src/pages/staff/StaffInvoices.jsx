import InvoiceBoard from '../../components/invoices/InvoiceBoard';
import { staffInvoiceApi } from '../../services/storeApi';

/** /staff/invoices — online orders and the POS invoices of the own store; no refund (admin only). */
const StaffInvoices = () => (
  <InvoiceBoard
    api={staffInvoiceApi}
    defaultChannel="pos"
    title="Hóa đơn"
    description="Xử lý đơn online theo thứ tự: chờ xác nhận → đã xác nhận → đang xử lý → đang giao → hoàn thành. Bạn chỉ xem được các hóa đơn do chính bạn bán; hoàn tiền chỉ quản trị viên làm."
  />
);

export default StaffInvoices;
