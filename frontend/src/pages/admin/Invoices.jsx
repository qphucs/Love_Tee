import InvoiceBoard from '../../components/invoices/InvoiceBoard';
import { adminInvoiceApi } from '../../services/adminApi';

/** /admin/invoices — every invoice (online and at the counter), status workflow and refunds (admin). */
const Invoices = ({ isDetailsView = false }) => (
  <InvoiceBoard
    api={adminInvoiceApi}
    title={isDetailsView ? 'Hóa đơn chi tiết' : 'Quản lý hóa đơn'}
    description={
      isDetailsView
        ? 'Xem chi tiết các dòng sản phẩm, đơn giá, số lượng, voucher, lịch sử trạng thái và hoàn tiền của hóa đơn.'
        : 'Hóa đơn online và tại quầy. Mỗi lần chuyển trạng thái đều được ghi lịch sử và báo cho khách; chỉ quản trị viên được hoàn tiền.'
    }
    showCustomLinks
    isDetailsView={isDetailsView}
  />
);

export default Invoices;
