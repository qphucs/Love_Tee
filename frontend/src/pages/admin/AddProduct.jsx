import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { ArrowLeft, Upload, Plus, Trash2 } from 'lucide-react';

const AddProduct = () => {
  const navigate = useNavigate();
  const [formData, setFormData] = useState({
    name: '',
    sku: '',
    category: 'Couple',
    status: 'Đang bán',
    shortDescription: '',
    description: '',
    price: '',
    salePrice: '',
    stock: '',
    weight: '',
    showOnHome: true,
    isFeatured: false,
    allowCustom: false,
    isActive: true,
  });

  const [images, setImages] = useState([]);
  const [variants, setVariants] = useState([]);
  const [selectedSizes, setSelectedSizes] = useState([]);
  const [selectedColors, setSelectedColors] = useState([]);

  const sizes = ['S', 'M', 'L', 'XL', 'XXL'];
  const colors = [
    { name: 'Trắng', value: '#FFFFFF' },
    { name: 'Đen', value: '#000000' },
    { name: 'Hồng', value: '#FFC0CB' },
    { name: 'Đỏ', value: '#EF4444' }, // updated red to match typical tailwind red/brand red
    { name: 'Xanh', value: '#3B82F6' },
    { name: 'Vàng', value: '#EAB308' },
  ];

  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }));
  };

  const handleImageUpload = (e) => {
    const files = Array.from(e.target.files);
    const newImages = files.map(file => URL.createObjectURL(file));
    setImages(prev => [...prev, ...newImages]);
  };

  const toggleSize = (size) => {
    setSelectedSizes(prev => 
      prev.includes(size) ? prev.filter(s => s !== size) : [...prev, size]
    );
  };

  const toggleColor = (color) => {
    setSelectedColors(prev => 
      prev.find(c => c.name === color.name) 
        ? prev.filter(c => c.name !== color.name) 
        : [...prev, color]
    );
  };

  const addVariants = () => {
    const newVariants = [];
    selectedSizes.forEach(size => {
      selectedColors.forEach(color => {
        newVariants.push({
          id: Math.random().toString(36).substr(2, 9),
          size,
          color: color.name,
          price: formData.price,
          stock: 0,
          sku: `${formData.sku || 'SKU'}-${size}-${color.name.substring(0,2).toUpperCase()}`
        });
      });
    });
    setVariants(prev => [...prev, ...newVariants]);
  };

  const removeVariant = (id) => {
    setVariants(prev => prev.filter(v => v.id !== id));
  };

  const updateVariant = (id, field, value) => {
    setVariants(prev => prev.map(v => v.id === id ? { ...v, [field]: value } : v));
  };

  return (
    <div className="space-y-6 pb-24">
      {/* Header */}
      <div className="flex items-center gap-4">
        <button 
          onClick={() => navigate('/admin/products')}
          className="p-2 hover:bg-white border border-transparent hover:border-gray-200 rounded-xl transition-all hover:shadow-sm bg-gray-50/50"
        >
          <ArrowLeft className="w-5 h-5 text-gray-600" />
        </button>
        <div>
          <h2 className="text-xl font-bold text-gray-900">Thêm sản phẩm mới</h2>
          <div className="text-sm text-gray-500 mt-1">
            <Link to="/admin/products" className="hover:text-primary-600 transition-colors">Sản phẩm</Link> <span className="mx-1">/</span> <span className="text-gray-900">Thêm sản phẩm</span>
          </div>
        </div>
      </div>

      {/* Main Form */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column */}
        <div className="lg:col-span-2 space-y-6">
          {/* Card 1: Thông tin cơ bản */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-5">Thông tin cơ bản</h3>
            <div className="space-y-5">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Tên sản phẩm <span className="text-red-500">*</span></label>
                <input 
                  type="text" 
                  name="name"
                  value={formData.name}
                  onChange={handleInputChange}
                  className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-200 transition-all focus:bg-white"
                  placeholder="Nhập tên sản phẩm"
                />
                {/* Dummy error message */}
                {/* <p className="text-xs text-red-500 mt-1">Vui lòng nhập tên sản phẩm</p> */}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">SKU <span className="text-red-500">*</span></label>
                  <input 
                    type="text" 
                    name="sku"
                    value={formData.sku}
                    onChange={handleInputChange}
                    className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-200 transition-all focus:bg-white"
                    placeholder="VD: LVT-001"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">Danh mục</label>
                  <select 
                    name="category"
                    value={formData.category}
                    onChange={handleInputChange}
                    className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-200 transition-all focus:bg-white appearance-none"
                  >
                    <option>Couple</option>
                    <option>Basic</option>
                    <option>Đồ Thường</option>
                    <option>Custom</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Trạng thái</label>
                <select 
                  name="status"
                  value={formData.status}
                  onChange={handleInputChange}
                  className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-200 transition-all focus:bg-white appearance-none"
                >
                  <option>Đang bán</option>
                  <option>Nháp</option>
                  <option>Hết hàng</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Mô tả ngắn</label>
                <textarea 
                  name="shortDescription"
                  value={formData.shortDescription}
                  onChange={handleInputChange}
                  rows={2}
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-200 transition-all focus:bg-white resize-none"
                  placeholder="Mô tả ngắn gọn về sản phẩm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Mô tả chi tiết</label>
                <textarea 
                  name="description"
                  value={formData.description}
                  onChange={handleInputChange}
                  rows={6}
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-200 transition-all focus:bg-white resize-y"
                  placeholder="Nhập mô tả chi tiết"
                />
              </div>
            </div>
          </div>

          {/* Card 3: Giá & tồn kho */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-5">Giá & tồn kho</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Giá bán <span className="text-red-500">*</span></label>
                <div className="relative">
                  <input 
                    type="number" 
                    name="price"
                    value={formData.price}
                    onChange={handleInputChange}
                    className="w-full pl-4 pr-10 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-200 transition-all focus:bg-white"
                    placeholder="0"
                  />
                  <span className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-500 font-medium">đ</span>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Giá khuyến mãi</label>
                <div className="relative">
                  <input 
                    type="number" 
                    name="salePrice"
                    value={formData.salePrice}
                    onChange={handleInputChange}
                    className="w-full pl-4 pr-10 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-200 transition-all focus:bg-white"
                    placeholder="0"
                  />
                  <span className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-500 font-medium">đ</span>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Số lượng tồn kho <span className="text-red-500">*</span></label>
                <input 
                  type="number" 
                  name="stock"
                  value={formData.stock}
                  onChange={handleInputChange}
                  className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-200 transition-all focus:bg-white"
                  placeholder="0"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Cân nặng (gram)</label>
                <input 
                  type="number" 
                  name="weight"
                  value={formData.weight}
                  onChange={handleInputChange}
                  className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-200 transition-all focus:bg-white"
                  placeholder="500"
                />
              </div>
            </div>
          </div>

          {/* Card 4: Phân loại Size / Màu */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-5">Phân loại Size & Màu</h3>
            
            <div className="space-y-5 mb-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-3">Chọn Size</label>
                <div className="flex flex-wrap gap-2">
                  {sizes.map(size => (
                    <button
                      key={size}
                      onClick={() => toggleSize(size)}
                      className={`min-w-[3rem] px-4 py-2 rounded-xl text-sm font-medium transition-all border ${
                        selectedSizes.includes(size) 
                          ? 'border-primary-500 bg-primary-50 text-primary-700 shadow-sm' 
                          : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50 hover:border-gray-300'
                      }`}
                    >
                      {size}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-3">Chọn Màu</label>
                <div className="flex flex-wrap gap-3">
                  {colors.map(color => {
                    const isSelected = selectedColors.find(c => c.name === color.name);
                    return (
                      <button
                        key={color.name}
                        onClick={() => toggleColor(color)}
                        className={`flex items-center gap-2 px-3.5 py-2 rounded-full border transition-all ${
                          isSelected 
                            ? 'border-primary-500 bg-primary-50 shadow-sm' 
                            : 'border-gray-200 bg-white hover:bg-gray-50 hover:border-gray-300'
                        }`}
                      >
                        <span 
                          className="w-4 h-4 rounded-full shadow-inner border border-gray-200/50"
                          style={{ backgroundColor: color.value }}
                        />
                        <span className={`text-sm font-medium ${isSelected ? 'text-primary-700' : 'text-gray-700'}`}>
                          {color.name}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="pt-2">
                <button 
                  onClick={addVariants}
                  className="px-5 py-2.5 bg-primary-50 text-primary-600 rounded-xl text-sm font-medium flex items-center gap-2 hover:bg-primary-100 transition-colors border border-primary-100"
                >
                  <Plus className="w-4 h-4" /> Thêm biến thể
                </button>
              </div>
            </div>

            {/* Bảng biến thể */}
            {variants.length > 0 && (
              <div className="overflow-x-auto rounded-xl border border-gray-200">
                <table className="w-full text-left text-sm">
                  <thead className="bg-gray-50 text-gray-600 border-b border-gray-200">
                    <tr>
                      <th className="px-5 py-3.5 font-medium">Size</th>
                      <th className="px-5 py-3.5 font-medium">Màu</th>
                      <th className="px-5 py-3.5 font-medium">Giá</th>
                      <th className="px-5 py-3.5 font-medium">Tồn kho</th>
                      <th className="px-5 py-3.5 font-medium">SKU</th>
                      <th className="px-5 py-3.5 font-medium text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {variants.map(variant => (
                      <tr key={variant.id} className="hover:bg-gray-50/80 transition-colors">
                        <td className="px-5 py-3 font-medium text-gray-900">{variant.size}</td>
                        <td className="px-5 py-3 text-gray-600">
                          <div className="flex items-center gap-2">
                            <span 
                              className="w-3 h-3 rounded-full border border-gray-200"
                              style={{ backgroundColor: colors.find(c => c.name === variant.color)?.value }}
                            />
                            {variant.color}
                          </div>
                        </td>
                        <td className="px-5 py-3">
                          <input 
                            type="number"
                            value={variant.price}
                            onChange={(e) => updateVariant(variant.id, 'price', e.target.value)}
                            className="w-24 px-3 py-1.5 bg-white border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-200 transition-all"
                          />
                        </td>
                        <td className="px-5 py-3">
                          <input 
                            type="number"
                            value={variant.stock}
                            onChange={(e) => updateVariant(variant.id, 'stock', e.target.value)}
                            className="w-20 px-3 py-1.5 bg-white border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-200 transition-all"
                          />
                        </td>
                        <td className="px-5 py-3">
                          <input 
                            type="text"
                            value={variant.sku}
                            onChange={(e) => updateVariant(variant.id, 'sku', e.target.value)}
                            className="w-full min-w-[120px] px-3 py-1.5 bg-white border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-200 transition-all"
                          />
                        </td>
                        <td className="px-5 py-3 text-right">
                          <button 
                            onClick={() => removeVariant(variant.id)}
                            className="text-gray-400 hover:text-red-500 hover:bg-red-50 p-2 rounded-lg transition-colors inline-flex justify-center items-center"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Right Column */}
        <div className="space-y-6">
          {/* Card 2: Hình ảnh sản phẩm */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-5">Hình ảnh sản phẩm</h3>
            
            <div className="border-2 border-dashed border-gray-200 rounded-2xl p-8 flex flex-col items-center justify-center text-center hover:border-primary-400 transition-colors bg-gray-50/50 hover:bg-primary-50/30 group relative">
              <input 
                type="file" 
                multiple 
                accept="image/*"
                onChange={handleImageUpload}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
              />
              <div className="w-14 h-14 bg-white border border-gray-100 shadow-sm rounded-full flex items-center justify-center mb-4 group-hover:bg-primary-50 group-hover:border-primary-100 transition-colors">
                <Upload className="w-6 h-6 text-gray-400 group-hover:text-primary-500 transition-colors" />
              </div>
              <p className="text-sm font-medium text-gray-900 mb-1 group-hover:text-primary-600 transition-colors">Kéo thả ảnh vào đây</p>
              <p className="text-xs text-gray-500">hoặc bấm để tải lên từ thiết bị</p>
            </div>

            {images.length > 0 && (
              <div className="mt-5">
                <p className="text-sm font-medium text-gray-700 mb-3">Ảnh đã tải ({images.length})</p>
                <div className="grid grid-cols-3 gap-3">
                  {images.map((img, idx) => (
                    <div key={idx} className="relative aspect-square rounded-xl overflow-hidden border border-gray-200 group">
                      <img src={img} alt={`Preview ${idx}`} className="w-full h-full object-cover" />
                      <button 
                        onClick={() => setImages(images.filter((_, i) => i !== idx))}
                        className="absolute top-1.5 right-1.5 bg-black/50 text-white p-1.5 rounded-full opacity-0 group-hover:opacity-100 transition-opacity hover:bg-black/70"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                      {idx === 0 && (
                        <div className="absolute bottom-0 left-0 right-0 bg-primary-500/90 text-white text-[10px] text-center py-1 font-medium backdrop-blur-sm">
                          Ảnh đại diện
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Card 5: Tuỳ chọn hiển thị */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-5">Tuỳ chọn hiển thị</h3>
            
            <div className="space-y-4">
              <label className="flex items-center gap-3 cursor-pointer group">
                <div className="relative flex items-center">
                  <input 
                    type="checkbox" 
                    name="showOnHome"
                    checked={formData.showOnHome}
                    onChange={handleInputChange}
                    className="w-5 h-5 rounded border-gray-300 text-primary-500 focus:ring-primary-500 transition-all peer"
                  />
                </div>
                <span className="text-sm text-gray-700 group-hover:text-gray-900 transition-colors">Hiển thị trên trang chủ</span>
              </label>

              <label className="flex items-center gap-3 cursor-pointer group">
                <div className="relative flex items-center">
                  <input 
                    type="checkbox" 
                    name="isFeatured"
                    checked={formData.isFeatured}
                    onChange={handleInputChange}
                    className="w-5 h-5 rounded border-gray-300 text-primary-500 focus:ring-primary-500 transition-all peer"
                  />
                </div>
                <span className="text-sm text-gray-700 group-hover:text-gray-900 transition-colors">Sản phẩm nổi bật</span>
              </label>

              <label className="flex items-center gap-3 cursor-pointer group">
                <div className="relative flex items-center">
                  <input 
                    type="checkbox" 
                    name="allowCustom"
                    checked={formData.allowCustom}
                    onChange={handleInputChange}
                    className="w-5 h-5 rounded border-gray-300 text-primary-500 focus:ring-primary-500 transition-all peer"
                  />
                </div>
                <span className="text-sm text-gray-700 group-hover:text-gray-900 transition-colors">Cho phép custom tên/hình ảnh</span>
              </label>

              <div className="pt-5 mt-5 border-t border-gray-100">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-gray-900">Trạng thái hoạt động</p>
                    <p className="text-xs text-gray-500 mt-0.5">Bật/tắt sản phẩm trên web</p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input 
                      type="checkbox" 
                      name="isActive"
                      checked={formData.isActive}
                      onChange={handleInputChange}
                      className="sr-only peer" 
                    />
                    <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-primary-100 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary-500"></div>
                  </label>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Action Footer */}
      <div className="fixed bottom-0 left-0 right-0 bg-white/80 backdrop-blur-md border-t border-gray-200 p-4 lg:pl-[280px] z-50">
        <div className="max-w-7xl mx-auto flex items-center justify-end gap-3 px-4">
          <button 
            onClick={() => navigate('/admin/products')}
            className="px-6 py-2.5 bg-white border border-gray-200 text-gray-700 rounded-xl text-sm font-medium hover:bg-gray-50 hover:border-gray-300 transition-all"
          >
            Hủy
          </button>
          <button className="px-6 py-2.5 bg-white border border-primary-200 text-primary-600 rounded-xl text-sm font-medium hover:bg-primary-50 hover:border-primary-300 transition-all">
            Lưu nháp
          </button>
          <button className="px-6 py-2.5 bg-primary-600 text-white rounded-xl text-sm font-medium hover:bg-primary-700 transition-all shadow-sm hover:shadow-md active:bg-primary-800">
            Lưu sản phẩm
          </button>
        </div>
      </div>
    </div>
  );
};

export default AddProduct;
