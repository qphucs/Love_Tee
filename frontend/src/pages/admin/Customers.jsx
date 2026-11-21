import CustomerBoard from '../../components/customers/CustomerBoard';
import { adminCustomerApi } from '../../services/storeApi';

/** /admin/customers — every customer; the admin also edits email / gender / birthday and locks / unlocks. */
const Customers = () => <CustomerBoard api={adminCustomerApi} isAdmin />;

export default Customers;
