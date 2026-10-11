import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Heart, CalendarHeart, Gift, Star, ArrowRight } from 'lucide-react';
import ProductCard from '../components/ui/ProductCard';
import Loading from '../components/shared/Loading';
import { getCategories, getProducts } from '../services/productApi';
import { assetUrl } from '../services/apiClient';


const Home = () => {
  const [featuredProducts, setFeaturedProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [productError, setProductError] = useState('');

  useEffect(() => {
    getProducts({ size: 4, sort: 'createdAt,desc' })
      .then((data) => setFeaturedProducts(data?.items || []))
      .catch((err) => setProductError(err.message))
      .finally(() => setLoadingProducts(false));
    getCategories()
      // top-level categories first, those with an image first
      .then((data) => setCategories([...data].sort((a, b) => Number(Boolean(a.parentId)) - Number(Boolean(b.parentId))
        || Number(!a.imageUrl) - Number(!b.imageUrl)).slice(0, 4)))
      .catch(() => setCategories([]));
  }, []);

  return (
    <div className="pb-20">
      {/* Hero Section */}
      <section className="bg-gradient-to-br from-pinky-50 to-lavender-50 pt-10 pb-20 overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row items-center gap-12">
            <div className="flex-1 space-y-8 z-10">
              <motion.div 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6 }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/60 backdrop-blur-sm border border-pinky-200 text-primary-600 font-medium text-sm"
              >
                <Heart className="w-4 h-4 fill-primary-600" />
                Bộ sưu tập mùa tình yêu 2023
              </motion.div>
              
              <motion.h1 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.1 }}
                className="text-5xl md:text-6xl font-extrabold text-gray-900 leading-tight"
              >
                Gắn kết yêu thương <br />
                qua từng <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary-500 to-pinky-400">sợi vải</span>
              </motion.h1>
              
              <motion.p 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.2 }}
                className="text-lg text-gray-600 max-w-lg leading-relaxed"
              >
                Áo đôi thiết kế riêng cho hai bạn. Thể hiện tình yêu một cách tinh tế và độc đáo nhất.
              </motion.p>
              
              <motion.div 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.3 }}
                className="flex flex-wrap items-center gap-4"
              >
                <Link to="/products" className="btn-primary flex items-center gap-2 text-lg px-8 py-4">
                  Khám phá ngay <ArrowRight className="w-5 h-5" />
                </Link>
                <Link to="/products?allowCustomization=true" className="btn-secondary text-lg px-8 py-4">
                  Tự thiết kế áo
                </Link>
              </motion.div>
            </div>
            
            <motion.div 
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.8 }}
              className="flex-1 relative"
            >
              <div className="absolute inset-0 bg-gradient-to-tr from-primary-200 to-pinky-200 rounded-[3rem] rotate-3 scale-105 opacity-50 blur-2xl"></div>
              <img 
                src="https://images.unsplash.com/photo-1517423568366-8b83523034fd?q=80&w=1000&auto=format&fit=crop" 
                alt="Couple" 
                className="relative rounded-[3rem] shadow-2xl object-cover h-[600px] w-full border-4 border-white"
              />
              {/* Floating Element */}
              <motion.div 
                animate={{ y: [0, -10, 0] }}
                transition={{ repeat: Infinity, duration: 3, ease: "easeInOut" }}
                className="absolute -bottom-6 -left-6 bg-white p-4 rounded-2xl shadow-xl flex items-center gap-4"
              >
                <div className="w-12 h-12 bg-pinky-100 rounded-full flex items-center justify-center text-primary-500">
                  <Star className="w-6 h-6 fill-primary-500" />
                </div>
                <div>
                  <p className="text-sm text-gray-500 font-medium">Đánh giá 5 sao</p>
                  <p className="font-bold text-gray-900">+2,000 cặp đôi</p>
                </div>
              </motion.div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Categories */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            {categories.map((category) => (
              <Link to={`/products?categoryId=${category.categoryId}`} key={category.categoryId} className="group relative h-48 rounded-2xl overflow-hidden shadow-soft">
                {category.imageUrl ? (
                  <img src={assetUrl(category.imageUrl)} alt={category.categoryName} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700" />
                ) : (
                  // an older category without an image (every new category has one)
                  <div className="w-full h-full bg-gradient-to-br from-pinky-200 to-lavender-200 group-hover:scale-110 transition-transform duration-700" />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent"></div>
                <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between">
                  <h3 className="text-white font-semibold text-lg">{category.categoryName}</h3>
                  <div className="w-8 h-8 rounded-full bg-white/20 backdrop-blur flex items-center justify-center text-white">
                    <ArrowRight className="w-4 h-4" />
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Featured Products */}
      <section className="py-20 bg-lavender-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-gray-900 mb-4">Sản phẩm được yêu thích nhất mùa này</h2>
            <p className="text-gray-500">Những thiết kế đang làm mưa làm gió trong cộng đồng các cặp đôi.</p>
          </div>
          
          {loadingProducts ? (
            <Loading text="Đang tải sản phẩm..." />
          ) : productError ? (
            <p className="text-center text-sm text-red-600">Không tải được sản phẩm: {productError}</p>
          ) : featuredProducts.length === 0 ? (
            <p className="text-center text-sm text-gray-500">Cửa hàng chưa có sản phẩm nào.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {featuredProducts.map((product) => (
                <ProductCard key={product.productId} product={product} />
              ))}
            </div>
          )}
          
          <div className="text-center mt-12">
            <Link to="/products" className="btn-secondary inline-block">Xem tất cả sản phẩm</Link>
          </div>
        </div>
      </section>

      {/* Love Day Banner */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="bg-gradient-to-r from-pinky-100 to-lavender-100 rounded-3xl p-8 md:p-12 flex flex-col md:flex-row items-center justify-between gap-8 relative overflow-hidden">
            <div className="absolute top-0 right-0 w-64 h-64 bg-primary-200 rounded-full blur-3xl opacity-20 -translate-y-1/2 translate-x-1/2"></div>
            
            <div className="flex-1 space-y-6 relative z-10">
              <div className="inline-flex items-center gap-2 text-primary-600 font-medium">
                <CalendarHeart className="w-5 h-5" />
                Love Day Tracker
              </div>
              <h2 className="text-3xl md:text-4xl font-bold text-gray-900">
                Đếm từng ngày yêu, <br />nhận ngàn ưu đãi
              </h2>
              <p className="text-gray-600 max-w-md">
                Tạo hồ sơ cặp đôi để lưu giữ kỷ niệm, theo dõi số ngày yêu và nhận voucher lên đến 500K cho các cột mốc đặc biệt.
              </p>
              <Link to="/loveday" className="btn-primary inline-flex items-center gap-2">
                Tạo hồ sơ ngay <Gift className="w-4 h-4" />
              </Link>
            </div>
            
            <div className="flex-1 flex justify-center relative z-10">
              <div className="bg-white p-6 rounded-2xl shadow-xl w-full max-w-sm">
                <div className="text-center mb-6">
                  <p className="text-sm text-gray-500 font-medium uppercase tracking-wider">Đã yêu nhau</p>
                  <div className="flex justify-center items-end gap-2 mt-2">
                    <span className="text-5xl font-black text-primary-500">365</span>
                    <span className="text-xl font-bold text-gray-400 mb-1">Ngày</span>
                  </div>
                </div>
                <div className="bg-pinky-50 rounded-xl p-4 flex items-center justify-between border border-pinky-100 border-dashed">
                  <div>
                    <p className="font-bold text-primary-600">Voucher 1 Năm</p>
                    <p className="text-xs text-gray-500">Giảm 20% cho đơn hàng tiếp theo</p>
                  </div>
                  <button className="bg-primary-500 text-white text-xs font-bold px-3 py-1.5 rounded-lg">Lưu ngay</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

    </div>
  );
};

export default Home;
