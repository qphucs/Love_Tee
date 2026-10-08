import { useEffect, useState } from 'react';
import InvoiceBoard from '../../components/invoices/InvoiceBoard';
import { adminInvoiceApi, adminStoreApi } from '../../services/adminApi';

/** /admin/invoices — every invoice (online and every store), status workflow and refunds (admin). */
const Invoices = () => {
  const [stores, setStores] = useState([]);

  useEffect(() => {
    adminStoreApi.getActiveStores().then((list) => setStores(list || [])).catch(() => setStores([]));
  }, []);

  return (
    <InvoiceBoard
      api={adminInvoiceApi}
      title="Quản lý hóa đơn"
      description="Hóa đơn online và tại quầy của mọi cửa hàng. Mỗi lần chuyển trạng thái đều được ghi lịch sử và báo cho khách; chỉ quản trị viên được hoàn tiền."
      showCustomLinks
      stores={stores}
    />
  );
};

export default Invoices;
