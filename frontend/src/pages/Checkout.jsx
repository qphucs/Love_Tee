import { Link } from 'react-router-dom';
import { Truck, CreditCard, Wallet, MapPin, CheckCircle2 } from 'lucide-react';
import { cartItems } from '../utils/mockData';

const Checkout = () => {
  const subtotal = cartItems.reduce((acc, item) => acc + item.price * item.quantity, 0);
  const discount = 50000;
  const shipping = 0;
  const total = subtotal - discount + shipping;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="flex items-center justify-center mb-12 max-w-2xl mx-auto">
        <div className="flex flex-col items-center">
          <div className="w-10 h-10 rounded-full bg-primary-600 text-white flex items-center justify-center font-bold">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <span className="text-sm font-medium text-primary-600 mt-2">Giỏ hàng</span>
        </div>
        <div className="w-24 h-1 bg-primary-600 mx-2 mt-[-24px]"></div>
        <div className="flex flex-col items-center">
          <div className="w-10 h-10 rounded-full bg-primary-600 text-white flex items-center justify-center font-bold shadow-md">2</div>
          <span className="text-sm font-medium text-primary-600 mt-2">Giao hàng</span>
        </div>
        <div className="w-24 h-1 bg-gray-200 mx-2 mt-[-24px]"></div>
        <div className="flex flex-col items-center">
          <div className="w-10 h-10 rounded-full bg-gray-200 text-gray-500 flex items-center justify-center font-bold">3</div>
          <span className="text-sm font-medium text-gray-500 mt-2">Hoàn tất</span>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row gap-8">
        <div className="flex-1 space-y-6">
          {/* Shipping Info */}
          <div className="bg-white rounded-2xl shadow-soft border border-gray-100 p-6">
            <h2 className="text-lg font-bold text-gray-900 mb-6 flex items-center gap-2">
              <MapPin className="w-5 h-5 text-primary-500" /> Thông tin giao hàng
            </h2>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Họ và tên</label>
                <input type="text" className="input-field" placeholder="Nguyễn Văn A" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Số điện thoại</label>
                <input type="tel" className="input-field" placeholder="0912345678" />
              </div>
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
                <input type="email" className="input-field" placeholder="email@example.com" />
              </div>
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">Địa chỉ cụ thể</label>
                <input type="text" className="input-field" placeholder="Số nhà, tên đường, phường/xã, quận/huyện, tỉnh/thành phố" />
              </div>
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">Ghi chú (Tùy chọn)</label>
                <textarea className="input-field h-24 resize-none" placeholder="Ghi chú về thời gian giao hàng, hướng dẫn chỉ đường..."></textarea>
              </div>
            </div>
          </div>

          {/* Shipping Method */}
          <div className="bg-white rounded-2xl shadow-soft border border-gray-100 p-6">
            <h2 className="text-lg font-bold text-gray-900 mb-6 flex items-center gap-2">
              <Truck className="w-5 h-5 text-primary-500" /> Phương thức vận chuyển
            </h2>
            
            <label className="flex items-center justify-between p-4 border-2 border-primary-500 rounded-xl bg-primary-50 cursor-pointer">
              <div className="flex items-center gap-3">
                <input type="radio" name="shipping" className="text-primary-600 focus:ring-primary-500 w-5 h-5" defaultChecked />
                <div>
                  <p className="font-medium text-primary-900">Giao hàng tiêu chuẩn</p>
                  <p className="text-sm text-primary-600">Dự kiến giao hàng trong 2-3 ngày</p>
                </div>
              </div>
              <span className="font-bold text-primary-600">Miễn phí</span>
            </label>
          </div>

          {/* Payment Method */}
          <div className="bg-white rounded-2xl shadow-soft border border-gray-100 p-6">
            <h2 className="text-lg font-bold text-gray-900 mb-6 flex items-center gap-2">
              <Wallet className="w-5 h-5 text-primary-500" /> Phương thức thanh toán
            </h2>
            
            <div className="space-y-3">
              <label className="flex items-center gap-3 p-4 border border-gray-200 rounded-xl cursor-pointer hover:border-primary-300 transition-colors">
                <input type="radio" name="payment" className="text-primary-600 focus:ring-primary-500 w-5 h-5" defaultChecked />
                <div className="flex-1">
                  <p className="font-medium text-gray-900">Thanh toán khi nhận hàng (COD)</p>
                </div>
                <Truck className="w-6 h-6 text-gray-400" />
              </label>
              
              <label className="flex items-center gap-3 p-4 border border-gray-200 rounded-xl cursor-pointer hover:border-primary-300 transition-colors">
                <input type="radio" name="payment" className="text-primary-600 focus:ring-primary-500 w-5 h-5" />
                <div className="flex-1">
                  <p className="font-medium text-gray-900">Chuyển khoản VietQR</p>
                </div>
                <div className="flex gap-1">
                  <div className="w-8 h-6 bg-blue-100 rounded text-[8px] font-bold text-blue-600 flex items-center justify-center">QR</div>
                </div>
              </label>

              <label className="flex items-center gap-3 p-4 border border-gray-200 rounded-xl cursor-pointer hover:border-primary-300 transition-colors">
                <input type="radio" name="payment" className="text-primary-600 focus:ring-primary-500 w-5 h-5" />
                <div className="flex-1">
                  <p className="font-medium text-gray-900">Thẻ ATM / Khối VISA / Mastercard</p>
                </div>
                <CreditCard className="w-6 h-6 text-gray-400" />
              </label>
            </div>
          </div>
        </div>

        {/* Order Summary Sidebar */}
        <div className="w-full lg:w-[380px]">
          <div className="bg-white rounded-2xl shadow-soft border border-gray-100 p-6 sticky top-24">
            <h3 className="text-lg font-bold text-gray-900 mb-6">Đơn hàng của bạn</h3>
            
            <div className="space-y-4 mb-6 max-h-60 overflow-y-auto pr-2">
              {cartItems.map(item => (
                <div key={item.id} className="flex gap-3">
                  <div className="w-16 h-16 bg-gray-100 rounded-lg overflow-hidden flex-shrink-0 relative">
                    <img src={item.image} alt={item.name} className="w-full h-full object-cover" />
                    <span className="absolute -top-2 -right-2 w-5 h-5 bg-gray-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                      {item.quantity}
                    </span>
                  </div>
                  <div className="flex-1 text-sm">
                    <p className="font-medium text-gray-900 line-clamp-2 mb-1">{item.name}</p>
                    <p className="text-gray-500">Màu: {item.color} | Size: {item.sizeMale}/{item.sizeFemale}</p>
                    <p className="font-bold text-gray-900 mt-1">{(item.price * item.quantity).toLocaleString('vi-VN')}đ</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-3 mb-6 pb-6 border-y border-gray-100 pt-6 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-500">Tạm tính</span>
                <span className="font-medium text-gray-900">{subtotal.toLocaleString('vi-VN')}đ</span>
              </div>
              <div className="flex justify-between text-green-600">
                <span>Giảm giá (Voucher)</span>
                <span>-{discount.toLocaleString('vi-VN')}đ</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Phí vận chuyển</span>
                <span className="font-medium text-gray-900">Miễn phí</span>
              </div>
            </div>

            <div className="flex justify-between items-end mb-8">
              <span className="font-medium text-gray-900">Tổng cộng</span>
              <div className="text-right">
                <div className="text-2xl font-bold text-primary-600">{total.toLocaleString('vi-VN')}đ</div>
              </div>
            </div>

            <button className="btn-primary w-full py-4 text-lg">
              Đặt hàng ngay
            </button>
            <Link to="/cart" className="block text-center text-sm text-gray-500 mt-4 hover:text-primary-600">
              Quay lại giỏ hàng
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Checkout;
