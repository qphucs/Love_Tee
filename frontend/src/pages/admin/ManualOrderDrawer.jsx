import { useState } from 'react';
import { X, Search, Trash2, Plus, ArrowRight, User } from 'lucide-react';

const ManualOrderDrawer = ({ isOpen, onClose }) => {
  const [isGuest, setIsGuest] = useState(false);
  const [sameAsBuyer, setSameAsBuyer] = useState(true);
  const [deliveryMethod, setDeliveryMethod] = useState('delivery');
  
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-sm transition-opacity">
      <div className="w-full max-w-6xl bg-gray-50 h-full flex flex-col shadow-2xl animate-in slide-in-from-right duration-300">
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-white border-b border-gray-100">
          <h2 className="text-xl font-bold text-gray-900">Tạo đơn thủ công</h2>
          <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-full text-gray-500 transition-colors">
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 flex flex-col lg:flex-row gap-6">
          
          {/* Cột trái 65% */}
          <div className="flex-1 space-y-6 lg:max-w-[65%]">
            
            {/* 1. Thông tin khách hàng */}
            <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                  <User className="w-5 h-5 text-primary-500" /> Thông tin khách hàng
                </h3>
                <label className="flex items-center gap-2 text-sm text-gray-600 cursor-pointer">
                  <input 
                    type="checkbox" 
                    checked={isGuest} 
                    onChange={(e) => setIsGuest(e.target.checked)}
                    className="rounded text-primary-500 focus:ring-primary-500"
                  />
                  Khách vãng lai
                </label>
              </div>

              {!isGuest ? (
                <div className="relative">
                  <Search className="w-5 h-5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input 
                    type="text" 
                    placeholder="Tìm theo tên, SĐT hoặc email..." 
                    className="w-full pl-10 pr-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-200"
                  />
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Tên người mua *</label>
                    <input type="text" className="w-full px-4 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-primary-200" placeholder="Nhập tên" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Số điện thoại *</label>
                    <input type="text" className="w-full px-4 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-primary-200" placeholder="Nhập SĐT" />
                  </div>
                </div>
              )}
            </div>

            {/* 2. Thông tin nhận hàng */}
            <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-gray-900">Thông tin nhận hàng</h3>
                <label className="flex items-center gap-2 text-sm text-gray-600 cursor-pointer">
                  <input 
                    type="checkbox" 
                    checked={sameAsBuyer} 
                    onChange={(e) => setSameAsBuyer(e.target.checked)}
                    className="rounded text-primary-500 focus:ring-primary-500"
                  />
                  Giống người mua
                </label>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Hình thức nhận hàng</label>
                  <select 
                    value={deliveryMethod}
                    onChange={(e) => setDeliveryMethod(e.target.value)}
                    className="w-full px-4 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-primary-200"
                  >
                    <option value="delivery">Giao hàng tận nơi</option>
                    <option value="pickup">Nhận tại cửa hàng</option>
                  </select>
                </div>

                {!sameAsBuyer && (
                  <>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Tên người nhận</label>
                      <input type="text" className="w-full px-4 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-primary-200" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">SĐT người nhận</label>
                      <input type="text" className="w-full px-4 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-primary-200" />
                    </div>
                  </>
                )}
                
                {deliveryMethod === 'delivery' && (
                  <div className="col-span-2">
                    <label className="block text-sm font-medium text-gray-700 mb-1">Địa chỉ giao hàng</label>
                    <input type="text" className="w-full px-4 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-primary-200" placeholder="Số nhà, đường, phường, quận..." />
                  </div>
                )}
              </div>
            </div>

            {/* 3. Sản phẩm */}
            <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-gray-900">Sản phẩm</h3>
                <button className="text-primary-600 text-sm font-medium hover:text-primary-700 flex items-center gap-1">
                  <Plus className="w-4 h-4" /> Thêm SP custom
                </button>
              </div>

              <div className="relative">
                <Search className="w-5 h-5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input 
                  type="text" 
                  placeholder="Tìm sản phẩm theo tên, SKU hoặc mã vạch..." 
                  className="w-full pl-10 pr-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-200"
                />
              </div>

              <div className="overflow-x-auto border border-gray-100 rounded-xl">
                <table className="w-full text-left text-sm whitespace-nowrap">
                  <thead className="bg-gray-50 text-gray-600">
                    <tr>
                      <th className="px-4 py-3 font-medium">Sản phẩm</th>
                      <th className="px-4 py-3 font-medium">SL</th>
                      <th className="px-4 py-3 font-medium">Đơn giá</th>
                      <th className="px-4 py-3 font-medium">Phí custom</th>
                      <th className="px-4 py-3 font-medium">Thành tiền</th>
                      <th className="px-4 py-3 font-medium text-center"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    <tr>
                      <td colSpan="6" className="px-4 py-8 text-center text-gray-500">
                        Chưa có sản phẩm nào
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {/* 4. Voucher & 5. Thanh toán */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 space-y-4">
                <h3 className="text-lg font-bold text-gray-900">Giảm giá & Voucher</h3>
                <div className="flex gap-2">
                  <input type="text" placeholder="Mã giảm giá..." className="flex-1 px-4 py-2 border border-gray-200 rounded-xl text-sm" />
                  <button className="px-4 py-2 bg-gray-100 text-gray-700 font-medium rounded-xl text-sm hover:bg-gray-200">Áp dụng</button>
                </div>
              </div>

              <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-bold text-gray-900">Thanh toán</h3>
                  <button className="text-primary-600 text-sm font-medium hover:text-primary-700 flex items-center gap-1">
                    <Plus className="w-4 h-4" /> Thêm
                  </button>
                </div>
                <div className="space-y-3">
                  <div className="flex items-center gap-3">
                    <select className="px-3 py-2 border border-gray-200 rounded-xl text-sm w-1/2">
                      <option>Tiền mặt</option>
                      <option>Chuyển khoản</option>
                      <option>COD</option>
                      <option>Thẻ POS</option>
                    </select>
                    <input type="text" placeholder="Số tiền" className="px-3 py-2 border border-gray-200 rounded-xl text-sm w-1/2" />
                  </div>
                </div>
              </div>
            </div>

          </div>

          {/* Cột phải 35% */}
          <div className="w-full lg:w-[35%]">
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 sticky top-0 space-y-6">
              <h3 className="text-lg font-bold text-gray-900">Tóm tắt đơn hàng</h3>
              
              <div className="space-y-3 text-sm">
                <div className="flex justify-between text-gray-600">
                  <span>Tạm tính</span>
                  <span className="font-medium text-gray-900">0đ</span>
                </div>
                <div className="flex justify-between text-gray-600">
                  <span>Phí custom</span>
                  <span className="font-medium text-gray-900">0đ</span>
                </div>
                <div className="flex justify-between text-gray-600">
                  <span>Giảm giá</span>
                  <span className="font-medium text-green-600">0đ</span>
                </div>
                <div className="flex justify-between text-gray-600">
                  <span>Phí giao hàng</span>
                  <span className="font-medium text-gray-900">0đ</span>
                </div>
                <div className="pt-3 border-t border-gray-100 flex justify-between items-center">
                  <span className="font-bold text-gray-900">Tổng thanh toán</span>
                  <span className="text-xl font-bold text-primary-600">0đ</span>
                </div>
                <div className="flex justify-between text-gray-600">
                  <span>Đã thanh toán</span>
                  <span className="font-medium text-gray-900">0đ</span>
                </div>
                <div className="flex justify-between text-gray-600">
                  <span>Còn lại</span>
                  <span className="font-medium text-red-600">0đ</span>
                </div>
              </div>

              <div className="space-y-3 pt-4 border-t border-gray-100">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Trạng thái đơn</label>
                  <select className="w-full px-4 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-primary-200 bg-gray-50">
                    <option value="pending">Chờ xác nhận</option>
                    <option value="confirmed">Đã xác nhận</option>
                    <option value="processing">Đang xử lý</option>
                    <option value="shipping">Đang giao</option>
                    <option value="completed">Hoàn thành</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Ghi chú nội bộ</label>
                  <textarea rows="3" className="w-full px-4 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-primary-200" placeholder="Ghi chú..."></textarea>
                </div>
              </div>
            </div>
          </div>

        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 bg-white border-t border-gray-100 flex items-center justify-end gap-3">
          <button onClick={onClose} className="px-5 py-2.5 bg-white border border-gray-200 text-gray-700 rounded-xl font-medium text-sm hover:bg-gray-50 transition-colors">
            Hủy
          </button>
          <button className="px-5 py-2.5 bg-primary-50 text-primary-600 rounded-xl font-medium text-sm hover:bg-primary-100 transition-colors">
            Lưu nháp
          </button>
          <button className="px-6 py-2.5 bg-primary-600 text-white rounded-xl font-medium text-sm hover:bg-primary-700 shadow-sm transition-colors flex items-center gap-2">
            Tạo đơn <ArrowRight className="w-4 h-4" />
          </button>
        </div>

      </div>
    </div>
  );
};

export default ManualOrderDrawer;
