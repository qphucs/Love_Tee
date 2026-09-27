import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Trash2, Ticket, Check, ChevronRight, Truck } from 'lucide-react';
import { cartItems } from '../utils/mockData';

const Cart = () => {
  const [items, setItems] = useState(cartItems);

  const subtotal = items.reduce((acc, item) => acc + item.price * item.quantity, 0);
  const discount = 50000;
  const shipping = subtotal > 499000 ? 0 : 30000;
  const total = subtotal - discount + shipping;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <h1 className="text-3xl font-bold text-gray-900 mb-8 text-center">Giỏ hàng của bạn</h1>

      {/* Stepper */}
      <div className="flex items-center justify-center mb-12 max-w-2xl mx-auto">
        <div className="flex flex-col items-center">
          <div className="w-10 h-10 rounded-full bg-primary-600 text-white flex items-center justify-center font-bold shadow-md">1</div>
          <span className="text-sm font-medium text-primary-600 mt-2">Giỏ hàng</span>
        </div>
        <div className="w-24 h-1 bg-gray-200 mx-2 mt-[-24px]"></div>
        <div className="flex flex-col items-center">
          <div className="w-10 h-10 rounded-full bg-gray-200 text-gray-500 flex items-center justify-center font-bold">2</div>
          <span className="text-sm font-medium text-gray-500 mt-2">Giao hàng</span>
        </div>
        <div className="w-24 h-1 bg-gray-200 mx-2 mt-[-24px]"></div>
        <div className="flex flex-col items-center">
          <div className="w-10 h-10 rounded-full bg-gray-200 text-gray-500 flex items-center justify-center font-bold">3</div>
          <span className="text-sm font-medium text-gray-500 mt-2">Hoàn tất</span>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row gap-8">
        <div className="flex-1 space-y-6">
          {/* Free Ship Progress */}
          <div className="bg-green-50 border border-green-100 p-4 rounded-2xl flex items-center gap-4">
            <div className="w-10 h-10 bg-green-100 rounded-full flex items-center justify-center text-green-600">
              <Truck className="w-5 h-5" />
            </div>
            <div className="flex-1">
              <p className="text-sm font-medium text-green-800 mb-2">Chúc mừng! Bạn đã được miễn phí vận chuyển.</p>
              <div className="w-full h-2 bg-green-200 rounded-full overflow-hidden">
                <div className="h-full bg-green-500 w-full rounded-full"></div>
              </div>
            </div>
          </div>

          {/* Cart Items */}
          <div className="bg-white rounded-2xl shadow-soft border border-gray-100 overflow-hidden">
            <div className="p-6">
              <div className="flex items-center justify-between border-b border-gray-100 pb-4 mb-4">
                <div className="flex items-center gap-2">
                  <input type="checkbox" className="rounded text-primary-500 w-4 h-4" defaultChecked />
                  <span className="font-medium text-gray-900">Chọn tất cả ({items.length})</span>
                </div>
                <button className="text-sm text-gray-500 hover:text-red-500">Xóa</button>
              </div>

              <div className="space-y-6">
                {items.map(item => (
                  <div key={item.id} className="flex gap-4">
                    <input type="checkbox" className="rounded text-primary-500 w-4 h-4 mt-8" defaultChecked />
                    <div className="w-24 h-32 bg-gray-100 rounded-xl overflow-hidden flex-shrink-0">
                      <img src={item.image} alt={item.name} className="w-full h-full object-cover" />
                    </div>
                    <div className="flex-1">
                      <div className="flex justify-between mb-1">
                        <Link to={`/products/${item.productId}`} className="font-medium text-gray-900 hover:text-primary-600">
                          {item.name}
                        </Link>
                        <span className="font-bold text-gray-900">{item.price.toLocaleString('vi-VN')}đ</span>
                      </div>
                      
                      <div className="flex flex-wrap gap-2 mb-3">
                        <span className="text-xs bg-gray-50 text-gray-600 px-2 py-1 rounded border border-gray-200 flex items-center gap-1">
                          Màu: <span className="w-3 h-3 rounded-full inline-block border border-gray-300" style={{ backgroundColor: item.color }}></span>
                        </span>
                        <span className="text-xs bg-gray-50 text-gray-600 px-2 py-1 rounded border border-gray-200">
                          Nam: {item.sizeMale}
                        </span>
                        <span className="text-xs bg-gray-50 text-gray-600 px-2 py-1 rounded border border-gray-200">
                          Nữ: {item.sizeFemale}
                        </span>
                      </div>

                      <div className="flex items-center justify-between">
                        <div className="flex items-center border border-gray-200 rounded-lg overflow-hidden">
                          <button className="w-8 h-8 flex items-center justify-center text-gray-500 hover:bg-gray-50">-</button>
                          <span className="w-8 text-center text-sm font-medium">{item.quantity}</span>
                          <button className="w-8 h-8 flex items-center justify-center text-gray-500 hover:bg-gray-50">+</button>
                        </div>
                        <button className="text-gray-400 hover:text-red-500 transition-colors p-2">
                          <Trash2 className="w-5 h-5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Order Summary */}
        <div className="w-full lg:w-[380px]">
          <div className="bg-white rounded-2xl shadow-soft border border-gray-100 p-6 sticky top-24">
            <h3 className="text-lg font-bold text-gray-900 mb-6">Tóm tắt đơn hàng</h3>
            
            <div className="mb-6">
              <div className="flex items-center justify-between mb-2">
                <span className="text-gray-600 font-medium flex items-center gap-2"><Ticket className="w-4 h-4" /> Khuyến mãi</span>
                <button className="text-sm text-primary-600 font-medium">Chọn voucher</button>
              </div>
              <div className="flex gap-2">
                <input type="text" placeholder="Nhập mã giảm giá" className="input-field py-2 text-sm flex-1" defaultValue="LOVETEE50K" />
                <button className="bg-gray-900 text-white px-4 py-2 rounded-xl text-sm font-medium">Áp dụng</button>
              </div>
            </div>

            <div className="space-y-3 mb-6 pb-6 border-b border-gray-100 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-500">Tạm tính</span>
                <span className="font-medium text-gray-900">{subtotal.toLocaleString('vi-VN')}đ</span>
              </div>
              <div className="flex justify-between text-green-600">
                <span>Giảm giá</span>
                <span>-{discount.toLocaleString('vi-VN')}đ</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Phí vận chuyển</span>
                <span className="font-medium text-gray-900">{shipping === 0 ? 'Miễn phí' : `${shipping.toLocaleString('vi-VN')}đ`}</span>
              </div>
            </div>

            <div className="flex justify-between items-end mb-8">
              <span className="font-medium text-gray-900">Tổng cộng</span>
              <div className="text-right">
                <div className="text-2xl font-bold text-primary-600">{total.toLocaleString('vi-VN')}đ</div>
                <p className="text-xs text-gray-400 mt-1">(Đã bao gồm VAT)</p>
              </div>
            </div>

            <Link to="/checkout" className="btn-primary w-full py-4 flex items-center justify-center gap-2 text-lg">
              Tiến hành đặt hàng <ChevronRight className="w-5 h-5" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Cart;
