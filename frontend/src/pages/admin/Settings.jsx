import { useState } from 'react';
import { Store, Truck, CreditCard, Bell, UserCircle, Save } from 'lucide-react';
import { MoneyInput } from '../../components/ui/NumberInput';

const Settings = () => {
  const [shippingFee, setShippingFee] = useState(30000);
  const [freeShippingFrom, setFreeShippingFrom] = useState(499000);
  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Cài đặt Hệ thống</h2>
          <p className="text-sm text-gray-500 mt-1">Cấu hình thông tin chung, vận chuyển, thanh toán và thông báo.</p>
        </div>
        <button className="px-6 py-2.5 bg-primary-600 text-white rounded-xl text-sm font-bold flex items-center gap-2 hover:bg-primary-700 transition-colors shadow-sm">
          <Save className="w-4 h-4" /> Lưu tất cả thay đổi
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-start">
        {/* Navigation Sidebar (Desktop) */}
        <div className="hidden md:flex flex-col gap-2 sticky top-24">
          <a href="#store" className="flex items-center gap-3 p-3 rounded-xl bg-primary-50 text-primary-600 font-bold border-l-4 border-primary-500 transition-all">
            <Store className="w-5 h-5" /> Thông tin cửa hàng
          </a>
          <a href="#shipping" className="flex items-center gap-3 p-3 rounded-xl text-gray-600 font-medium hover:bg-gray-50 border-l-4 border-transparent transition-all">
            <Truck className="w-5 h-5" /> Cấu hình vận chuyển
          </a>
          <a href="#payment" className="flex items-center gap-3 p-3 rounded-xl text-gray-600 font-medium hover:bg-gray-50 border-l-4 border-transparent transition-all">
            <CreditCard className="w-5 h-5" /> Thanh toán
          </a>
          <a href="#notifications" className="flex items-center gap-3 p-3 rounded-xl text-gray-600 font-medium hover:bg-gray-50 border-l-4 border-transparent transition-all">
            <Bell className="w-5 h-5" /> Thông báo
          </a>
          <a href="#account" className="flex items-center gap-3 p-3 rounded-xl text-gray-600 font-medium hover:bg-gray-50 border-l-4 border-transparent transition-all">
            <UserCircle className="w-5 h-5" /> Tài khoản Admin
          </a>
        </div>

        {/* Content Sections */}
        <div className="md:col-span-2 space-y-8">
          
          {/* Store Info */}
          <div id="store" className="bg-white rounded-3xl p-6 md:p-8 shadow-sm border border-gray-100">
            <h3 className="text-lg font-bold text-gray-900 mb-6 flex items-center gap-2 border-b border-gray-100 pb-4">
              <Store className="w-5 h-5 text-primary-500" /> Thông tin cửa hàng
            </h3>
            <div className="space-y-5">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Tên cửa hàng</label>
                <input type="text" className="w-full border border-gray-200 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-primary-200 bg-gray-50 text-gray-900" defaultValue="LoveTee - Couple Romance" />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Hotline CSKH</label>
                  <input type="text" className="w-full border border-gray-200 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-primary-200 bg-gray-50 text-gray-900" defaultValue="1900 1234" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Email liên hệ</label>
                  <input type="email" className="w-full border border-gray-200 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-primary-200 bg-gray-50 text-gray-900" defaultValue="hello@lovetee.vn" />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Địa chỉ cửa hàng</label>
                <textarea className="w-full border border-gray-200 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-primary-200 bg-gray-50 text-gray-900 resize-none h-20" defaultValue="123 Đường Tình Yêu, Quận 1, TP. Hồ Chí Minh"></textarea>
              </div>
            </div>
          </div>

          {/* Shipping */}
          <div id="shipping" className="bg-white rounded-3xl p-6 md:p-8 shadow-sm border border-gray-100">
            <h3 className="text-lg font-bold text-gray-900 mb-6 flex items-center gap-2 border-b border-gray-100 pb-4">
              <Truck className="w-5 h-5 text-primary-500" /> Cấu hình vận chuyển
            </h3>
            <div className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Phí vận chuyển mặc định (VNĐ)</label>
                  <MoneyInput value={shippingFee} onValueChange={setShippingFee} min={0} label="Phí vận chuyển"
                    className="w-full border border-gray-200 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-primary-200 bg-gray-50 text-gray-900 font-medium" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Miễn phí vận chuyển từ (VNĐ)</label>
                  <MoneyInput value={freeShippingFrom} onValueChange={setFreeShippingFrom} min={0} label="Mức miễn phí vận chuyển"
                    className="w-full border border-gray-200 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-primary-200 bg-gray-50 font-medium text-primary-600" />
                </div>
              </div>
              <div className="pt-4 flex items-center justify-between">
                <div>
                  <p className="font-bold text-gray-900 text-sm">Giao hàng hỏa tốc nội thành</p>
                  <p className="text-xs text-gray-500">Cho phép khách chọn giao nhanh Grab/Ahamove</p>
                </div>
                <div className="w-10 h-5 rounded-full bg-green-500 p-0.5 cursor-pointer flex items-center justify-end">
                  <div className="w-4 h-4 bg-white rounded-full shadow-sm"></div>
                </div>
              </div>
            </div>
          </div>

          {/* Payment */}
          <div id="payment" className="bg-white rounded-3xl p-6 md:p-8 shadow-sm border border-gray-100">
            <h3 className="text-lg font-bold text-gray-900 mb-6 flex items-center gap-2 border-b border-gray-100 pb-4">
              <CreditCard className="w-5 h-5 text-primary-500" /> Phương thức thanh toán
            </h3>
            <div className="space-y-4">
              <div className="flex items-center justify-between p-4 border border-gray-100 rounded-2xl bg-gray-50">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-white rounded-xl shadow-sm flex items-center justify-center font-bold text-gray-700 border border-gray-100">COD</div>
                  <div>
                    <p className="font-bold text-gray-900 text-sm">Thanh toán khi nhận hàng</p>
                    <p className="text-xs text-gray-500">Tiền mặt hoặc chuyển khoản cho shipper</p>
                  </div>
                </div>
                <div className="w-10 h-5 rounded-full bg-green-500 p-0.5 cursor-pointer flex items-center justify-end">
                  <div className="w-4 h-4 bg-white rounded-full shadow-sm"></div>
                </div>
              </div>

              <div className="flex items-center justify-between p-4 border border-primary-100 rounded-2xl bg-primary-50">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-white rounded-xl shadow-sm flex items-center justify-center font-bold text-blue-600 text-[10px] border border-blue-100">QR</div>
                  <div>
                    <p className="font-bold text-gray-900 text-sm">Chuyển khoản VietQR</p>
                    <p className="text-xs text-primary-600 font-medium">Đã kết nối ngân hàng ACB</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <button className="text-xs font-bold text-primary-600 bg-white px-3 py-1.5 rounded-lg shadow-sm border border-primary-100">Cấu hình</button>
                  <div className="w-10 h-5 rounded-full bg-green-500 p-0.5 cursor-pointer flex items-center justify-end">
                    <div className="w-4 h-4 bg-white rounded-full shadow-sm"></div>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between p-4 border border-gray-100 rounded-2xl bg-gray-50">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-white rounded-xl shadow-sm flex items-center justify-center border border-gray-100"><img src="https://upload.wikimedia.org/wikipedia/vi/f/fe/MoMo_Logo.png" alt="Momo" className="w-6 h-6 object-contain" /></div>
                  <div>
                    <p className="font-bold text-gray-900 text-sm">Ví Momo / ZaloPay</p>
                    <p className="text-xs text-gray-500">Chưa thiết lập</p>
                  </div>
                </div>
                <div className="w-10 h-5 rounded-full bg-gray-300 p-0.5 cursor-pointer flex items-center justify-start">
                  <div className="w-4 h-4 bg-white rounded-full shadow-sm"></div>
                </div>
              </div>
            </div>
          </div>

          {/* Notifications */}
          <div id="notifications" className="bg-white rounded-3xl p-6 md:p-8 shadow-sm border border-gray-100">
            <h3 className="text-lg font-bold text-gray-900 mb-6 flex items-center gap-2 border-b border-gray-100 pb-4">
              <Bell className="w-5 h-5 text-primary-500" /> Cấu hình thông báo
            </h3>
            <div className="space-y-4">
              {[
                { title: 'Email xác nhận đơn hàng', desc: 'Tự động gửi email cho khách khi đặt hàng thành công' },
                { title: 'SMS OTP đăng nhập', desc: 'Sử dụng dịch vụ SMS Brandname' },
                { title: 'Thông báo mốc kỷ niệm (Love Day)', desc: 'Gửi email nhắc nhở khách hàng trước 3 ngày' },
                { title: 'Email thông báo đơn hàng mới cho Admin', desc: 'Nhận thông báo vào email quản trị' }
              ].map((item, index) => (
                <div key={index} className="flex items-center justify-between pb-4 border-b border-gray-50 last:border-0 last:pb-0">
                  <div>
                    <p className="font-bold text-gray-900 text-sm">{item.title}</p>
                    <p className="text-xs text-gray-500">{item.desc}</p>
                  </div>
                  <div className={`w-10 h-5 rounded-full p-0.5 cursor-pointer flex items-center ${index === 1 ? 'bg-gray-300 justify-start' : 'bg-green-500 justify-end'}`}>
                    <div className="w-4 h-4 bg-white rounded-full shadow-sm"></div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Admin Account */}
          <div id="account" className="bg-white rounded-3xl p-6 md:p-8 shadow-sm border border-gray-100">
            <h3 className="text-lg font-bold text-gray-900 mb-6 flex items-center gap-2 border-b border-gray-100 pb-4">
              <UserCircle className="w-5 h-5 text-primary-500" /> Tài khoản Admin
            </h3>
            <div className="flex gap-6 items-start">
              <div className="w-24 h-24 bg-primary-100 rounded-full flex items-center justify-center text-primary-600 font-bold text-3xl border-4 border-white shadow-md shrink-0">
                AD
              </div>
              <div className="flex-1 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Tên hiển thị</label>
                    <input type="text" className="w-full border border-gray-200 rounded-xl px-4 py-2 focus:outline-none focus:ring-2 focus:ring-primary-200 bg-gray-50" defaultValue="Super Admin" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Email đăng nhập</label>
                    <input type="email" className="w-full border border-gray-200 rounded-xl px-4 py-2 focus:outline-none focus:ring-2 focus:ring-primary-200 bg-gray-50" defaultValue="admin@lovetee.com" disabled />
                  </div>
                </div>
                <div className="pt-4">
                  <button className="px-4 py-2 border border-gray-300 text-gray-700 rounded-xl text-sm font-medium hover:bg-gray-50 transition-colors">
                    Đổi mật khẩu
                  </button>
                </div>
              </div>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
};

export default Settings;
