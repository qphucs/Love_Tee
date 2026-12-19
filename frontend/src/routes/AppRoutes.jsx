import { createBrowserRouter, createRoutesFromElements, Navigate, Route } from 'react-router-dom';
import MainLayout from '../layouts/MainLayout';
import AdminLayout from '../layouts/AdminLayout';
import StaffLayout from '../layouts/StaffLayout';
import ProtectedRoute from './ProtectedRoute';
import LegacyRedirect from './LegacyRedirect';
import RequireRole from './RequireRole';
import { ROLES } from '../utils/constants';

import Home from '../pages/Home';
import ProductList from '../pages/ProductList';
import ProductDetail from '../pages/ProductDetail';
import Cart from '../pages/Cart';
import Checkout from '../pages/Checkout';
import LoveDay from '../pages/LoveDay';
import InvoiceDetail from '../pages/InvoiceDetail';
import ReturnPolicy from '../pages/ReturnPolicy';
import Notifications from '../pages/Notifications';
import MyVouchers from '../pages/MyVouchers';
import MiniGame from '../pages/MiniGame';
import Login from '../pages/Login';
import Register from '../pages/Register';
import Forbidden from '../pages/Forbidden';
import NotFound from '../pages/NotFound';

import CustomInquiryPage from '../pages/custom/CustomInquiryPage';
import MyCustomInquiries from '../pages/custom/MyCustomInquiries';
import CustomInquiryDetail from '../pages/custom/CustomInquiryDetail';
import MyAccountLayout from '../pages/account/MyAccountLayout';
import AccountHome from '../pages/account/AccountHome';
import ProfilePage from '../pages/account/ProfilePage';
import AddressBookPage from '../pages/account/AddressBookPage';
import PasswordPage from '../pages/account/PasswordPage';
import WalletPage from '../pages/account/WalletPage';
import WalletHistoryPage from '../pages/account/WalletHistoryPage';
import TopupPage from '../pages/account/TopupPage';
import TopupDetailPage from '../pages/account/TopupDetailPage';
import WithdrawPage from '../pages/account/WithdrawPage';
import SpendingPage from '../pages/account/SpendingPage';
import BankAccountsPage from '../pages/account/BankAccountsPage';
import OrdersPage from '../pages/account/OrdersPage';
import CouplePage from '../pages/account/CouplePage';

import Dashboard from '../pages/admin/Dashboard';
import ProductManagement from '../pages/admin/ProductManagement';
import ProductForm from '../pages/admin/ProductForm';
import RouteErrorPage from '../components/shared/RouteErrorPage';
import Categories from '../pages/admin/Categories';
import Invoices from '../pages/admin/Invoices';
import CustomInquiries from '../pages/admin/CustomInquiries';
import CustomSamples from '../pages/admin/CustomSamples';
import Customers from '../pages/admin/Customers';
import StaffManagement from '../pages/admin/StaffManagement';
import Vouchers from '../pages/admin/Vouchers';
import Promotions from '../pages/admin/Promotions';
import Gifts from '../pages/admin/Gifts';
import LoveMilestone, { CouplesPage } from '../pages/admin/LoveMilestone';
import Inventory from '../pages/admin/Inventory';
import Settings from '../pages/admin/Settings';
import WalletAdmin from '../pages/admin/WalletAdmin';
import ProductAttributes from '../pages/admin/ProductAttributes';
import Reviews from '../pages/admin/Reviews';

import StaffPos from '../pages/staff/StaffPos';
import StaffInvoices from '../pages/staff/StaffInvoices';
import StaffCustomers from '../pages/staff/StaffCustomers';
import ShiftHistory from '../pages/staff/ShiftHistory';
import ShiftPage from '../pages/staff/ShiftPage';
import ShiftClosePage from '../pages/staff/ShiftClosePage';
import MySchedule from '../pages/staff/MySchedule';
import WorkSchedules from '../pages/admin/WorkSchedules';
import Timesheets from '../pages/admin/Timesheets';

// Data router (createBrowserRouter) so pages can use useBlocker, e.g. the unsaved-changes guard of the custom form.
// Areas by role (RequireRole sends other roles to their own home): shop "/" (guests, customers, the admin, who also
// shops), counter "/staff" (staff, admin), administration "/admin" (admin). Staff are always sent to /staff/pos.
// A page that crashes shows RouteErrorPage inside its layout (pathless route with errorElement); a crash of the layout
// itself shows it as a full page (errorElement of the area).
const routes = createRoutesFromElements(
  <>
    <Route path="/" element={<RequireRole roles={[ROLES.CUSTOMER, ROLES.ADMIN]} allowGuest><MainLayout /></RequireRole>}
      errorElement={<RouteErrorPage />}>
      <Route errorElement={<RouteErrorPage inLayout />}>
      {/* Public: guests can browse */}
      <Route index element={<Home />} />
      <Route path="products" element={<ProductList />} />
      <Route path="chinh-sach-doi-tra" element={<ReturnPolicy />} />
      <Route path="products/:id" element={<ProductDetail />} />
      <Route path="loveday" element={<LoveDay />} />
      {/* Áo custom: guests see the steps, prices and samples; sending needs a signed-in shopping account */}
      <Route path="custom" element={<CustomInquiryPage />} />
      <Route path="custom/:productId" element={<CustomInquiryPage />} />
      <Route path="login" element={<Login />} />
      <Route path="register" element={<Register />} />
      <Route path="forbidden" element={<Forbidden />} />

      {/* Shopping: customers and the admin */}
      <Route element={<ProtectedRoute />}>
        <Route path="cart" element={<Cart />} />
        <Route path="checkout" element={<Checkout />} />
        <Route path="minigame" element={<MiniGame />} />
        {/* old addresses, moved into "Tài khoản của tôi" */}
        <Route path="orders" element={<LegacyRedirect to="/me/orders" />} />
        <Route path="orders/:invoiceId" element={<LegacyRedirect to="/me/orders/:invoiceId" />} />
        {/* "Tài khoản của tôi": menu on the left, the section on the right */}
        <Route path="me" element={<MyAccountLayout />}>
          <Route index element={<AccountHome />} />
          <Route path="overview" element={<AccountHome />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="addresses" element={<AddressBookPage />} />
          <Route path="password" element={<PasswordPage />} />
          <Route path="wallet" element={<WalletPage />} />
          <Route path="wallet/history" element={<WalletHistoryPage />} />
          <Route path="wallet/topup" element={<TopupPage />} />
          <Route path="wallet/topups/:topupId" element={<TopupDetailPage />} />
          <Route path="wallet/withdraw" element={<WithdrawPage />} />
          <Route path="spending" element={<SpendingPage />} />
          <Route path="bank-accounts" element={<BankAccountsPage />} />
          <Route path="orders" element={<OrdersPage />} />
          <Route path="orders/:invoiceId" element={<InvoiceDetail />} />
          <Route path="vouchers" element={<MyVouchers />} />
          <Route path="custom" element={<MyCustomInquiries />} />
          <Route path="custom/:id" element={<CustomInquiryDetail />} />
          <Route path="couple" element={<CouplePage />} />
          <Route path="notifications" element={<Notifications />} />
        </Route>
      </Route>

      <Route path="*" element={<NotFound />} />
      </Route>
    </Route>

    {/* Counter of the one shop: staff and admin */}
    <Route path="/staff" element={<RequireRole roles={[ROLES.STAFF, ROLES.ADMIN]}><StaffLayout /></RequireRole>}
      errorElement={<RouteErrorPage />}>
      <Route errorElement={<RouteErrorPage inLayout />}>
      <Route index element={<Navigate to="/staff/pos" replace />} />
      <Route path="pos" element={<StaffPos />} />
      <Route path="invoices" element={<StaffInvoices />} />
      <Route path="customers" element={<StaffCustomers />} />
      <Route path="shifts" element={<ShiftPage />} />
      <Route path="shifts/close" element={<ShiftClosePage />} />
      <Route path="schedule" element={<MySchedule />} />
      <Route path="*" element={<Navigate to="/staff/pos" replace />} />
      </Route>
    </Route>

    {/* Administration: admin only */}
    <Route path="/admin" element={<RequireRole roles={[ROLES.ADMIN]}><AdminLayout /></RequireRole>}
      errorElement={<RouteErrorPage />}>
      <Route errorElement={<RouteErrorPage inLayout />}>
      <Route index element={<Dashboard />} />
      <Route path="products">
        <Route index element={<ProductManagement />} />
        <Route path="add" element={<ProductForm />} />
        <Route path=":id/edit" element={<ProductForm />} />
      </Route>
      <Route path="categories" element={<Categories />} />
      <Route path="reviews" element={<Reviews />} />
      <Route path="wallet" element={<WalletAdmin />} />
      <Route path="invoices" element={<Invoices />} />
      <Route path="invoices/details" element={<Invoices isDetailsView />} />
      <Route path="custom" element={<CustomInquiries />} />
      <Route path="custom/samples" element={<CustomSamples />} />
      <Route path="notifications" element={<Notifications />} />
      <Route path="customers" element={<Customers />} />
      <Route path="staff" element={<StaffManagement />} />
      <Route path="shifts" element={<ShiftHistory />} />
      <Route path="schedules" element={<WorkSchedules />} />
      <Route path="timesheets" element={<Timesheets />} />
      <Route path="product-attributes" element={<ProductAttributes />} />
      <Route path="inventory" element={<Inventory />} />
      <Route path="vouchers" element={<Vouchers />} />
      <Route path="promotions" element={<Promotions />} />
      <Route path="gifts" element={<Gifts />} />
      <Route path="milestones" element={<LoveMilestone />} />
      <Route path="couples" element={<CouplesPage />} />
      <Route path="settings" element={<Settings />} />
      <Route path="*" element={<NotFound />} />
      </Route>
    </Route>
  </>,
);

export const appRouter = createBrowserRouter(routes);
