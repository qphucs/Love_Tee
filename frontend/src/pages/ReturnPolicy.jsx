import { Link } from 'react-router-dom';

const SECTIONS = [
  ['Thời hạn đổi trả', [
    'Trong 7 ngày: đơn online tính từ ngày giao thành công, đơn tại quầy tính từ ngày mua.',
    'Đơn online: gửi yêu cầu trên web trong hạn. Đơn tại quầy: mang hàng và hóa đơn tới cửa hàng.',
  ]],
  ['Trường hợp được nhận trả', [
    'Hàng lỗi, hỏng hoặc giao sai (lỗi do shop): cần kèm ảnh chụp khi gửi yêu cầu online.',
    'Đổi ý, không vừa: áp dụng cho sản phẩm thường, còn nguyên tem mác, chưa giặt, chưa sử dụng.',
    'Áo in riêng theo yêu cầu: chỉ nhận trả khi lỗi do shop (in sai mẫu, hàng lỗi), hoàn cả phí in.',
    'Sản phẩm quà tặng kèm voucher có thể phải gửi trả cùng nếu phần hàng giữ lại không còn đủ điều kiện nhận quà.',
  ]],
  ['Phí vận chuyển', [
    'Lỗi do shop: shop chịu phí gửi hàng trả và có thể hoàn cả phí giao hàng của đơn.',
    'Đổi ý: khách tự trả phí gửi hàng về; phí giao hàng ban đầu không hoàn.',
  ]],
  ['Hoàn tiền', [
    'Tiền được hoàn sau khi shop nhận và kiểm tra hàng, theo giá thực trả (đã trừ phần giảm giá của đơn).',
    'Đơn online: hoàn vào Ví LoveTee (nhận ngay) hoặc về tài khoản ngân hàng đã xác minh (shop chuyển khoản, bạn nhận thông báo kèm mã giao dịch).',
    'Đơn tại quầy: hoàn tiền mặt, hoặc chuyển khoản sau theo tài khoản bạn cung cấp.',
  ]],
  ['Huỷ đơn trước khi giao', [
    'Đơn đã thanh toán trước: khi huỷ bạn chọn nhận tiền về ví hoặc tài khoản ngân hàng đã xác minh.',
  ]],
];

/** /chinh-sach-doi-tra — the return and refund policy (linked from the footer). */
const ReturnPolicy = () => (
  <div className="max-w-3xl mx-auto px-4 py-10">
    <h1 className="text-2xl md:text-3xl font-bold text-gray-900 mb-6">Chính sách đổi trả và hoàn tiền</h1>
    <div className="space-y-6">
      {SECTIONS.map(([title, items]) => (
        <section key={title}>
          <h2 className="font-semibold text-gray-900 mb-2">{title}</h2>
          <ul className="list-disc pl-5 space-y-1 text-sm text-gray-700">
            {items.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </section>
      ))}
    </div>
    <p className="mt-8 text-sm">
      <Link to="/me/orders" className="text-primary-700 underline">Xem đơn hàng của tôi để gửi yêu cầu trả hàng</Link>
    </p>
  </div>
);

export default ReturnPolicy;
