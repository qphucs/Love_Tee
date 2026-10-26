import InvoiceBoard from '../../components/invoices/InvoiceBoard';
import { adminInvoiceApi } from '../../services/adminApi';

/** /admin/invoices — every invoice (online and at the counter), status workflow and refunds (admin). */
const Invoices = () => (
  <InvoiceBoard
    api={adminInvoiceApi}
    title="Quản lý hóa đơn"
    description="Hóa đơn online và tại quầy. Mỗi lần chuyển trạng thái đều được ghi lịch sử và báo cho khách; chỉ quản trị viên được hoàn tiền."
    showCustomLinks
  />
);

export default Invoices;
