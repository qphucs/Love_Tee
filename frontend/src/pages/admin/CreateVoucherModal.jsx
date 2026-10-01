import React, { useState, useEffect } from 'react';
import { X, Tag, Gift, Truck, Ticket } from 'lucide-react';

const initialForm = {
  code: '',
  title: '',
  discountType: 'percent',
  discountValue: '',
  maxDiscountAmount: '',
  minInvoiceValue: '',
  usageLimit: '',
  isCoupleOnly: false,
  isActive: true,
  startDate: '',
  endDate: ''
};

const CreateVoucherModal = ({ isOpen, onClose, onCreate }) => {
  const [form, setForm] = useState(initialForm);
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (isOpen) {
      setForm(initialForm);
      setErrors({});
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    let newValue = type === 'checkbox' ? checked : value;
    
    if (name === 'code') {
      newValue = value.toUpperCase();
    }
    
    setForm(prev => ({ ...prev, [name]: newValue }));
    if (errors[name]) {
      setErrors(prev => ({ ...prev, [name]: '' }));
    }
  };

  const validate = () => {
    const newErrors = {};
    if (!form.code.trim()) newErrors.code = 'Vui lòng nhập mã voucher';
    if (!form.title.trim()) newErrors.title = 'Vui lòng nhập tên voucher';
    if (!form.discountType) newErrors.discountType = 'Vui lòng chọn loại giảm giá';
    
    if (form.discountValue === '' || Number(form.discountValue) < 0) {
      newErrors.discountValue = 'Giá trị giảm không hợp lệ';
    } else if (form.discountType === 'percent' && Number(form.discountValue) > 100) {
      newErrors.discountValue = 'Phần trăm giảm không được vượt quá 100';
    }

    if (form.startDate && form.endDate && new Date(form.endDate) <= new Date(form.startDate)) {
      newErrors.endDate = 'Ngày kết thúc phải sau ngày bắt đầu';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (validate()) {
      onCreate(form);
    }
  };

  const getPreviewIcon = () => {
    if (form.discountType === 'free_shipping') return <Truck className="w-6 h-6" />;
    if (form.discountType === 'gift') return <Gift className="w-6 h-6" />;
    return <Tag className="w-6 h-6" />;
  };

  const getPreviewBg = () => {
    if (form.discountType === 'free_shipping') return 'bg-green-500';
    if (form.discountType === 'gift') return 'bg-pink-500';
    return 'bg-primary-500';
  };

  const getPreviewValue = () => {
    if (form.discountType === 'percent') return `${form.discountValue || 0}%`;
    if (form.discountType === 'fixed') return `${form.discountValue || 0}đ`;
    if (form.discountType === 'free_shipping') return `Freeship ${form.maxDiscountAmount ? `tối đa ${form.maxDiscountAmount}đ` : ''}`;
    if (form.discountType === 'gift') return form.title || 'Quà tặng';
    return '';
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6">
      {/* Overlay */}
      <div 
        className="absolute inset-0 bg-black/40 backdrop-blur-sm transition-opacity" 
        onClick={onClose}
      />
      
      {/* Modal */}
      <div className="relative bg-white rounded-3xl shadow-xl w-full max-w-5xl max-h-[90vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-6 py-5 border-b border-gray-100 flex justify-between items-center shrink-0">
          <div>
            <h2 className="text-xl font-bold text-gray-900">Tạo voucher mới</h2>
            <p className="text-sm text-gray-500 mt-1">Thiết lập mã giảm giá, điều kiện áp dụng và thời gian hiệu lực.</p>
          </div>
          <button 
            onClick={onClose}
            className="w-10 h-10 rounded-full bg-gray-50 flex items-center justify-center text-gray-500 hover:bg-gray-100 hover:text-gray-700 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">
          <form id="voucher-form" onSubmit={handleSubmit} className="flex flex-col lg:flex-row gap-8">
            
            {/* Form Fields - Left Side */}
            <div className="flex-1 space-y-8">
              
              {/* 1. Thông tin cơ bản */}
              <section className="space-y-4">
                <h3 className="text-base font-semibold text-gray-900 flex items-center gap-2">
                  <div className="w-6 h-6 rounded bg-primary-50 text-primary-600 flex items-center justify-center text-sm">1</div>
                  Thông tin cơ bản
                </h3>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="block text-sm font-medium text-gray-700">Mã voucher <span className="text-red-500">*</span></label>
                    <input
                      type="text"
                      name="code"
                      value={form.code}
                      onChange={handleChange}
                      placeholder="VD: COUPLE10"
                      className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-primary-100 focus:border-primary-500 transition-all text-sm outline-none font-semibold uppercase"
                    />
                    {errors.code && <p className="text-xs text-red-500">{errors.code}</p>}
                  </div>
                  
                  <div className="space-y-1.5">
                    <label className="block text-sm font-medium text-gray-700">Tên voucher <span className="text-red-500">*</span></label>
                    <input
                      type="text"
                      name="title"
                      value={form.title}
                      onChange={handleChange}
                      placeholder="VD: Giảm 10% cho cặp đôi"
                      className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-primary-100 focus:border-primary-500 transition-all text-sm outline-none"
                    />
                    {errors.title && <p className="text-xs text-red-500">{errors.title}</p>}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <label className="block text-sm font-medium text-gray-700">Loại giảm giá <span className="text-red-500">*</span></label>
                    <select
                      name="discountType"
                      value={form.discountType}
                      onChange={handleChange}
                      className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-primary-100 focus:border-primary-500 transition-all text-sm outline-none cursor-pointer appearance-none"
                    >
                      <option value="percent">Giảm theo %</option>
                      <option value="fixed">Giảm số tiền</option>
                      <option value="free_shipping">Miễn phí vận chuyển</option>
                      <option value="gift">Quà tặng</option>
                    </select>
                  </div>
                  
                  <div className="space-y-1.5">
                    <label className="block text-sm font-medium text-gray-700">Giá trị giảm <span className="text-red-500">*</span></label>
                    <input
                      type="number"
                      name="discountValue"
                      value={form.discountValue}
                      onChange={handleChange}
                      placeholder="0"
                      min="0"
                      className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-primary-100 focus:border-primary-500 transition-all text-sm outline-none"
                    />
                    {errors.discountValue && <p className="text-xs text-red-500">{errors.discountValue}</p>}
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-sm font-medium text-gray-700">Giảm tối đa</label>
                    <input
                      type="number"
                      name="maxDiscountAmount"
                      value={form.maxDiscountAmount}
                      onChange={handleChange}
                      placeholder="0"
                      min="0"
                      className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-primary-100 focus:border-primary-500 transition-all text-sm outline-none"
                    />
                  </div>
                </div>
              </section>

              {/* 2. Điều kiện áp dụng */}
              <section className="space-y-4">
                <h3 className="text-base font-semibold text-gray-900 flex items-center gap-2">
                  <div className="w-6 h-6 rounded bg-primary-50 text-primary-600 flex items-center justify-center text-sm">2</div>
                  Điều kiện áp dụng
                </h3>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="block text-sm font-medium text-gray-700">Giá trị đơn tối thiểu</label>
                    <input
                      type="number"
                      name="minInvoiceValue"
                      value={form.minInvoiceValue}
                      onChange={handleChange}
                      placeholder="0"
                      min="0"
                      className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-primary-100 focus:border-primary-500 transition-all text-sm outline-none"
                    />
                  </div>
                  
                  <div className="space-y-1.5">
                    <label className="block text-sm font-medium text-gray-700">Giới hạn lượt dùng</label>
                    <input
                      type="number"
                      name="usageLimit"
                      value={form.usageLimit}
                      onChange={handleChange}
                      placeholder="VD: 100"
                      min="1"
                      className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-primary-100 focus:border-primary-500 transition-all text-sm outline-none"
                    />
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-6 mt-4">
                  <label className="flex items-center gap-3 cursor-pointer">
                    <div className="relative">
                      <input 
                        type="checkbox" 
                        name="isCoupleOnly"
                        checked={form.isCoupleOnly}
                        onChange={handleChange}
                        className="sr-only peer" 
                      />
                      <div className="w-11 h-6 bg-gray-200 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary-500"></div>
                    </div>
                    <span className="text-sm font-medium text-gray-700">Chỉ dành cho Couple</span>
                  </label>

                  <label className="flex items-center gap-3 cursor-pointer">
                    <div className="relative">
                      <input 
                        type="checkbox" 
                        name="isActive"
                        checked={form.isActive}
                        onChange={handleChange}
                        className="sr-only peer" 
                      />
                      <div className="w-11 h-6 bg-gray-200 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary-500"></div>
                    </div>
                    <span className="text-sm font-medium text-gray-700">Kích hoạt voucher ngay</span>
                  </label>
                </div>
              </section>

              {/* 3. Thời gian hiệu lực */}
              <section className="space-y-4">
                <h3 className="text-base font-semibold text-gray-900 flex items-center gap-2">
                  <div className="w-6 h-6 rounded bg-primary-50 text-primary-600 flex items-center justify-center text-sm">3</div>
                  Thời gian hiệu lực
                </h3>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="block text-sm font-medium text-gray-700">Ngày bắt đầu</label>
                    <input
                      type="date"
                      name="startDate"
                      value={form.startDate}
                      onChange={handleChange}
                      className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-primary-100 focus:border-primary-500 transition-all text-sm outline-none"
                    />
                  </div>
                  
                  <div className="space-y-1.5">
                    <label className="block text-sm font-medium text-gray-700">Ngày kết thúc</label>
                    <input
                      type="date"
                      name="endDate"
                      value={form.endDate}
                      onChange={handleChange}
                      className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-primary-100 focus:border-primary-500 transition-all text-sm outline-none"
                    />
                    {errors.endDate && <p className="text-xs text-red-500">{errors.endDate}</p>}
                  </div>
                </div>
              </section>
            </div>

            {/* Preview Voucher - Right Side */}
            <div className="lg:w-80 shrink-0">
              <h3 className="text-sm font-bold text-gray-900 mb-4 uppercase tracking-wider">Xem trước Voucher</h3>
              
              <div className="bg-white rounded-3xl p-6 border border-primary-100 shadow-soft sticky top-0">
                <div className="flex justify-between items-start mb-4">
                  <div className="flex gap-3">
                    <div className={`w-12 h-12 rounded-xl flex items-center justify-center shadow-sm shrink-0 text-white ${getPreviewBg()}`}>
                      {getPreviewIcon()}
                    </div>
                    <div>
                      <h4 className="font-black text-lg text-gray-900 tracking-wide break-all line-clamp-1">
                        {form.code || 'MÃ VOUCHER'}
                      </h4>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${form.isActive ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                        {form.isActive ? 'ĐANG CHẠY' : 'TẠM DỪNG'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="space-y-3 mb-6 relative">
                  <div className="flex justify-between items-center text-sm border-b border-gray-50 pb-2">
                    <span className="text-gray-500">Giảm:</span>
                    <span className="font-bold text-gray-900 text-base">{getPreviewValue() || '0'}</span>
                  </div>
                  <div className="flex justify-between items-center text-sm border-b border-gray-50 pb-2">
                    <span className="text-gray-500">Điều kiện:</span>
                    <span className="font-medium text-gray-700 text-right">
                      {form.minInvoiceValue ? `Đơn từ ${form.minInvoiceValue}đ` : 'Không giới hạn'}
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-sm border-b border-gray-50 pb-2">
                    <span className="text-gray-500">Hạn sử dụng:</span>
                    <span className="font-medium text-gray-700">
                      {form.endDate ? new Date(form.endDate).toLocaleDateString('vi-VN') : 'Không hạn'}
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-sm">
                    <span className="text-gray-500">Lượt dùng:</span>
                    <span className="font-medium text-primary-600">0 / {form.usageLimit || '∞'}</span>
                  </div>
                </div>

                <div className="w-full py-2.5 text-sm font-semibold text-primary-600 bg-primary-50 rounded-xl text-center">
                  Preview Card
                </div>
              </div>
            </div>
            
          </form>
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-gray-100 flex justify-end gap-3 bg-gray-50/50 shrink-0">
          <button 
            type="button"
            onClick={onClose}
            className="px-6 py-2.5 text-sm font-semibold text-gray-600 bg-white border border-gray-200 rounded-full hover:bg-gray-50 transition-colors shadow-sm"
          >
            Hủy
          </button>
          <button 
            form="voucher-form"
            type="submit"
            className="px-6 py-2.5 text-sm font-semibold text-white bg-primary-600 rounded-full hover:bg-primary-700 transition-colors shadow-sm shadow-primary-500/30"
          >
            Tạo voucher
          </button>
        </div>
      </div>
    </div>
  );
};

export default CreateVoucherModal;
