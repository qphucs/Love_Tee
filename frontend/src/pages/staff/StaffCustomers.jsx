import CustomerBoard from '../../components/customers/CustomerBoard';
import { staffCustomerApi } from '../../services/storeApi';

/** /staff/customers — search, create, correct name / phone. No lock or delete (admin only). */
const StaffCustomers = () => <CustomerBoard api={staffCustomerApi} />;

export default StaffCustomers;
