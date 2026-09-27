import { Heart, Globe, Camera, MessageCircle } from 'lucide-react';

const Footer = () => {
  return (
    <footer className="bg-white border-t border-gray-100 pt-16 pb-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8 mb-12">
          {/* Col 1 */}
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Heart className="w-6 h-6 text-primary-500 fill-primary-100" />
              <span className="text-xl font-bold bg-gradient-to-r from-primary-600 to-pinky-300 bg-clip-text text-transparent">
                LoveTee
              </span>
            </div>
            <p className="text-gray-500 text-sm leading-relaxed">
              Gắn kết yêu thương qua từng sợi vải. Chúng tôi mang đến những thiết kế áo đôi độc đáo, lưu giữ kỷ niệm tình yêu của bạn.
            </p>
            <div className="flex gap-4 pt-2">
              <a href="#" className="w-10 h-10 rounded-full bg-primary-50 flex items-center justify-center text-primary-500 hover:bg-primary-500 hover:text-white transition-colors">
                <Globe className="w-5 h-5" />
              </a>
              <a href="#" className="w-10 h-10 rounded-full bg-primary-50 flex items-center justify-center text-primary-500 hover:bg-primary-500 hover:text-white transition-colors">
                <Camera className="w-5 h-5" />
              </a>
              <a href="#" className="w-10 h-10 rounded-full bg-primary-50 flex items-center justify-center text-primary-500 hover:bg-primary-500 hover:text-white transition-colors">
                <MessageCircle className="w-5 h-5" />
              </a>
            </div>
          </div>

          {/* Col 2 */}
          <div>
            <h4 className="font-semibold text-gray-900 mb-6">Sản phẩm</h4>
            <ul className="space-y-3 text-sm text-gray-500">
              <li><a href="#" className="hover:text-primary-500 transition-colors">Áo thun đôi</a></li>
              <li><a href="#" className="hover:text-primary-500 transition-colors">Áo hoodie đôi</a></li>
              <li><a href="#" className="hover:text-primary-500 transition-colors">Đồ đôi dạo phố</a></li>
              <li><a href="#" className="hover:text-primary-500 transition-colors">Áo thiết kế theo yêu cầu</a></li>
            </ul>
          </div>

          {/* Col 3 */}
          <div>
            <h4 className="font-semibold text-gray-900 mb-6">Hỗ trợ khách hàng</h4>
            <ul className="space-y-3 text-sm text-gray-500">
              <li><a href="#" className="hover:text-primary-500 transition-colors">Hướng dẫn chọn size</a></li>
              <li><a href="#" className="hover:text-primary-500 transition-colors">Chính sách đổi trả</a></li>
              <li><a href="#" className="hover:text-primary-500 transition-colors">Chính sách bảo mật</a></li>
              <li><a href="#" className="hover:text-primary-500 transition-colors">Câu hỏi thường gặp</a></li>
            </ul>
          </div>

          {/* Col 4 */}
          <div>
            <h4 className="font-semibold text-gray-900 mb-6">Đăng ký nhận tin</h4>
            <p className="text-sm text-gray-500 mb-4">Nhận ngay voucher 10% cho đơn hàng đầu tiên của bạn.</p>
            <form className="flex gap-2">
              <input 
                type="email" 
                placeholder="Email của bạn" 
                className="input-field py-2 text-sm flex-1"
              />
              <button type="button" className="btn-primary py-2 px-4 rounded-xl text-sm">Gửi</button>
            </form>
          </div>
        </div>

        <div className="border-t border-gray-100 pt-8 flex flex-col md:flex-row items-center justify-between gap-4">
          <p className="text-sm text-gray-400">© 2023 LoveTee. All rights reserved.</p>
          <div className="flex items-center gap-2 text-sm text-gray-400">
            Made with <Heart className="w-4 h-4 text-primary-500 fill-primary-500" /> for couples
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
