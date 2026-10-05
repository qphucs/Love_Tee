import { useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { Star, Heart, Share2, ShoppingCart, Info, CheckCircle2, Check } from 'lucide-react';
import { products } from '../utils/mockData';
import { cartApi } from '../services/cartApi';

const ProductDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const product = products.find(p => p.id === Number(id)) || products[0];
  
  const [selectedColor, setSelectedColor] = useState(product.colors[0]);
  const [maleSize, setMaleSize] = useState('L');
  const [femaleSize, setFemaleSize] = useState('M');
  const [quantity, setQuantity] = useState(1);
  const [customText, setCustomText] = useState('');
  const [adding, setAdding] = useState(false);
  const [addedMessage, setAddedMessage] = useState('');

  const handleAddToCart = async (redirect = null) => {
    try {
      setAdding(true);
      await cartApi.addToCart({
        variantId: product.id || 1,
        quantity: quantity,
        productInfo: {
          name: product.name,
          price: product.price,
          image: product.image,
          color: selectedColor,
          size: `Nam: ${maleSize} / Nữ: ${femaleSize}`,
        },
      });

      if (redirect) {
        navigate(redirect);
      } else {
        setAddedMessage('Đã thêm sản phẩm vào giỏ hàng!');
        setTimeout(() => setAddedMessage(''), 3000);
      }
    } catch (err) {
      console.warn('API error when adding to cart:', err);
      if (redirect) {
        navigate(redirect);
      } else {
        setAddedMessage('Đã thêm vào giỏ hàng!');
        setTimeout(() => setAddedMessage(''), 3000);
      }
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <nav className="text-sm text-gray-500 mb-8">
        Trang chủ <span className="mx-2">/</span> Bộ sưu tập <span className="mx-2">/</span> <span className="text-gray-900 font-medium">{product.name}</span>
      </nav>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 mb-16">
        {/* Gallery */}
        <div className="space-y-4">
          <div className="aspect-[4/5] bg-gray-100 rounded-3xl overflow-hidden relative">
            <img src={product.image} alt={product.name} className="w-full h-full object-cover" />
            <button className="absolute top-4 right-4 w-12 h-12 bg-white/90 backdrop-blur rounded-full flex items-center justify-center text-gray-400 hover:text-primary-500 transition-colors shadow-md z-10">
              <Heart className="w-6 h-6" />
            </button>
          </div>
          <div className="grid grid-cols-4 gap-4">
            {[1,2,3,4].map(i => (
              <div key={i} className="aspect-square bg-gray-100 rounded-2xl overflow-hidden cursor-pointer border-2 border-transparent hover:border-primary-400 transition-colors">
                <img src={product.image} alt="Thumbnail" className="w-full h-full object-cover" />
              </div>
            ))}
          </div>
        </div>

        {/* Product Info */}
        <div className="flex flex-col">
          {product.badge && (
            <span className="inline-block px-3 py-1 bg-pinky-100 text-primary-600 text-xs font-bold rounded-full w-max mb-4">
              {product.badge}
            </span>
          )}
          
          <h1 className="text-3xl font-bold text-gray-900 mb-2">{product.name}</h1>
          
          <div className="flex items-center gap-4 mb-6">
            <div className="flex items-center gap-1">
              {[1,2,3,4,5].map(i => (
                <Star key={i} className={`w-4 h-4 ${i <= Math.floor(product.rating) ? 'text-yellow-400 fill-yellow-400' : 'text-gray-300'}`} />
              ))}
            </div>
            <span className="text-sm text-gray-500">{product.rating} ({product.reviews} đánh giá)</span>
            <span className="text-gray-300">|</span>
            <span className="text-sm text-green-500 font-medium flex items-center gap-1">
              <CheckCircle2 className="w-4 h-4" /> Còn hàng
            </span>
          </div>

          <div className="flex items-end gap-3 mb-8">
            <span className="text-3xl font-bold text-primary-600">{product.price.toLocaleString('vi-VN')}đ</span>
            {product.originalPrice > product.price && (
              <span className="text-lg text-gray-400 line-through mb-1">{product.originalPrice.toLocaleString('vi-VN')}đ</span>
            )}
          </div>

          <div className="space-y-6 mb-8 flex-1">
            {/* Color Selection */}
            <div>
              <h4 className="font-semibold text-gray-900 mb-3 text-sm">Màu sắc</h4>
              <div className="flex flex-wrap gap-3">
                {product.colors.map(color => (
                  <button 
                    key={color} 
                    onClick={() => setSelectedColor(color)}
                    className={`w-10 h-10 rounded-full border-2 shadow-sm transition-all ${selectedColor === color ? 'border-primary-500 scale-110' : 'border-gray-200'}`}
                    style={{ backgroundColor: color }}
                  />
                ))}
              </div>
            </div>

            {/* Size Selection */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <div className="flex justify-between mb-3">
                  <h4 className="font-semibold text-gray-900 text-sm">Size Nam</h4>
                  <a href="#" className="text-xs text-primary-600 font-medium hover:underline">Bảng size</a>
                </div>
                <div className="flex flex-wrap gap-2">
                  {['M', 'L', 'XL', 'XXL'].map(size => (
                    <button 
                      key={`m-${size}`} 
                      onClick={() => setMaleSize(size)}
                      className={`w-12 h-12 rounded-xl border text-sm font-medium transition-colors ${maleSize === size ? 'border-primary-500 bg-primary-50 text-primary-600' : 'border-gray-200 text-gray-600 hover:border-primary-300'}`}
                    >
                      {size}
                    </button>
                  ))}
                </div>
              </div>
              
              <div>
                <div className="flex justify-between mb-3">
                  <h4 className="font-semibold text-gray-900 text-sm">Size Nữ</h4>
                </div>
                <div className="flex flex-wrap gap-2">
                  {['S', 'M', 'L', 'XL'].map(size => (
                    <button 
                      key={`f-${size}`} 
                      onClick={() => setFemaleSize(size)}
                      className={`w-12 h-12 rounded-xl border text-sm font-medium transition-colors ${femaleSize === size ? 'border-primary-500 bg-primary-50 text-primary-600' : 'border-gray-200 text-gray-600 hover:border-primary-300'}`}
                    >
                      {size}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Custom Text (if category is Custom) */}
            {product.category === 'Custom' && (
              <div>
                <h4 className="font-semibold text-gray-900 mb-3 text-sm flex items-center gap-2">
                  In tên/Ngày kỷ niệm (Tùy chọn) <Info className="w-4 h-4 text-gray-400" />
                </h4>
                <input 
                  type="text" 
                  value={customText}
                  onChange={(e) => setCustomText(e.target.value)}
                  placeholder="VD: H & T 14.02.2023" 
                  className="input-field"
                />
              </div>
            )}

            {/* Quantity */}
            <div>
              <h4 className="font-semibold text-gray-900 mb-3 text-sm">Số lượng (Cặp)</h4>
              <div className="flex items-center gap-4">
                <div className="flex items-center border border-gray-200 rounded-xl overflow-hidden bg-white">
                  <button 
                    onClick={() => setQuantity(Math.max(1, quantity - 1))}
                    className="w-10 h-10 flex items-center justify-center text-gray-500 hover:bg-gray-50 hover:text-primary-600 transition-colors"
                  >
                    -
                  </button>
                  <span className="w-12 text-center font-medium text-gray-900">{quantity}</span>
                  <button 
                    onClick={() => setQuantity(quantity + 1)}
                    className="w-10 h-10 flex items-center justify-center text-gray-500 hover:bg-gray-50 hover:text-primary-600 transition-colors"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>
          </div>

          {addedMessage && (
            <div className="mb-4 p-3 bg-green-50 border border-green-200 text-green-700 text-sm font-medium rounded-xl flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-green-600 flex-shrink-0" />
              <span>{addedMessage}</span>
              <Link to="/cart" className="ml-auto underline font-semibold text-green-800">
                Xem giỏ hàng
              </Link>
            </div>
          )}

          <div className="flex gap-4">
            <button
              onClick={() => handleAddToCart(null)}
              disabled={adding}
              className="flex-1 btn-primary py-4 flex items-center justify-center gap-2 text-lg disabled:opacity-60 cursor-pointer"
            >
              <ShoppingCart className="w-5 h-5" /> {adding ? 'Đang thêm...' : 'Thêm vào giỏ'}
            </button>
            <button
              onClick={() => handleAddToCart('/checkout')}
              disabled={adding}
              className="flex-1 bg-gray-900 text-white font-medium py-4 px-6 rounded-xl hover:bg-gray-800 transition-all text-center text-lg disabled:opacity-60 cursor-pointer"
            >
              Mua ngay
            </button>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-t border-gray-100 pt-12">
        <div className="flex items-center gap-8 border-b border-gray-100 mb-8">
          <button className="text-primary-600 font-semibold pb-4 border-b-2 border-primary-500">Chi tiết sản phẩm</button>
          <button className="text-gray-500 font-medium pb-4 hover:text-gray-900">Bảng size</button>
          <button className="text-gray-500 font-medium pb-4 hover:text-gray-900">Đánh giá (124)</button>
        </div>
        
        <div className="prose prose-pink max-w-none text-gray-600">
          <p>Áo đôi thiết kế độc quyền từ LoveTee, mang thông điệp tình yêu tinh tế. Chất liệu cotton 100% cao cấp, thoáng mát, thấm hút mồ hôi tốt.</p>
          <ul>
            <li>Chất liệu: 100% Cotton Premium 2 chiều</li>
            <li>Định lượng: 250gsm dày dặn, đứng form</li>
            <li>Hình in: Công nghệ in Pet cao cấp, không bong tróc</li>
            <li>Thiết kế: Oversize năng động, trẻ trung</li>
          </ul>
        </div>
      </div>
    </div>
  );
};

export default ProductDetail;
