import InvoiceBoard from '../../components/invoices/InvoiceBoard';
import { staffInvoiceApi } from '../../services/storeApi';

/** /staff/invoices — online orders and the POS invoices of the own store; no refund (admin only). */
const StaffInvoices = () => (
  <InvoiceBoard
    api={staffInvoiceApi}
    title="Hóa đơn"
    description="Xử lý đơn online theo thứ tự: chờ xác nhận → đã xác nhận → đang xử lý → đang giao → hoàn thành. Hóa đơn online và tại quầy giống trang quản trị; hoàn tiền chỉ quản trị viên làm."
  />
);

export default StaffInvoices;
