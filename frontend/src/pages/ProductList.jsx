import { useState } from 'react';
import { Filter, ChevronDown, LayoutGrid, List } from 'lucide-react';
import ProductCard from '../components/ui/ProductCard';
import { products } from '../utils/mockData';

const ProductList = () => {
  const [view, setView] = useState('grid');
  
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Breadcrumb */}
      <nav className="text-sm text-gray-500 mb-8">
        Trang chủ <span className="mx-2">/</span> <span className="text-gray-900 font-medium">Bộ Sưu Tập Áo Đôi Tình Yêu</span>
      </nav>

      <div className="flex flex-col lg:flex-row gap-8">
        {/* Sidebar Filter */}
        <aside className="w-full lg:w-64 flex-shrink-0">
          <div className="bg-white p-6 rounded-2xl shadow-soft border border-gray-100">
            <div className="flex items-center gap-2 mb-6 font-bold text-gray-900 pb-4 border-b border-gray-100">
              <Filter className="w-5 h-5" /> Bộ lọc
            </div>

            <div className="space-y-6">
              <div>
                <h4 className="font-semibold text-gray-900 mb-3 text-sm">Danh mục</h4>
                <div className="space-y-2">
                  {['Tất cả', 'Áo Cặp Basic', 'Đồ Thường', 'Couple Hoodie', 'Custom'].map(cat => (
                    <label key={cat} className="flex items-center gap-2 cursor-pointer">
                      <input type="checkbox" className="rounded text-primary-500 focus:ring-primary-500" />
                      <span className="text-sm text-gray-600">{cat}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <h4 className="font-semibold text-gray-900 mb-3 text-sm">Kích cỡ</h4>
                <div className="flex flex-wrap gap-2">
                  {['S', 'M', 'L', 'XL', 'XXL'].map(size => (
                    <button key={size} className="w-10 h-10 rounded-xl border border-gray-200 text-sm font-medium text-gray-600 hover:border-primary-500 hover:text-primary-500 transition-colors">
                      {size}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <h4 className="font-semibold text-gray-900 mb-3 text-sm">Màu sắc</h4>
                <div className="flex flex-wrap gap-2">
                  {['#ffffff', '#000000', '#fbcfe8', '#e11d48', '#8b5cf6'].map(color => (
                    <button 
                      key={color} 
                      className="w-8 h-8 rounded-full border border-gray-200 shadow-sm"
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </aside>

        {/* Main Content */}
        <div className="flex-1">
          <div className="flex flex-col sm:flex-row justify-between items-center mb-6 gap-4">
            <h1 className="text-2xl font-bold text-gray-900">Bộ Sưu Tập Áo Đôi Tình Yêu</h1>
            
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2 bg-white px-4 py-2 rounded-xl border border-gray-100 shadow-sm cursor-pointer">
                <span className="text-sm text-gray-600">Sắp xếp: Mới nhất</span>
                <ChevronDown className="w-4 h-4 text-gray-400" />
              </div>
              
              <div className="flex bg-white rounded-xl border border-gray-100 p-1 shadow-sm hidden sm:flex">
                <button 
                  className={`p-1.5 rounded-lg ${view === 'grid' ? 'bg-primary-50 text-primary-600' : 'text-gray-400 hover:text-gray-600'}`}
                  onClick={() => setView('grid')}
                >
                  <LayoutGrid className="w-5 h-5" />
                </button>
                <button 
                  className={`p-1.5 rounded-lg ${view === 'list' ? 'bg-primary-50 text-primary-600' : 'text-gray-400 hover:text-gray-600'}`}
                  onClick={() => setView('list')}
                >
                  <List className="w-5 h-5" />
                </button>
              </div>
            </div>
          </div>

          <div className="flex gap-2 mb-6">
            <span className="inline-flex items-center px-3 py-1 rounded-full bg-pinky-50 border border-pinky-100 text-xs font-medium text-primary-600">
              Màu: Hồng Pastel x
            </span>
          </div>

          <div className={`grid gap-6 ${view === 'grid' ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3' : 'grid-cols-1'}`}>
            {products.map(product => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
          
          {/* Pagination */}
          <div className="mt-12 flex justify-center">
            <div className="flex gap-2">
              {[1, 2, 3, '...', 8].map((page, i) => (
                <button 
                  key={i} 
                  className={`w-10 h-10 rounded-xl flex items-center justify-center font-medium transition-colors ${
                    page === 1 ? 'bg-primary-600 text-white shadow-soft' : 'bg-white text-gray-600 border border-gray-200 hover:border-primary-500 hover:text-primary-500'
                  }`}
                >
                  {page}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ProductList;
