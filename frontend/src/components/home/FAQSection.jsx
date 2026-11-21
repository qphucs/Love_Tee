import { useState } from 'react';
import { ChevronDown, HelpCircle, Truck, RefreshCw, CreditCard, Heart, ShieldCheck } from 'lucide-react';
import { formatCurrency } from '../../utils/formatCurrency';
import { FREESHIP_THRESHOLD, INNER_SHIPPING_FEE, OUTER_SHIPPING_FEE } from '../../utils/shipping';

const FAQ_ITEMS = [
  {
    id: 'shipping',
    icon: Truck,
    question: 'Chính sách vận chuyển và phí giao hàng tính như thế nào?',
    answer: `LoveTee áp dụng biểu phí vận chuyển đồng giá ưu đãi: Nội tỉnh TP.HCM chỉ ${formatCurrency(INNER_SHIPPING_FEE)}, Ngoại tỉnh / Toàn quốc chỉ ${formatCurrency(OUTER_SHIPPING_FEE)}. Đặc biệt, đơn hàng có giá trị từ ${formatCurrency(FREESHIP_THRESHOLD)} trở lên sẽ được MIỄN PHÍ VẬN CHUYỂN toàn quốc!`,
  },
  {
    id: 'delivery-time',
    icon: ShieldCheck,
    question: 'Thời gian nhận hàng dự kiến là bao lâu?',
    answer: 'Đơn hàng nội thành TP.HCM thường được giao trong 1–2 ngày làm việc. Các tỉnh thành khác trên toàn quốc dao động từ 2–4 ngày làm việc. Quý khách có thể theo dõi hành trình đơn hàng trực tiếp trong mục "Đơn hàng của tôi".',
  },
  {
    id: 'payment',
    icon: CreditCard,
    question: 'LoveTee hỗ trợ những phương thức thanh toán nào?',
    answer: 'Chúng tôi hỗ trợ đa dạng phương thức thanh toán tiện lợi: Thanh toán tiền mặt khi nhận hàng (COD), Chuyển khoản ngân hàng tức thì qua mã QR VietQR / VNPay, và Thanh toán bằng Ví LoveTee tích luỹ.',
  },
  {
    id: 'returns',
    icon: RefreshCw,
    question: 'Chính sách đổi trả hoặc đổi size áo như thế nào?',
    answer: 'LoveTee hỗ trợ đổi size hoặc đổi mẫu miễn phí trong vòng 7 ngày kể từ khi nhận hàng nếu sản phẩm còn nguyên tem mác và chưa qua giặt tẩy. Đội ngũ chăm sóc khách hàng luôn sẵn sàng hỗ trợ bạn đổi trả nhanh chóng.',
  },
  {
    id: 'loveday',
    icon: Heart,
    question: 'Tính năng Love Day hoạt động như thế nào?',
    answer: 'Khi hai bạn tạo hồ sơ cặp đôi trên LoveTee, hệ thống sẽ tự động đếm từng ngày yêu và tự động gửi tặng mã ưu đãi đặc biệt vào ví vào các cột mốc ý nghĩa như 100 ngày, 365 ngày, 500 ngày yêu nhau.',
  },
];

export const FAQSection = () => {
  const [openId, setOpenId] = useState(FAQ_ITEMS[0].id);

  const toggle = (id) => {
    setOpenId((curr) => (curr === id ? null : id));
  };

  return (
    <section
      id="faq"
      aria-label="Câu hỏi thường gặp"
      className="mx-4 sm:mx-6 lg:mx-10 mt-12 rounded-[22px] bg-white border border-[#eee1d4] p-6 sm:p-9 shadow-card"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary-100 text-primary-800 text-xs font-semibold mb-2">
            <HelpCircle className="w-3.5 h-3.5" /> Giải đáp thắc mắc
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink">
            Câu hỏi thường gặp
          </h2>
        </div>
        <p className="text-sm text-warm-600 max-w-md">
          Mọi thông tin về đơn hàng, thời gian giao nhận, chính sách freeship và đổi trả áo đôi tại LoveTee.
        </p>
      </div>

      <div className="divide-y divide-[#f0e4d7]">
        {FAQ_ITEMS.map((item) => {
          const isOpen = openId === item.id;
          const Icon = item.icon;
          return (
            <div key={item.id} className="py-4 sm:py-5">
              <button
                type="button"
                onClick={() => toggle(item.id)}
                aria-expanded={isOpen}
                className="w-full flex items-center justify-between gap-4 text-left font-medium text-ink hover:text-btn transition-colors focus:outline-none"
              >
                <div className="flex items-center gap-3">
                  <div className={`p-2 rounded-xl transition-colors ${isOpen ? 'bg-btn text-white' : 'bg-[#f7efe6] text-primary-700'}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <span className="text-base sm:text-lg font-semibold">{item.question}</span>
                </div>
                <ChevronDown
                  className={`w-5 h-5 text-warm-500 shrink-0 transition-transform duration-200 ${isOpen ? 'rotate-180 text-btn' : ''}`}
                />
              </button>

              {isOpen && (
                <div className="mt-3 pl-12 pr-4 text-sm sm:text-base leading-relaxed text-warm-700 animate-fadeIn">
                  <p>{item.answer}</p>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};

export default FAQSection;
