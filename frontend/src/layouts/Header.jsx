import { Link } from 'react-router-dom';
import { Search, ShoppingCart, User, Heart } from 'lucide-react';
import { motion } from 'framer-motion';

const Header = () => {
  return (
    <header className="sticky top-0 z-50 bg-white/80 backdrop-blur-md border-b border-gray-100 shadow-sm">
      <div className="bg-primary-50 text-primary-600 text-sm font-medium text-center py-2 px-4">
        Miễn phí vận chuyển cho đơn hàng từ 499k + Tặng voucher 50k khi tạo hồ sơ cặp đôi mới 🎉
      </div>
      
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
        <div className="flex items-center justify-between">
          {/* Logo */}
          <Link to="/" className="flex items-center gap-2 group">
            <Heart className="w-8 h-8 text-primary-500 fill-primary-100 group-hover:scale-110 transition-transform duration-300" />
            <span className="text-2xl font-bold bg-gradient-to-r from-primary-600 to-pinky-300 bg-clip-text text-transparent">
              LoveTee
            </span>
          </Link>

          {/* Navigation */}
          <nav className="hidden md:flex items-center gap-8 font-medium text-gray-600">
            <Link to="/" className="hover:text-primary-500 transition-colors">Trang chủ</Link>
            <Link to="/products" className="hover:text-primary-500 transition-colors">Bộ sưu tập</Link>
            <Link to="/products?category=custom" className="hover:text-primary-500 transition-colors">Áo Custom</Link>
            <Link to="/loveday" className="hover:text-primary-500 transition-colors">Love Day</Link>
            <Link to="/orders" className="hover:text-primary-500 transition-colors">Đơn hàng</Link>
          </nav>

          {/* Icons */}
          <div className="flex items-center gap-5">
            <div className="relative hidden sm:block">
              <input 
                type="text" 
                placeholder="Tìm kiếm tình yêu..." 
                className="pl-10 pr-4 py-2 bg-gray-50 border border-gray-100 rounded-full text-sm focus:outline-none focus:ring-2 focus:ring-primary-200 w-64 transition-all focus:bg-white"
              />
              <Search className="w-4 h-4 text-gray-400 absolute left-4 top-1/2 -translate-y-1/2" />
            </div>
            
            <Link to="/admin" className="text-gray-600 hover:text-primary-500 transition-colors" title="Admin Dashboard">
              <User className="w-6 h-6" />
            </Link>
            <Link to="/cart" className="text-gray-600 hover:text-primary-500 transition-colors relative group">
              <ShoppingCart className="w-6 h-6 group-hover:scale-110 transition-transform" />
              <span className="absolute -top-1.5 -right-1.5 bg-primary-500 text-white text-[10px] font-bold w-4 h-4 rounded-full flex items-center justify-center">
                2
              </span>
            </Link>
          </div>
        </div>
      </div>
    </header>
  );
};

export default Header;
