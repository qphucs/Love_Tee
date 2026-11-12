import { useState, useMemo } from 'react';
import {
  HelpCircle,
  ChevronDown,
  Sparkles,
  Shirt,
  Truck,
  Ruler,
  RotateCcw,
  Search,
  MessageCircle,
  PhoneCall,
} from 'lucide-react';

const FAQ_CATEGORIES = [
  { id: 'all', label: 'Tất cả câu hỏi', icon: Sparkles },
  { id: 'care', label: 'Bảo quản sản phẩm', icon: Shirt },
  { id: 'shipping', label: 'Vận chuyển & Giao nhận', icon: Truck },
  { id: 'sizing', label: 'Chọn size áo đôi', icon: Ruler },
  { id: 'policy', label: 'Đổi trả & Bảo hành', icon: RotateCcw },
];

const FAQ_ITEMS = [
  {
    id: 1,
    categoryId: 'care',
    categoryName: 'Bảo quản sản phẩm',
    question: 'Làm thế nào để bảo quản hình in và thêu trên áo đôi luôn bền đẹp?',
    answer:
      'Để hình in nhiệt DTG và các chi tiết thêu tên kỷ niệm luôn sắc nét như mới, bạn nên lộn trái áo trước khi giặt, sử dụng nước lạnh dưới 30°C và hạn chế sử dụng chất tẩy rửa mạnh. Tuyệt đối không ủi (là) trực tiếp lên bề mặt hình in mà nên ủi ở mặt trái với nhiệt độ vừa phải.',
  },
  {
    id: 2,
    categoryId: 'care',
    categoryName: 'Bảo quản sản phẩm',
    question: 'Áo nỉ và hoodie LoveTee có bị xù lông hay co rút sau khi giặt không?',
    answer:
      'Tất cả sản phẩm nỉ chân cua và hoodie tại LoveTee đều được xử lý bề mặt chống xù lông và co rút tiêu chuẩn cao cấp (pre-shrunk). Để duy trì độ mềm mịn lâu dài, bạn nên phơi ngang áo trên mắc hoặc mặt phẳng, tránh vắt xoắn quá mạnh hoặc sấy ở nhiệt độ cao.',
  },
  {
    id: 3,
    categoryId: 'shipping',
    categoryName: 'Vận chuyển & Giao nhận',
    question: 'Thời gian giao hàng mất bao lâu và phí ship tính như thế nào?',
    answer:
      'Nội thành Hà Nội & TP. Hồ Chí Minh nhận hàng nhanh trong 1 - 2 ngày làm việc. Các tỉnh thành khác từ 2 - 3 ngày. Đặc biệt, LoveTee miễn phí vận chuyển toàn quốc (Freeship) cho mọi đơn hàng áo đôi từ 499.000đ trở lên.',
  },
  {
    id: 4,
    categoryId: 'shipping',
    categoryName: 'Vận chuyển & Giao nhận',
    question: 'Tôi có được kiểm tra hàng trước khi thanh toán (Đồng kiểm) không?',
    answer:
      'Chắc chắn có! LoveTee luôn khuyến khích khách hàng đồng kiểm: mở hộp kiểm tra đúng mẫu mã, màu sắc, size áo và quà tặng đính kèm trước khi thanh toán tiền mặt (COD) cho nhân viên giao hàng.',
  },
  {
    id: 5,
    categoryId: 'sizing',
    categoryName: 'Chọn size áo đôi',
    question: 'Bảng size LoveTee có theo form chuẩn người Việt không?',
    answer:
      'Form áo LoveTee được may theo tỉ lệ chuẩn Gen Z Việt Nam với form Unisex thoải mái: Size S (40 - 50kg), Size M (51 - 60kg), Size L (61 - 70kg), Size XL (71 - 80kg), Size XXL (81 - 95kg). Nếu bạn muốn mặc phong cách Oversize giấu quần hay rộng rãi dạo phố, có thể tự tin tăng lên 1 size nhé!',
  },
  {
    id: 6,
    categoryId: 'sizing',
    categoryName: 'Chọn size áo đôi',
    question: 'Nếu nhận áo về mặc không vừa size thì có được hỗ trợ đổi không?',
    answer:
      'LoveTee hỗ trợ đổi size miễn phí tận nhà trong vòng 7 ngày kể từ khi nhận hàng. Shipper sẽ mang áo size mới đến tận nơi và nhận lại áo cũ, bạn không cần phải ra bưu cục hay mất thời gian chờ đợi.',
  },
  {
    id: 7,
    categoryId: 'policy',
    categoryName: 'Đổi trả & Bảo hành',
    question: 'Chính sách bảo hành hình in và đường may của LoveTee là gì?',
    answer:
      'LoveTee cam kết bảo hành 6 tháng cho mọi sản phẩm đối với các lỗi kỹ thuật: bong tróc hình in, bung chỉ viền may hoặc lỗi khóa kéo áo hoodie. Bạn chỉ cần gửi tin nhắn hoặc gọi hotline kèm mã đơn hàng là được hỗ trợ đổi mới 100%.',
  },
  {
    id: 8,
    categoryId: 'policy',
    categoryName: 'Đổi trả & Bảo hành',
    question: 'Áo custom thêu tên riêng và ngày kỷ niệm Love Day có được đổi trả không?',
    answer:
      'Đối với áo custom theo yêu cầu cá nhân hóa, LoveTee luôn gửi bản phối 3D mockup cho bạn duyệt kỹ trước khi sản xuất. Trường hợp áo nhận về bị sai lệch so với bản duyệt mẫu hoặc có lỗi vải/in, LoveTee sẽ may lại ngay sản phẩm mới hoàn toàn miễn phí cho bạn.',
  },
];

export function FAQSection({ className = '' }) {
  const [activeCategory, setActiveCategory] = useState('all');
  const [openItems, setOpenItems] = useState({ 1: true, 3: true, 5: true });
  const [searchQuery, setSearchQuery] = useState('');

  const toggleItem = (id) => {
    setOpenItems((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const filteredItems = useMemo(() => {
    return FAQ_ITEMS.filter((item) => {
      const matchesCategory = activeCategory === 'all' || item.categoryId === activeCategory;
      const query = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !query ||
        item.question.toLowerCase().includes(query) ||
        item.answer.toLowerCase().includes(query) ||
        item.categoryName.toLowerCase().includes(query);
      return matchesCategory && matchesSearch;
    });
  }, [activeCategory, searchQuery]);

  return (
    <section className={`py-12 sm:py-16 ${className}`} id="faq">
      <div className="max-w-4xl mx-auto px-4 sm:px-6">
        {/* Section Heading */}
        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary-50 text-primary-600 text-xs font-semibold mb-3">
            <HelpCircle className="w-3.5 h-3.5" />
            <span>Giải đáp thắc mắc khách hàng</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-gray-900 tracking-tight">
            Câu Hỏi Thường Gặp (FAQ)
          </h2>
          <p className="mt-2 text-sm sm:text-base text-gray-500 max-w-xl mx-auto">
            Tất cả thông tin chi tiết về chất liệu, bảo quản, bảng size và chính sách giao nhận giúp bạn hoàn toàn an tâm mua sắm áo đôi tại LoveTee.
          </p>
        </div>

        {/* Search Bar */}
        <div className="relative mb-6">
          <Search className="w-4 h-4 text-gray-400 absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm kiếm câu hỏi về giặt áo, chọn size, phí ship, đổi trả..."
            className="w-full pl-11 pr-4 py-3 bg-white border border-gray-200 rounded-2xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition shadow-xs"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-4 top-1/2 -translate-y-1/2 text-xs text-gray-400 hover:text-gray-600 font-medium"
            >
              Xóa
            </button>
          )}
        </div>

        {/* Category Pills */}
        <div className="flex items-center gap-2 overflow-x-auto pb-3 mb-6 scrollbar-none">
          {FAQ_CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            const isActive = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id)}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition cursor-pointer ${
                  isActive
                    ? 'bg-primary-600 text-white shadow-xs'
                    : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>

        {/* Accordion Questions List */}
        <div className="space-y-3">
          {filteredItems.length > 0 ? (
            filteredItems.map((item) => {
              const isOpen = Boolean(openItems[item.id]);
              return (
                <div
                  key={item.id}
                  className={`bg-white rounded-2xl border transition overflow-hidden shadow-xs ${
                    isOpen ? 'border-primary-200 ring-1 ring-primary-100' : 'border-gray-200/80 hover:border-gray-300'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleItem(item.id)}
                    className="w-full text-left p-4 sm:p-5 flex items-start justify-between gap-4 cursor-pointer"
                    aria-expanded={isOpen}
                  >
                    <div className="space-y-1">
                      <span className="inline-block text-[11px] font-semibold text-primary-600 bg-primary-50 px-2 py-0.5 rounded-md">
                        {item.categoryName}
                      </span>
                      <h3 className="font-semibold text-gray-900 text-sm sm:text-base leading-snug">
                        {item.question}
                      </h3>
                    </div>
                    <div
                      className={`p-1.5 rounded-xl bg-gray-50 text-gray-400 shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180 bg-primary-50 text-primary-600' : ''
                      }`}
                    >
                      <ChevronDown className="w-4 h-4" />
                    </div>
                  </button>

                  {isOpen && (
                    <div className="px-4 pb-4 sm:px-5 sm:pb-5 pt-0 text-sm text-gray-600 leading-relaxed border-t border-gray-100 mt-1">
                      <p className="pt-3">{item.answer}</p>
                    </div>
                  )}
                </div>
              );
            })
          ) : (
            <div className="text-center py-10 bg-white rounded-2xl border border-gray-200 p-6">
              <HelpCircle className="w-8 h-8 text-gray-400 mx-auto mb-2" />
              <p className="text-sm font-semibold text-gray-700">Không tìm thấy câu hỏi phù hợp</p>
              <p className="text-xs text-gray-500 mt-1">
                Hãy thử tìm kiếm với từ khóa khác hoặc liên hệ trực tiếp với nhân viên hỗ trợ LoveTee.
              </p>
            </div>
          )}
        </div>

        {/* Support Helpdesk Box */}
        <div className="mt-8 rounded-3xl bg-gradient-to-r from-primary-50 via-rose-50 to-pink-50 border border-primary-100 p-6 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="space-y-1 text-center sm:text-left">
            <h4 className="font-bold text-gray-900 text-base">Bạn vẫn còn câu hỏi khác?</h4>
            <p className="text-xs sm:text-sm text-gray-600">
              Đội ngũ chăm sóc khách hàng LoveTee luôn sẵn sàng tư vấn chọn mẫu và size áo cho bạn 24/7.
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <a
              href="tel:19006868"
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-white border border-gray-200 rounded-xl text-xs sm:text-sm font-semibold text-gray-700 hover:bg-gray-50 transition shadow-xs"
            >
              <PhoneCall className="w-4 h-4 text-primary-600" />
              <span>1900 6868</span>
            </a>
            <a
              href="#chat"
              onClick={(e) => {
                e.preventDefault();
                window.location.href = 'mailto:contact@lovetee.vn';
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-primary-600 text-white rounded-xl text-xs sm:text-sm font-semibold hover:bg-primary-700 transition shadow-xs"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Chat tư vấn ngay</span>
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

export default FAQSection;
