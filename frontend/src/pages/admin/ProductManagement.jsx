import { Link } from 'react-router-dom';
import { Plus, Search, Filter, Download, Upload, MoreHorizontal, Edit, Trash } from 'lucide-react';
import { products } from '../../utils/mockData';

const ProductManagement = () => {
  return (
    <div className="space-y-6">
      {/* Header Actions */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h2 className="text-xl font-bold text-gray-900">Quản lý Sản phẩm</h2>
        <div className="flex gap-3">
          <button className="px-4 py-2 bg-white border border-gray-200 text-gray-600 rounded-xl text-sm font-medium flex items-center gap-2 hover:bg-gray-50 transition-colors">
            <Upload className="w-4 h-4" /> Nhập Excel
          </button>
          <button className="px-4 py-2 bg-white border border-gray-200 text-gray-600 rounded-xl text-sm font-medium flex items-center gap-2 hover:bg-gray-50 transition-colors">
            <Download className="w-4 h-4" /> Xuất Excel
          </button>
          <Link to="/admin/products/add" className="px-4 py-2 bg-primary-600 text-white rounded-xl text-sm font-medium flex items-center gap-2 hover:bg-primary-700 transition-colors shadow-sm">
            <Plus className="w-4 h-4" /> Thêm sản phẩm
          </Link>
        </div>
      </div>

      {/* KPI & Filters */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6 mb-6 pb-6 border-b border-gray-100">
          <div>
            <p className="text-sm text-gray-500 mb-1">Tổng sản phẩm</p>
            <p className="text-2xl font-bold text-gray-900">124</p>
          </div>
          <div>
            <p className="text-sm text-gray-500 mb-1">Đang bán</p>
            <p className="text-2xl font-bold text-green-600">118</p>
          </div>
          <div>
            <p className="text-sm text-gray-500 mb-1">Hết hàng</p>
            <p className="text-2xl font-bold text-red-600">6</p>
          </div>
          <div>
            <p className="text-sm text-gray-500 mb-1">Danh mục</p>
            <p className="text-2xl font-bold text-primary-600">8</p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row justify-between gap-4">
          <div className="relative w-full sm:w-96">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input 
              type="text" 
              placeholder="Tìm kiếm theo tên, SKU..." 
              className="w-full pl-10 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-200"
            />
          </div>
          <div className="flex gap-3">
            <select className="bg-white border border-gray-200 rounded-xl px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-200">
              <option>Tất cả danh mục</option>
              <option>Áo Cặp Basic</option>
              <option>Custom</option>
            </select>
            <button className="px-4 py-2 bg-white border border-gray-200 text-gray-600 rounded-xl text-sm font-medium flex items-center gap-2 hover:bg-gray-50">
              <Filter className="w-4 h-4" /> Lọc thêm
            </button>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm whitespace-nowrap">
            <thead className="bg-gray-50 text-gray-500">
              <tr>
                <th className="px-6 py-4 w-12"><input type="checkbox" className="rounded text-primary-500 focus:ring-primary-500" /></th>
                <th className="px-6 py-4 font-medium">Sản phẩm</th>
                <th className="px-6 py-4 font-medium">Danh mục</th>
                <th className="px-6 py-4 font-medium">Giá bán</th>
                <th className="px-6 py-4 font-medium">Size/Màu</th>
                <th className="px-6 py-4 font-medium">Tồn kho</th>
                <th className="px-6 py-4 font-medium">Trạng thái</th>
                <th className="px-6 py-4"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {products.map((product) => (
                <tr key={product.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-6 py-4"><input type="checkbox" className="rounded text-primary-500 focus:ring-primary-500" /></td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg overflow-hidden bg-gray-100 shrink-0">
                        <img src={product.image} alt={product.name} className="w-full h-full object-cover" />
                      </div>
                      <div>
                        <p className="font-medium text-gray-900 max-w-[200px] truncate">{product.name}</p>
                        <p className="text-xs text-gray-500">SKU: LVT-{product.id.toString().padStart(4, '0')}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-gray-600">{product.category}</td>
                  <td className="px-6 py-4 font-medium text-gray-900">{product.price.toLocaleString('vi-VN')}đ</td>
                  <td className="px-6 py-4">
                    <div className="flex flex-col gap-1">
                      <span className="text-xs text-gray-500">{product.sizes.length} sizes</span>
                      <div className="flex gap-1">
                        {product.colors.map((c, i) => (
                          <div key={i} className="w-3 h-3 rounded-full border border-gray-200" style={{ backgroundColor: c }}></div>
                        ))}
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4 font-medium text-gray-900">
                    {product.id === 1 ? '5' : '156'}
                  </td>
                  <td className="px-6 py-4">
                    <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-green-100 text-green-700">
                      Đang bán
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <div className="flex justify-end gap-2 text-gray-400">
                      <button className="hover:text-primary-600 p-1"><Edit className="w-4 h-4" /></button>
                      <button className="hover:text-red-600 p-1"><Trash className="w-4 h-4" /></button>
                      <button className="hover:text-gray-600 p-1"><MoreHorizontal className="w-4 h-4" /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="p-4 border-t border-gray-100 flex items-center justify-between text-sm text-gray-500">
          <p>Hiển thị 1-6 của 124 sản phẩm</p>
          <div className="flex gap-1">
            <button className="px-3 py-1 border border-gray-200 rounded hover:bg-gray-50">Trước</button>
            <button className="px-3 py-1 bg-primary-50 text-primary-600 font-medium rounded">1</button>
            <button className="px-3 py-1 hover:bg-gray-50 rounded">2</button>
            <button className="px-3 py-1 hover:bg-gray-50 rounded">3</button>
            <button className="px-3 py-1 border border-gray-200 rounded hover:bg-gray-50">Sau</button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ProductManagement;
