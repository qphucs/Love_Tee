import { useState } from 'react';
import { ChevronDown, HelpCircle } from 'lucide-react';
import { formatCurrency } from '../../utils/formatCurrency';
import { FREESHIP_THRESHOLD, INNER_SHIPPING_FEE, OUTER_SHIPPING_FEE } from '../../utils/shipping';

const FAQ_ITEMS = [
  {
    q: 'Chính sách vận chuyển và phí giao hàng tính như thế nào?',
    a: `LoveTee áp dụng biểu phí vận chuyển đồng giá ưu đãi: Nội tỉnh TP.HCM chỉ ${formatCurrency(INNER_SHIPPING_FEE)}, Ngoại tỉnh / Toàn quốc chỉ ${formatCurrency(OUTER_SHIPPING_FEE)}. Đặc biệt, đơn hàng có giá trị từ ${formatCurrency(FREESHIP_THRESHOLD)} trở lên sẽ được MIỄN PHÍ VẬN CHUYỂN toàn quốc!`,
  },
  {
    q: 'Thời gian nhận hàng dự kiến là bao lâu?',
    a: 'Đơn hàng nội tỉnh TP.HCM thường được giao trong 1–2 ngày làm việc. Đơn hàng ngoại tỉnh trên toàn quốc dự kiến nhận hàng sau 2–4 ngày làm việc kể từ khi đơn được xác nhận.',
  },
  {
    q: 'LoveTee hỗ trợ những phương thức thanh toán nào?',
    a: 'Bạn có thể thanh toán linh hoạt bằng tiền mặt khi nhận hàng (COD), chuyển khoản nhanh qua VietQR hoặc sử dụng số dư Ví LoveTee để được hoàn tiền nhanh nếu phát sinh hủy đơn.',
  },
  {
    q: 'Chính sách đổi trả hoặc đổi size áo như thế nào?',
    a: 'LoveTee hỗ trợ đổi size hoặc đổi mẫu miễn phí trong vòng 7 ngày kể từ ngày nhận hàng nếu sản phẩm còn nguyên tem mác và chưa qua sử dụng.',
  },
  {
    q: 'Tính năng Love Day hoạt động như thế nào?',
    a: 'Hai bạn có thể ghép đôi bằng ID LoveTee tại trang Love Day để đếm ngày yêu, gửi nhịp tim giữ chuỗi mỗi ngày và nhận voucher quà tặng ở các cột mốc như 100, 365 hoặc 500 ngày.',
  },
];

const FAQSection = () => {
  const [openIndex, setOpenIndex] = useState(0);

  return (
    <section id="faq" aria-label="Câu hỏi thường gặp" className="mx-4 sm:mx-6 lg:mx-10 mt-10">
      <div className="mb-5 flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
        <div>
          <span className="ds-tag inline-flex items-center gap-1.5">
            <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
            Giải đáp thắc mắc
          </span>
          <h2 className="mt-2 text-2xl font-semibold tracking-normal text-ink">Câu hỏi thường gặp</h2>
        </div>
        <p className="max-w-xl text-sm text-warm-500">
          Mọi thông tin về đơn hàng, thời gian giao nhận, chính sách freeship và đổi trả áo đôi tại LoveTee.
        </p>
      </div>

      <div className="space-y-3">
        {FAQ_ITEMS.map((item, idx) => {
          const isOpen = openIndex === idx;
          return (
            <div key={item.q} className="ds-card overflow-hidden transition">
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpenIndex(isOpen ? -1 : idx)}
                className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left font-semibold text-ink hover:bg-warm-50/70 transition"
              >
                <span className="text-sm sm:text-base">{item.q}</span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-warm-500 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>
              {isOpen && (
                <p className="border-t border-warm-100 px-5 pb-4 pt-3 text-sm leading-relaxed text-warm-600">
                  {item.a}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};

export default FAQSection;
