import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageCircle, Send, X, Bot } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { productApi } from '../../services/productApi';
import { invoiceApi } from '../../services/invoiceApi';
import { voucherApi } from '../../services/voucherApi';
import { assetUrl } from '../../services/apiClient';
import { getStoreInfo, loadStoreInfo } from '../../services/storeInfo';
import { formatCurrency } from '../../utils/formatCurrency';
import { invoiceStatusLabel } from '../../utils/invoiceStatus';
import { SHIPPING, understand, suggestSize } from './chatBrain';

const STORAGE_KEY = 'lovetee_chatbot';
const QUICK = ['Tư vấn size', 'Tìm áo đôi', 'Đơn của tôi', 'Phí ship', 'Mã giảm giá'];
const WELCOME = {
  from: 'bot',
  text: 'Chào bạn 👋 Mình là trợ lý LoveTee. Bạn cần tìm áo, tư vấn size hay xem đơn hàng? Bấm nút bên dưới hoặc gõ câu hỏi nhé.',
};

const readSaved = () => {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY));
    return Array.isArray(saved) && saved.length ? saved : [WELCOME];
  } catch {
    return [WELCOME];
  }
};

const priceText = (product) => (product.minPrice != null && product.maxPrice != null && product.minPrice !== product.maxPrice
  ? `${formatCurrency(product.minPrice)} – ${formatCurrency(product.maxPrice)}`
  : formatCurrency(product.minPrice ?? product.priceBase));

const contactText = () => {
  const { phone, email } = getStoreInfo();
  if (phone || email) return `Bạn liên hệ shop qua ${[phone && `số ${phone}`, email && `email ${email}`].filter(Boolean).join(' hoặc ')} nhé.`;
  return 'Bạn nhắn qua trang Liên hệ hoặc fanpage của shop nhé, nhân viên sẽ trả lời sớm.';
};

/** Answer of the bot for one message: { text, products?, orders?, vouchers?, links? } */
async function answer(message, { canShop }) {
  const ask = understand(message);
  const loginLink = { to: '/login', label: 'Đăng nhập' };

  switch (ask.intent) {
    case 'size': {
      const size = suggestSize(ask.height, ask.weight);
      if (ask.height == null && ask.weight == null) {
        return { text: 'Bạn cho mình chiều cao và cân nặng nhé, ví dụ: "1m65 55kg".' };
      }
      const known = [ask.height && `cao ${ask.height} cm`, ask.weight && `nặng ${ask.weight} kg`].filter(Boolean).join(', ');
      const missing = ask.height == null ? ' Cho mình thêm chiều cao để gợi ý chuẩn hơn nhé.'
        : ask.weight == null ? ' Cho mình thêm cân nặng để gợi ý chuẩn hơn nhé.' : '';
      return {
        text: `Bạn ${known}: mình gợi ý size ${size} 👕 (áo thun dáng thường; thích mặc rộng thì lên 1 size). `
          + `Bảng size mỗi mẫu có thể khác chút, bạn xem kỹ ở trang sản phẩm nhé.${missing}`,
      };
    }
    case 'product': {
      const params = { size: 4, keyword: ask.keyword || undefined, color: ask.color || undefined,
        minPrice: ask.minPrice ?? undefined, maxPrice: ask.maxPrice ?? undefined,
        sort: ask.maxPrice != null ? 'price,asc' : 'createdAt,desc' };
      const page = await productApi.getProducts(params);
      const products = page?.items || [];
      const wanted = [ask.keyword, ask.color && `màu ${ask.color.toLowerCase()}`,
        ask.minPrice != null && `từ ${formatCurrency(ask.minPrice)}`, ask.maxPrice != null && `đến ${formatCurrency(ask.maxPrice)}`]
        .filter(Boolean).join(', ');
      if (!products.length) {
        return { text: `Hiện shop chưa có mẫu ${wanted || 'phù hợp'} 😢 Bạn thử đổi màu hoặc khoảng giá, hoặc xem toàn bộ sản phẩm nhé.`,
          links: [{ to: '/products', label: 'Xem tất cả sản phẩm' }] };
      }
      return { text: `Mình tìm được ${page.totalItems} mẫu${wanted ? ` (${wanted})` : ''}, đây là vài mẫu cho bạn:`,
        products, links: page.totalItems > products.length ? [{ to: '/products', label: 'Xem thêm sản phẩm' }] : [] };
    }
    case 'order': {
      if (!canShop) return { text: 'Bạn đăng nhập để mình xem đơn hàng của bạn nhé.', links: [loginLink] };
      const page = await invoiceApi.getMyInvoices({ page: 0, size: ask.orderCode ? 50 : 3 });
      const all = page?.items || [];
      if (ask.orderCode) {
        const order = all.find((item) => item.invoiceCode === ask.orderCode);
        return order ? { text: `Đơn ${order.invoiceCode} đang ở trạng thái: ${invoiceStatusLabel(order.invoiceStatus)}.`, orders: [order] }
          : { text: `Mình không thấy đơn ${ask.orderCode} trong tài khoản của bạn. Bạn kiểm tra lại mã nhé.`,
            links: [{ to: '/me/orders', label: 'Xem tất cả đơn' }] };
      }
      if (!all.length) return { text: 'Bạn chưa có đơn hàng nào. Ghé xem sản phẩm nhé 💕', links: [{ to: '/products', label: 'Mua sắm' }] };
      return { text: 'Đơn gần đây của bạn:', orders: all, links: [{ to: '/me/orders', label: 'Xem tất cả đơn' }] };
    }
    case 'shipping':
      return { text: `Phí ship LoveTee: cùng tỉnh ${formatCurrency(SHIPPING.sameProvince)}, cùng miền ${formatCurrency(SHIPPING.sameRegion)}, `
        + `khác miền ${formatCurrency(SHIPPING.otherRegion)}; hàng nặng hơn 500 g thì cộng ${formatCurrency(SHIPPING.perExtraHalfKg)} mỗi 500 g. `
        + `🎉 Miễn phí ship cho đơn từ ${formatCurrency(SHIPPING.freeFrom)}. Phí chính xác hiện ở bước thanh toán khi bạn chọn địa chỉ.` };
    case 'voucher': {
      if (!canShop) return { text: 'Bạn đăng nhập để xem các mã giảm giá trong ví của mình nhé. Cặp đôi tạo hồ sơ Love Day còn được tặng voucher theo cột mốc ngày yêu 💕', links: [loginLink] };
      const page = await voucherApi.getMine('available', 0, 3);
      const vouchers = page?.items || [];
      if (!vouchers.length) return { text: 'Ví của bạn chưa có mã nào dùng được. Mã công khai (nếu có) sẽ hiện ở bước thanh toán nhé.' };
      return { text: 'Mã đang dùng được trong ví của bạn:', vouchers, links: [{ to: '/me/vouchers', label: 'Mở ví voucher' }] };
    }
    case 'returns':
      return { text: `Mua tại cửa hàng: được đổi / trả trong 7 ngày, mang theo hoá đơn. Đơn mua online: ${contactText()}` };
    case 'human':
      return { text: contactText() };
    case 'greeting':
      return { text: 'Chào bạn 💕 Bạn muốn tìm áo đôi, tư vấn size hay xem đơn hàng?' };
    case 'thanks':
      return { text: 'Không có gì ạ 💕 Cần gì bạn cứ nhắn mình nhé!' };
    default:
      return { text: 'Mình chưa hiểu lắm 😅 Bạn thử hỏi kiểu: "áo hoodie màu trắng dưới 500k", "1m65 55kg mặc size gì", "phí ship" hoặc bấm nút bên dưới nhé.' };
  }
}

const quickToMessage = {
  'Tư vấn size': 'tư vấn size',
  'Tìm áo đôi': 'tìm áo',
  'Đơn của tôi': 'đơn hàng của tôi',
  'Phí ship': 'phí ship',
  'Mã giảm giá': 'mã giảm giá',
};

/** Floating shopping assistant of the shop pages (rule based, no AI). */
const ChatBot = () => {
  const { canShop } = useAuth();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState(readSaved);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const listRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-40))); } catch { /* private mode */ }
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, open]);

  useEffect(() => {
    if (!open) return undefined;
    loadStoreInfo();
    inputRef.current?.focus();
    const onKey = (event) => event.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const send = async (text) => {
    const message = text.trim();
    if (!message || busy) return;
    setInput('');
    setMessages((list) => [...list, { from: 'me', text: message }]);
    setBusy(true);
    let reply;
    try {
      reply = await answer(message, { canShop });
    } catch {
      reply = { text: 'Xin lỗi, mình đang không lấy được dữ liệu 😥 Bạn thử lại sau chút nhé.' };
    }
    setMessages((list) => [...list, { from: 'bot', ...reply }]);
    setBusy(false);
  };

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} aria-label="Mở trợ lý mua hàng"
        className="fixed bottom-[5.5rem] right-7 z-50 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-tr from-primary-600 to-rose-500 text-white shadow-lg shadow-primary-500/30 hover:shadow-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2">
        <MessageCircle className="h-6 w-6" />
      </button>
    );
  }

  return (
    <section role="dialog" aria-label="Trợ lý mua hàng LoveTee"
      className="fixed z-50 inset-x-2 bottom-2 top-16 sm:inset-auto sm:bottom-[5.5rem] sm:right-7 sm:w-[360px] sm:h-[520px] flex flex-col overflow-hidden rounded-2xl bg-white shadow-2xl border border-warm-100">
      <header className="flex items-center gap-2 px-4 py-3 bg-gradient-to-tr from-primary-600 to-rose-500 text-white">
        <Bot className="h-5 w-5" />
        <div className="flex-1">
          <p className="font-semibold leading-tight">Trợ lý LoveTee</p>
          <p className="text-xs opacity-80">Trả lời tự động</p>
        </div>
        <button type="button" onClick={() => setOpen(false)} aria-label="Đóng" className="rounded-full p-1 hover:bg-white/20">
          <X className="h-5 w-5" />
        </button>
      </header>

      <div ref={listRef} className="flex-1 overflow-y-auto px-3 py-3 space-y-3 bg-warm-50/60" aria-live="polite">
        {messages.map((msg, index) => (
          <div key={index} className={`flex ${msg.from === 'me' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[85%] space-y-2 ${msg.from === 'me' ? 'items-end' : ''}`}>
              <p className={`whitespace-pre-line rounded-2xl px-3 py-2 text-sm ${msg.from === 'me'
                ? 'bg-primary-600 text-white rounded-br-sm' : 'bg-white text-warm-900 border border-warm-100 rounded-bl-sm'}`}>
                {msg.text}
              </p>
              {msg.products?.map((product) => (
                <Link key={product.productId} to={`/products/${product.productId}`} onClick={() => setOpen(false)}
                  className="flex gap-2 rounded-xl bg-white border border-warm-100 p-2 hover:border-primary-300">
                  <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-pinky-50">
                    {product.thumbnailUrl && <img src={assetUrl(product.thumbnailUrl)} alt="" className="h-full w-full object-cover" loading="lazy"
                      onError={(event) => { event.currentTarget.style.display = 'none'; }} />}
                  </div>
                  <div className="min-w-0 text-sm">
                    <p className="font-medium text-warm-900 truncate">{product.productName}</p>
                    <p className="text-primary-600 font-semibold">{priceText(product)}</p>
                    {product.colors?.length > 0 && <p className="text-xs text-gray-500 truncate">{product.colors.join(' · ')}</p>}
                  </div>
                </Link>
              ))}
              {msg.orders?.map((order) => (
                <Link key={order.invoiceId} to={`/me/orders/${order.invoiceId}`} onClick={() => setOpen(false)}
                  className="block rounded-xl bg-white border border-warm-100 p-2 text-sm hover:border-primary-300">
                  <span className="font-mono font-semibold">{order.invoiceCode}</span>
                  <span className="block text-xs text-gray-500">{invoiceStatusLabel(order.invoiceStatus)} · {formatCurrency(order.grandTotal)}</span>
                </Link>
              ))}
              {msg.vouchers?.map((voucher) => (
                <div key={voucher.customerVoucherId || voucher.code} className="rounded-xl bg-white border border-dashed border-primary-300 p-2 text-sm">
                  <span className="font-mono font-bold">{voucher.label || voucher.code}</span>
                  <span className="block text-xs text-gray-600">{voucher.summary}</span>
                </div>
              ))}
              {msg.links?.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {msg.links.map((link) => (
                    <Link key={link.to} to={link.to} onClick={() => setOpen(false)}
                      className="rounded-full border border-primary-300 px-3 py-1 text-xs font-medium text-primary-600 hover:bg-primary-50">
                      {link.label}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}
        {busy && <p className="text-xs text-gray-400 px-1">Đang trả lời…</p>}
      </div>

      <div className="flex gap-2 overflow-x-auto px-3 py-2 border-t border-warm-100 [scrollbar-width:none]">
        {QUICK.map((label) => (
          <button key={label} type="button" disabled={busy} onClick={() => send(quickToMessage[label])}
            className="shrink-0 rounded-full bg-primary-50 px-3 py-1 text-xs font-medium text-primary-700 hover:bg-primary-100 disabled:opacity-50">
            {label}
          </button>
        ))}
      </div>
      <form onSubmit={(event) => { event.preventDefault(); send(input); }} className="flex gap-2 px-3 pb-3">
        <input ref={inputRef} value={input} onChange={(event) => setInput(event.target.value)} maxLength={300}
          placeholder="Nhập câu hỏi…" aria-label="Câu hỏi"
          className="flex-1 rounded-full border border-warm-200 px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-300" />
        <button type="submit" disabled={busy || !input.trim()} aria-label="Gửi"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-primary-600 text-white disabled:opacity-40">
          <Send className="h-4 w-4" />
        </button>
      </form>
    </section>
  );
};

export default ChatBot;
