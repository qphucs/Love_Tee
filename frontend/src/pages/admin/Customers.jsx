import CustomerBoard from '../../components/customers/CustomerBoard';
import { adminCustomerApi } from '../../services/storeApi';

/** /admin/customers — every customer; the admin may also lock / unlock. */
const Customers = () => <CustomerBoard api={adminCustomerApi} canLock />;

export default Customers;
