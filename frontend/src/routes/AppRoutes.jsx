import { Routes, Route } from 'react-router-dom';
import MainLayout from '../layouts/MainLayout';
import AdminLayout from '../layouts/AdminLayout';
import ProtectedRoute from './ProtectedRoute';
import AdminRoute from './AdminRoute';
import { ROLES } from '../utils/constants';

import Home from '../pages/Home';
import ProductList from '../pages/ProductList';
import ProductDetail from '../pages/ProductDetail';
import Cart from '../pages/Cart';
import Checkout from '../pages/Checkout';
import LoveDay from '../pages/LoveDay';
import MyOrders from '../pages/MyOrders';
import Login from '../pages/Login';
import Register from '../pages/Register';
import Forbidden from '../pages/Forbidden';
import NotFound from '../pages/NotFound';

import Dashboard from '../pages/admin/Dashboard';
import ProductManagement from '../pages/admin/ProductManagement';
import ProductForm from '../pages/admin/ProductForm';
import Categories from '../pages/admin/Categories';
import Invoices from '../pages/admin/Invoices';
import CustomRequests from '../pages/admin/CustomRequests';
import Customers from '../pages/admin/Customers';
import StaffManagement from '../pages/admin/StaffManagement';
import Vouchers from '../pages/admin/Vouchers';
import LoveMilestone from '../pages/admin/LoveMilestone';
import Settings from '../pages/admin/Settings';

const AppRoutes = () => (
  <Routes>
    <Route path="/" element={<MainLayout />}>
      {/* Public: guests can browse */}
      <Route index element={<Home />} />
      <Route path="products" element={<ProductList />} />
      <Route path="products/:id" element={<ProductDetail />} />
      <Route path="loveday" element={<LoveDay />} />
      <Route path="login" element={<Login />} />
      <Route path="register" element={<Register />} />
      <Route path="forbidden" element={<Forbidden />} />

      {/* Customer only */}
      <Route element={<ProtectedRoute />}>
        <Route path="cart" element={<Cart />} />
        <Route path="checkout" element={<Checkout />} />
        <Route path="orders" element={<MyOrders />} />
      </Route>

      <Route path="*" element={<NotFound />} />
    </Route>

    {/* Admin area: admin, manager, pos_staff */}
    <Route
      path="/admin"
      element={
        <AdminRoute>
          <AdminLayout />
        </AdminRoute>
      }
    >
      <Route index element={<Dashboard />} />
      <Route path="products">
        <Route index element={<ProductManagement />} />
        <Route path="add" element={<ProductForm />} />
        <Route path=":id/edit" element={<ProductForm />} />
      </Route>
      <Route path="categories" element={<Categories />} />
      <Route path="invoices" element={<Invoices />} />
      <Route path="custom" element={<CustomRequests />} />
      <Route path="customers" element={<Customers />} />
      <Route
        path="staff"
        element={
          <AdminRoute roles={[ROLES.ADMIN]}>
            <StaffManagement />
          </AdminRoute>
        }
      />
      <Route path="vouchers" element={<Vouchers />} />
      <Route path="milestones" element={<LoveMilestone />} />
      <Route path="settings" element={<Settings />} />
      <Route path="*" element={<NotFound />} />
    </Route>
  </Routes>
);

export default AppRoutes;
