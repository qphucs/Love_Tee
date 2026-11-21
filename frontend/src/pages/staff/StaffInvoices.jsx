import InvoiceBoard from '../../components/invoices/InvoiceBoard';
import { staffInvoiceApi } from '../../services/storeApi';

/** /staff/invoices — every online order and the counter invoices this staff member sold; staff ship and complete online orders, the admin confirms, cancels and refunds. */
const StaffInvoices = () => (
  <InvoiceBoard
    api={staffInvoiceApi}
    title="Hóa đơn"
    description="Đơn online: quản trị viên xác nhận (sau khi lấy đủ hàng tại quầy) hoặc huỷ; nhân viên chuyển Đang giao khi đã đặt ship và Hoàn thành khi giao xong. Hoá đơn tại quầy: chỉ các hoá đơn bạn bán."
  />
);

export default StaffInvoices;
