import { Heart, Gift, Camera, Calendar, Clock, Lock } from 'lucide-react';
import ProductCard from '../components/ui/ProductCard';
import { products } from '../utils/mockData';
import { motion } from 'framer-motion';

const LoveDay = () => {
  return (
    <div className="bg-lavender-50 min-h-screen pb-20">
      {/* Hero Section */}
      <div className="relative bg-gradient-to-b from-pinky-100 to-lavender-50 pt-20 pb-32 overflow-hidden">
        <div className="absolute top-0 left-0 w-full h-full">
          <div className="absolute top-10 left-10 w-32 h-32 bg-primary-200 rounded-full blur-3xl opacity-30"></div>
          <div className="absolute top-20 right-20 w-48 h-48 bg-purple-200 rounded-full blur-3xl opacity-30"></div>
        </div>

        <div className="max-w-4xl mx-auto px-4 relative z-10 text-center">
          <div className="flex justify-center items-center gap-8 mb-12">
            <div className="w-32 h-32 rounded-full border-4 border-white shadow-xl overflow-hidden relative group cursor-pointer">
              <img src="https://images.unsplash.com/photo-1520113412537-88229bd490a2?q=80&w=300&auto=format&fit=crop" alt="Boy" className="w-full h-full object-cover" />
              <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                <Camera className="text-white w-6 h-6" />
              </div>
            </div>
            
            <motion.div 
              animate={{ scale: [1, 1.2, 1] }} 
              transition={{ repeat: Infinity, duration: 2 }}
              className="w-16 h-16 bg-white rounded-full shadow-lg flex items-center justify-center"
            >
              <Heart className="w-8 h-8 text-primary-500 fill-primary-500" />
            </motion.div>
            
            <div className="w-32 h-32 rounded-full border-4 border-white shadow-xl overflow-hidden relative group cursor-pointer">
              <img src="https://images.unsplash.com/photo-1517423568366-8b83523034fd?q=80&w=300&auto=format&fit=crop" alt="Girl" className="w-full h-full object-cover" />
              <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                <Camera className="text-white w-6 h-6" />
              </div>
            </div>
          </div>

          <h1 className="text-3xl font-bold text-gray-900 mb-2">Hải & Trà</h1>
          <p className="text-primary-600 font-medium flex items-center justify-center gap-2 mb-12">
            <Calendar className="w-4 h-4" /> Bắt đầu yêu: 14/02/2023
          </p>

          {/* Flip Card Counter (Visual Mock) */}
          <div className="flex justify-center gap-4 mb-8">
            {['0', '2', '5', '4'].map((digit, i) => (
              <div key={i} className="w-20 h-28 bg-gray-900 rounded-xl relative shadow-2xl flex items-center justify-center overflow-hidden border border-gray-800">
                <div className="absolute top-1/2 left-0 w-full h-[1px] bg-black/50 z-10"></div>
                <div className="absolute top-0 left-0 w-full h-1/2 bg-gradient-to-b from-gray-800 to-gray-900"></div>
                <div className="absolute bottom-0 left-0 w-full h-1/2 bg-gradient-to-t from-gray-800 to-gray-900"></div>
                <span className="relative z-20 text-6xl font-black text-white">{digit}</span>
              </div>
            ))}
          </div>
          <p className="text-gray-500 uppercase tracking-widest font-bold text-sm">Ngày bên nhau</p>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 -mt-16 relative z-20">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          
          {/* Milestones */}
          <div className="lg:col-span-2 space-y-6">
            <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
              <Gift className="w-6 h-6 text-primary-500" /> Cột mốc tình yêu
            </h2>
            
            <div className="bg-white rounded-3xl shadow-soft p-8">
              <div className="relative">
                <div className="absolute top-0 bottom-0 left-[27px] w-[2px] bg-gray-100"></div>
                
                <div className="space-y-10 relative">
                  {/* Milestone 1 (Achieved) */}
                  <div className="flex gap-6 opacity-60">
                    <div className="w-14 h-14 bg-green-100 rounded-full flex items-center justify-center shrink-0 relative z-10">
                      <CheckCircle2 className="w-6 h-6 text-green-500" />
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center justify-between mb-1">
                        <h3 className="font-bold text-gray-900 text-lg">100 Ngày</h3>
                        <span className="text-sm text-gray-500">25/05/2023</span>
                      </div>
                      <p className="text-gray-600 mb-3">Cột mốc đầu tiên của chúng mình</p>
                      <div className="bg-gray-50 p-3 rounded-xl inline-block border border-gray-200 text-sm font-medium text-gray-500">
                        Đã dùng Voucher 10%
                      </div>
                    </div>
                  </div>

                  {/* Milestone 2 (Current) */}
                  <div className="flex gap-6">
                    <div className="w-14 h-14 bg-primary-500 rounded-full flex items-center justify-center shrink-0 relative z-10 shadow-glow">
                      <Gift className="w-6 h-6 text-white" />
                    </div>
                    <div className="flex-1 bg-gradient-to-r from-pinky-50 to-white p-6 rounded-2xl border border-pinky-100">
                      <div className="flex items-center justify-between mb-1">
                        <h3 className="font-bold text-primary-600 text-xl">1 Năm (365 Ngày)</h3>
                        <span className="text-sm text-primary-600 font-medium">14/02/2024</span>
                      </div>
                      <p className="text-gray-600 mb-4">Sắp tới kỷ niệm 1 năm rồi, chuẩn bị quà thôi!</p>
                      <div className="bg-white p-4 rounded-xl border border-primary-100 flex items-center justify-between">
                        <div>
                          <p className="font-bold text-gray-900">Voucher Kỷ Niệm 1 Năm</p>
                          <p className="text-sm text-gray-500">Giảm 25% + Miễn phí hộp quà</p>
                        </div>
                        <button className="bg-primary-600 text-white px-4 py-2 rounded-lg text-sm font-bold shadow-sm">
                          Dùng ngay
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Milestone 3 (Locked) */}
                  <div className="flex gap-6 opacity-70">
                    <div className="w-14 h-14 bg-gray-100 rounded-full flex items-center justify-center shrink-0 relative z-10">
                      <Lock className="w-6 h-6 text-gray-400" />
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center justify-between mb-1">
                        <h3 className="font-bold text-gray-900 text-lg">500 Ngày</h3>
                        <span className="text-sm text-gray-500">Còn 246 ngày</span>
                      </div>
                      <p className="text-gray-600">Tiếp tục yêu thương để mở khóa voucher đặc biệt</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Recommendations */}
          <div className="space-y-6">
            <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
              <Heart className="w-6 h-6 text-primary-500" /> Gợi ý cho Kỷ niệm
            </h2>
            
            <div className="space-y-4">
              {products.slice(0, 3).map(product => (
                <div key={product.id} className="bg-white p-4 rounded-2xl shadow-soft border border-gray-100 flex gap-4">
                  <div className="w-24 h-24 rounded-xl overflow-hidden shrink-0">
                    <img src={product.image} alt={product.name} className="w-full h-full object-cover" />
                  </div>
                  <div className="flex-1 flex flex-col justify-center">
                    <h4 className="font-medium text-gray-900 line-clamp-2 hover:text-primary-600 cursor-pointer">{product.name}</h4>
                    <p className="font-bold text-primary-600 mt-2">{product.price.toLocaleString('vi-VN')}đ</p>
                  </div>
                </div>
              ))}
            </div>

            <button className="w-full btn-secondary">Xem thêm gợi ý</button>
          </div>

        </div>
      </div>
    </div>
  );
};

// Also import CheckCircle2 at top if needed
import { CheckCircle2 } from 'lucide-react';

export default LoveDay;
