import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import MainLayout from '../layouts/MainLayout';
import AdminLayout from '../layouts/AdminLayout';
import Home from '../pages/Home';
import ProductList from '../pages/ProductList';
import ProductDetail from '../pages/ProductDetail';
import Cart from '../pages/Cart';
import Checkout from '../pages/Checkout';
import LoveDay from '../pages/LoveDay';
import MyOrders from '../pages/MyOrders';
import Dashboard from '../pages/admin/Dashboard';
import ProductManagement from '../pages/admin/ProductManagement';
import AddProduct from '../pages/admin/AddProduct';
import Invoices from '../pages/admin/Invoices';
import CustomRequests from '../pages/admin/CustomRequests';
import Customers from '../pages/admin/Customers';
import StaffManagement from '../pages/admin/StaffManagement';
import Vouchers from '../pages/admin/Vouchers';
import LoveMilestone from '../pages/admin/LoveMilestone';
import Settings from '../pages/admin/Settings';

function App() {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<MainLayout />}>
          <Route index element={<Home />} />
          <Route path="products" element={<ProductList />} />
          <Route path="products/:id" element={<ProductDetail />} />
          <Route path="cart" element={<Cart />} />
          <Route path="checkout" element={<Checkout />} />
          <Route path="orders" element={<MyOrders />} />
          <Route path="loveday" element={<LoveDay />} />
        </Route>
        
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<Dashboard />} />
          <Route path="products">
            <Route index element={<ProductManagement />} />
            <Route path="add" element={<AddProduct />} />
          </Route>
          <Route path="invoices" element={<Invoices />} />
          <Route path="custom" element={<CustomRequests />} />
          <Route path="customers" element={<Customers />} />
          <Route path="staff" element={<StaffManagement />} />
          <Route path="employees" element={<StaffManagement />} />
          <Route path="vouchers" element={<Vouchers />} />
          <Route path="milestones" element={<LoveMilestone />} />
          <Route path="settings" element={<Settings />} />
        </Route>
      </Routes>
    </Router>
  );
}

export default App;
