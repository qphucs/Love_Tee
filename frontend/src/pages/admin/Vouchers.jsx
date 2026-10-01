import React, { useState } from 'react';
import { Ticket, Plus, Tag, Gift, Truck, Pause, Edit, Trash2 } from 'lucide-react';
import { vouchers as mockVouchers } from '../../utils/mockData';
import CreateVoucherModal from './CreateVoucherModal';

const Vouchers = () => {
  const [localVouchers, setLocalVouchers] = useState(mockVouchers);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const kpis = [
    { title: 'Voucher đang chạy', value: localVouchers.filter(v => v.status === 'Đang chạy').length, bg: 'bg-primary-50', color: 'text-primary-600' },
    { title: 'Lượt sử dụng', value: 3450, bg: 'bg-blue-50', color: 'text-blue-600' },
    { title: 'Tổng giảm giá', value: '45.2M', bg: 'bg-green-50', color: 'text-green-600' },
    { title: 'Voucher hết hạn', value: localVouchers.filter(v => v.status === 'Hết hạn').length, bg: 'bg-gray-100', color: 'text-gray-500' },
  ];

  const handleCreateVoucher = (newVoucher) => {
    // Format the incoming form data to match the mock data structure
    let type = 'Giảm %';
    if (newVoucher.discountType === 'fixed') type = 'Giảm tiền';
    if (newVoucher.discountType === 'free_shipping') type = 'Freeship';
    if (newVoucher.discountType === 'gift') type = 'Quà tặng';

    let valueStr = '';
    if (newVoucher.discountType === 'percent') valueStr = `${newVoucher.discountValue}%`;
    if (newVoucher.discountType === 'fixed') valueStr = `${newVoucher.discountValue}đ`;
    if (newVoucher.discountType === 'free_shipping') valueStr = newVoucher.maxDiscountAmount ? `Tối đa ${newVoucher.maxDiscountAmount}đ` : 'Miễn phí';
    if (newVoucher.discountType === 'gift') valueStr = newVoucher.title;

    const formattedVoucher = {
      id: `VOU-NEW-${Date.now()}`,
      code: newVoucher.code,
      type: type,
      value: valueStr,
      condition: newVoucher.minInvoiceValue ? `Đơn từ ${newVoucher.minInvoiceValue}đ` : 'Không giới hạn',
      expire: newVoucher.endDate ? new Date(newVoucher.endDate).toLocaleDateString('vi-VN') : 'Không hạn',
      used: 0,
      status: newVoucher.isActive ? 'Đang chạy' : 'Tạm dừng',
    };

    setLocalVouchers([formattedVoucher, ...localVouchers]);
    setIsModalOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Voucher & Ưu đãi</h2>
          <p className="text-sm text-gray-500 mt-1">Tạo và quản lý các chương trình khuyến mãi, mã giảm giá.</p>
        </div>
        <button 
          onClick={() => setIsModalOpen(true)}
          className="px-4 py-2 bg-primary-600 text-white rounded-xl text-sm font-medium flex items-center gap-2 hover:bg-primary-700 transition-colors shadow-sm"
        >
          <Plus className="w-4 h-4" /> Tạo voucher mới
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi, index) => (
          <div key={index} className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
            <p className="text-sm font-medium text-gray-500 mb-2">{kpi.title}</p>
            <div className="flex justify-between items-end">
              <h3 className={`text-2xl font-bold ${kpi.color}`}>{kpi.value}</h3>
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${kpi.bg} ${kpi.color}`}>
                <Ticket className="w-4 h-4" />
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Filter Tabs */}
      <div className="flex gap-2 mb-6 overflow-x-auto pb-2">
        {['Tất cả', 'Đang chạy', 'Sắp diễn ra', 'Hết hạn'].map(tab => (
          <button key={tab} className={`shrink-0 px-4 py-2 rounded-xl text-sm font-medium transition-colors ${tab === 'Tất cả' ? 'bg-white border-primary-500 text-primary-600 border-2 shadow-sm' : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'}`}>
            {tab}
          </button>
        ))}
      </div>

      {/* Voucher Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {localVouchers.map((voucher, i) => (
          <div key={i} className={`bg-white rounded-3xl p-6 border ${voucher.status === 'Đang chạy' ? 'border-primary-100 shadow-soft' : 'border-gray-200 opacity-75'}`}>
            <div className="flex justify-between items-start mb-4">
              <div className="flex gap-3">
                <div className={`w-12 h-12 rounded-xl flex items-center justify-center shadow-sm shrink-0 ${
                  voucher.type === 'Giảm tiền' || voucher.type === 'Giảm %' ? 'bg-primary-500 text-white' :
                  voucher.type === 'Freeship' ? 'bg-green-500 text-white' : 'bg-pink-500 text-white'
                }`}>
                  {voucher.type === 'Freeship' ? <Truck className="w-6 h-6" /> : 
                   voucher.type === 'Quà tặng' ? <Gift className="w-6 h-6" /> : <Tag className="w-6 h-6" />}
                </div>
                <div>
                  <h4 className="font-black text-lg text-gray-900 tracking-wide">{voucher.code}</h4>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                    voucher.status === 'Đang chạy' ? 'bg-green-100 text-green-700' : 
                    voucher.status === 'Tạm dừng' ? 'bg-orange-100 text-orange-700' : 'bg-gray-100 text-gray-500'
                  }`}>
                    {voucher.status}
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-3 mb-6 relative">
              <div className="flex justify-between items-center text-sm border-b border-gray-50 pb-2">
                <span className="text-gray-500">Giảm:</span>
                <span className="font-bold text-gray-900 text-base">{voucher.value}</span>
              </div>
              <div className="flex justify-between items-center text-sm border-b border-gray-50 pb-2">
                <span className="text-gray-500">Điều kiện:</span>
                <span className="font-medium text-gray-700">{voucher.condition}</span>
              </div>
              <div className="flex justify-between items-center text-sm border-b border-gray-50 pb-2">
                <span className="text-gray-500">Hạn sử dụng:</span>
                <span className={`font-medium ${voucher.status === 'Hết hạn' ? 'text-red-500' : 'text-gray-700'}`}>{voucher.expire}</span>
              </div>
              <div className="flex justify-between items-center text-sm">
                <span className="text-gray-500">Lượt dùng:</span>
                <span className="font-medium text-primary-600">{voucher.used} / &infin;</span>
              </div>
            </div>

            <div className="flex justify-between gap-2 border-t border-gray-100 pt-4">
              <button className="flex-1 py-2 text-sm font-medium text-gray-600 bg-gray-50 rounded-xl hover:bg-gray-100 flex items-center justify-center gap-1">
                <Edit className="w-4 h-4" /> Sửa
              </button>
              {voucher.status === 'Đang chạy' && (
                <button className="flex-1 py-2 text-sm font-medium text-orange-600 bg-orange-50 rounded-xl hover:bg-orange-100 flex items-center justify-center gap-1">
                  <Pause className="w-4 h-4" /> Tạm dừng
                </button>
              )}
              <button className="flex-1 py-2 text-sm font-medium text-red-600 bg-red-50 rounded-xl hover:bg-red-100 flex items-center justify-center gap-1">
                <Trash2 className="w-4 h-4" /> Xóa
              </button>
            </div>
          </div>
        ))}
        
        {/* Empty Add New Card */}
        <div 
          onClick={() => setIsModalOpen(true)}
          className="bg-white rounded-3xl border-2 border-dashed border-gray-200 hover:border-primary-300 hover:bg-primary-50/50 transition-colors flex flex-col items-center justify-center cursor-pointer min-h-[300px]"
        >
          <div className="w-16 h-16 bg-primary-100 text-primary-500 rounded-full flex items-center justify-center mb-4">
            <Plus className="w-8 h-8" />
          </div>
          <p className="font-bold text-gray-700">Tạo voucher mới</p>
          <p className="text-sm text-gray-400 mt-1">Tùy chỉnh nhiều loại giảm giá</p>
        </div>
      </div>

      <CreateVoucherModal 
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onCreate={handleCreateVoucher}
      />
    </div>
  );
};

export default Vouchers;
