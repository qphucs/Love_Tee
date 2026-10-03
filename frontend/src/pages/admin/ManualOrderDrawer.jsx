import { useMemo, useState } from 'react';
import { Check, ChevronDown, CreditCard, Plus, Search, ShoppingBag, Trash2, UserRoundPlus, Wallet, X } from 'lucide-react';
import { customersList, products as catalogProducts } from '../../utils/mockData';

const formatCurrency = (amount) => `${new Intl.NumberFormat('vi-VN').format(amount)}đ`;

const paymentOptions = [
  { id: 'cash', label: 'Tiền mặt', icon: Wallet },
  { id: 'transfer', label: 'Chuyển khoản', icon: CreditCard },
  { id: 'card', label: 'Quẹt thẻ POS', icon: CreditCard },
];

const ManualOrderDrawer = ({ isOpen, onClose }) => {
  const [orderItems, setOrderItems] = useState([]);
  const [productSearch, setProductSearch] = useState('');
  const [showCatalog, setShowCatalog] = useState(false);
  const [customerSearch, setCustomerSearch] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [customerMessage, setCustomerMessage] = useState('');
  const [showNewCustomer, setShowNewCustomer] = useState(false);
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newCustomerPhone, setNewCustomerPhone] = useState('');
  const [voucherInput, setVoucherInput] = useState('');
  const [appliedVoucher, setAppliedVoucher] = useState('');
  const [voucherMessage, setVoucherMessage] = useState('');
  const [note, setNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [cashReceived, setCashReceived] = useState('');
  const [orderMessage, setOrderMessage] = useState('');

  const subtotal = useMemo(
    () => orderItems.reduce((sum, item) => sum + item.price * item.quantity, 0),
    [orderItems],
  );
  const discount = useMemo(() => {
    if (appliedVoucher === 'COUPLE10') return Math.round(subtotal * 0.1);
    if (appliedVoucher === 'LOVE50') return Math.min(50000, subtotal);
    return 0;
  }, [appliedVoucher, subtotal]);
  const total = Math.max(0, subtotal - discount);
  const change = Math.max(0, Number(cashReceived || 0) - total);
  const filteredProducts = catalogProducts.filter((product) =>
    `${product.name} ${product.category} LT-${product.id}`.toLowerCase().includes(productSearch.toLowerCase()),
  );

  const addProduct = (product) => {
    setOrderItems((items) => {
      const existingItem = items.find((item) => item.id === product.id);
      if (existingItem) {
        return items.map((item) => item.id === product.id ? { ...item, quantity: item.quantity + 1 } : item);
      }
      return [...items, { ...product, quantity: 1, variant: `Size M · ${product.category === 'Couple' ? 'Trắng' : 'Đen'}` }];
    });
    setProductSearch('');
    setShowCatalog(false);
    setOrderMessage('');
  };

  const changeQuantity = (productId, amount) => {
    setOrderItems((items) => items
      .map((item) => item.id === productId ? { ...item, quantity: item.quantity + amount } : item)
      .filter((item) => item.quantity > 0));
  };

  const findCustomer = () => {
    const phone = customerSearch.trim();
    if (!phone) {
      setSelectedCustomer(null);
      setCustomerMessage('Vui lòng nhập số điện thoại khách hàng.');
      return;
    }
    const foundCustomer = customersList.find((customer) => customer.phone.includes(phone));
    setSelectedCustomer(foundCustomer || null);
    setCustomerMessage(foundCustomer ? '' : 'Chưa tìm thấy khách hàng với số điện thoại này.');
  };

  const addCustomer = () => {
    if (!newCustomerName.trim() || !newCustomerPhone.trim()) {
      setCustomerMessage('Vui lòng nhập tên và số điện thoại khách hàng.');
      return;
    }
    setSelectedCustomer({ name: newCustomerName.trim(), phone: newCustomerPhone.trim() });
    setCustomerSearch(newCustomerPhone.trim());
    setCustomerMessage('Đã thêm khách hàng mới vào đơn.');
    setShowNewCustomer(false);
  };

  const applyVoucher = () => {
    const code = voucherInput.trim().toUpperCase();
    if (code === 'COUPLE10') {
      setAppliedVoucher(code);
      setVoucherMessage('Đã áp dụng voucher giảm 10%.');
    } else if (code === 'LOVE50') {
      setAppliedVoucher(code);
      setVoucherMessage('Đã áp dụng voucher giảm 50.000đ.');
    } else {
      setAppliedVoucher('');
      setVoucherMessage('Mã voucher không hợp lệ.');
    }
  };

  const confirmOrder = () => {
    if (orderItems.length === 0) {
      setOrderMessage('Vui lòng thêm ít nhất một sản phẩm vào đơn.');
      return;
    }
    if (paymentMethod === 'cash' && Number(cashReceived || 0) < total) {
      setOrderMessage('Tiền khách đưa chưa đủ để thanh toán đơn hàng.');
      return;
    }
    setOrderMessage('Đơn hàng POS đã được tạo thành công.');
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-gray-950/40 backdrop-blur-sm">
      <section className="flex h-full w-full max-w-7xl flex-col bg-gray-50 shadow-2xl" aria-label="Tạo đơn hàng tại quầy">
        <header className="flex shrink-0 items-center justify-between border-b border-gray-100 bg-white px-5 py-4 sm:px-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-primary-600">LoveTee · Bán hàng tại quầy</p>
            <h2 className="mt-1 text-xl font-bold text-gray-900">Tạo đơn hàng thủ công</h2>
          </div>
          <button onClick={onClose} className="rounded-lg p-2 text-gray-500 transition hover:bg-gray-100 hover:text-gray-900" aria-label="Đóng">
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="grid min-h-0 flex-1 grid-cols-1 gap-5 overflow-y-auto p-4 sm:p-6 lg:grid-cols-3 lg:overflow-hidden">
          <section className="space-y-4 lg:col-span-2 lg:overflow-y-auto lg:pr-1" aria-label="Sản phẩm trong đơn">
            <div className="relative z-20 flex flex-col gap-2 sm:flex-row">
              <div className="relative min-w-0 flex-1">
                <Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400" />
                <input
                  value={productSearch}
                  onChange={(event) => { setProductSearch(event.target.value); setShowCatalog(true); }}
                  onFocus={() => setShowCatalog(true)}
                  placeholder="Tìm sản phẩm theo tên, mã SKU hoặc quét mã vạch Barcode..."
                  className="w-full rounded-xl border border-gray-200 bg-white py-3.5 pl-12 pr-4 text-sm text-gray-900 outline-none transition placeholder:text-gray-400 focus:border-primary-300 focus:ring-4 focus:ring-primary-100"
                />
                {showCatalog && (
                  <div className="absolute left-0 right-0 top-full mt-2 max-h-72 overflow-y-auto rounded-xl border border-gray-200 bg-white p-2 shadow-xl">
                    <p className="px-3 py-2 text-xs font-semibold uppercase text-gray-400">Sản phẩm có sẵn</p>
                    {filteredProducts.length > 0 ? filteredProducts.map((product) => (
                      <button key={product.id} onClick={() => addProduct(product)} className="flex w-full items-center gap-3 rounded-lg p-2 text-left transition hover:bg-rose-50">
                        <img src={product.image} alt="" className="h-11 w-11 rounded-lg object-cover" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-gray-800">{product.name}</span>
                          <span className="text-xs text-gray-500">LT-{String(product.id).padStart(4, '0')} · {formatCurrency(product.price)}</span>
                        </span>
                        <Plus className="h-4 w-4 text-primary-600" />
                      </button>
                    )) : <p className="px-3 py-4 text-sm text-gray-500">Không tìm thấy sản phẩm phù hợp.</p>}
                  </div>
                )}
              </div>
              <button onClick={() => { setProductSearch(''); setShowCatalog((visible) => !visible); }} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-gray-700 transition hover:border-primary-200 hover:text-primary-700">
                <ShoppingBag className="h-4 w-4" /> Chọn nhanh từ danh mục <ChevronDown className="h-4 w-4" />
              </button>
            </div>

            <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
              <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
                <div><h3 className="font-bold text-gray-900">Sản phẩm trong đơn</h3><p className="mt-0.5 text-xs text-gray-500">{orderItems.length} sản phẩm</p></div>
                {orderItems.length > 0 && <span className="rounded-full bg-rose-50 px-2.5 py-1 text-xs font-semibold text-primary-700">{orderItems.reduce((sum, item) => sum + item.quantity, 0)} sản phẩm</span>}
              </div>

              {orderItems.length === 0 ? (
                <div className="flex min-h-64 flex-col items-center justify-center px-6 py-12 text-center">
                  <span className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-rose-50 text-primary-500"><ShoppingBag className="h-7 w-7" /></span>
                  <h4 className="font-semibold text-gray-800">Chưa có sản phẩm nào trong đơn</h4>
                  <p className="mt-1 max-w-sm text-sm text-gray-500">Tìm sản phẩm hoặc chọn nhanh từ danh mục để bắt đầu tạo đơn tại quầy.</p>
                  <button onClick={() => setShowCatalog(true)} className="mt-4 inline-flex items-center gap-2 rounded-lg bg-primary-50 px-3 py-2 text-sm font-semibold text-primary-700 hover:bg-primary-100"><Plus className="h-4 w-4" /> Thêm sản phẩm</button>
                </div>
              ) : (
                <>
                  <div className="hidden grid-cols-[minmax(0,1fr)_110px_110px_120px_36px] gap-3 bg-gray-50 px-5 py-3 text-xs font-semibold uppercase text-gray-500 md:grid"><span>Sản phẩm</span><span className="text-center">Số lượng</span><span className="text-right">Đơn giá</span><span className="text-right">Thành tiền</span><span /></div>
                  <div className="divide-y divide-gray-100">
                    {orderItems.map((item) => (
                      <div key={item.id} className="relative grid grid-cols-1 gap-3 px-4 py-4 sm:px-5 md:grid-cols-[minmax(0,1fr)_110px_110px_120px_36px] md:items-center">
                        <div className="flex min-w-0 items-center gap-3"><img src={item.image} alt={item.name} className="h-14 w-14 shrink-0 rounded-lg border border-gray-100 object-cover" /><div className="min-w-0"><h4 className="truncate text-sm font-semibold text-gray-900">{item.name}</h4><p className="mt-1 text-xs text-gray-500">SKU: LT-{String(item.id).padStart(4, '0')}</p><span className="mt-1 inline-flex rounded-md bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-600">{item.variant}</span></div></div>
                        <div className="flex items-center justify-between md:justify-center"><span className="text-xs text-gray-500 md:hidden">Số lượng</span><div className="flex items-center rounded-lg border border-gray-200"><button onClick={() => changeQuantity(item.id, -1)} aria-label="Giảm số lượng" className="p-2 text-gray-500 hover:text-primary-600"><span className="block h-4 w-4 text-center leading-4">−</span></button><span className="min-w-7 text-center text-sm font-semibold text-gray-800">{item.quantity}</span><button onClick={() => changeQuantity(item.id, 1)} aria-label="Tăng số lượng" className="p-2 text-gray-500 hover:text-primary-600"><Plus className="h-4 w-4" /></button></div></div>
                        <div className="flex justify-between text-sm md:block md:text-right"><span className="text-xs text-gray-500 md:hidden">Đơn giá</span><span className="text-gray-700">{formatCurrency(item.price)}</span></div>
                        <div className="flex justify-between text-sm font-bold md:block md:text-right"><span className="text-xs font-normal text-gray-500 md:hidden">Thành tiền</span><span className="text-gray-900">{formatCurrency(item.price * item.quantity)}</span></div>
                        <button onClick={() => setOrderItems((items) => items.filter((product) => product.id !== item.id))} aria-label={`Xóa ${item.name}`} className="absolute right-5 top-5 text-gray-400 transition hover:text-red-600 md:static md:justify-self-end"><Trash2 className="h-4 w-4" /></button>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </section>

          <aside className="space-y-4 lg:overflow-y-auto lg:pl-1">
            <section className="rounded-xl border border-gray-200 bg-white p-5">
              <div className="mb-4 flex items-center justify-between"><div><h3 className="font-bold text-gray-900">Thông tin khách hàng</h3><p className="mt-0.5 text-xs text-gray-500">Tìm khách hàng theo số điện thoại</p></div><UserRoundPlus className="h-5 w-5 text-primary-600" /></div>
              <div className="flex gap-2"><input value={customerSearch} onChange={(event) => setCustomerSearch(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && findCustomer()} placeholder="Số điện thoại khách hàng..." className="min-w-0 flex-1 rounded-lg border border-gray-200 px-3 py-2.5 text-sm outline-none focus:border-primary-300 focus:ring-2 focus:ring-primary-100" /><button onClick={findCustomer} className="rounded-lg bg-gray-100 px-3 text-sm font-semibold text-gray-700 transition hover:bg-gray-200">Tìm kiếm</button><button onClick={() => { setShowNewCustomer((visible) => !visible); setCustomerMessage(''); }} aria-label="Thêm khách hàng" className="rounded-lg bg-primary-50 px-3 text-primary-700 transition hover:bg-primary-100"><Plus className="h-5 w-5" /></button></div>
              {selectedCustomer && <div className="mt-3 flex items-center justify-between rounded-lg border border-emerald-100 bg-emerald-50 px-3 py-2.5"><div><p className="text-sm font-semibold text-gray-900">{selectedCustomer.name}</p><p className="mt-0.5 text-xs text-gray-500">{selectedCustomer.phone}</p></div><Check className="h-4 w-4 text-emerald-600" /></div>}
              {showNewCustomer && <div className="mt-3 space-y-2 rounded-lg bg-gray-50 p-3"><input value={newCustomerName} onChange={(event) => setNewCustomerName(event.target.value)} placeholder="Tên khách hàng" className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-primary-300" /><input value={newCustomerPhone} onChange={(event) => setNewCustomerPhone(event.target.value)} placeholder="Số điện thoại" className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-primary-300" /><button onClick={addCustomer} className="w-full rounded-lg bg-gray-900 py-2 text-sm font-semibold text-white hover:bg-gray-700">Thêm khách hàng vào đơn</button></div>}
              {customerMessage && <p className="mt-2 text-xs text-gray-500" role="status">{customerMessage}</p>}
            </section>

            <section className="space-y-3 rounded-xl border border-gray-200 bg-white p-5">
              <div><h3 className="font-bold text-gray-900">Khấu trừ & ưu đãi</h3><p className="mt-0.5 text-xs text-gray-500">Thêm mã giảm giá hoặc ghi chú cho đơn hàng</p></div>
              <div className="flex gap-2"><input value={voucherInput} onChange={(event) => setVoucherInput(event.target.value)} placeholder="Mã Voucher / Giảm giá" className="min-w-0 flex-1 rounded-lg border border-gray-200 px-3 py-2.5 text-sm uppercase outline-none focus:border-primary-300" /><button onClick={applyVoucher} className="rounded-lg bg-gray-100 px-3 text-sm font-semibold text-gray-700 hover:bg-gray-200">Áp dụng</button></div>
              {voucherMessage && <p className={`text-xs ${discount > 0 ? 'text-emerald-600' : 'text-red-500'}`} role="status">{voucherMessage}</p>}
              <label className="block text-sm font-medium text-gray-700" htmlFor="order-note">Ghi chú nội bộ</label>
              <textarea id="order-note" rows="2" value={note} onChange={(event) => setNote(event.target.value)} placeholder="Ví dụ: Khách lấy thêm hộp quà" className="w-full resize-y rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-primary-300 focus:ring-2 focus:ring-primary-100" />
            </section>

            <section className="rounded-xl border border-gray-200 bg-white p-5">
              <h3 className="font-bold text-gray-900">Tóm tắt chi phí</h3>
              <div className="mt-4 space-y-3 text-sm"><div className="flex justify-between text-gray-600"><span>Tiền hàng (Tạm tính)</span><span className="font-medium text-gray-900">{formatCurrency(subtotal)}</span></div><div className="flex justify-between text-gray-600"><span>Giảm giá Voucher</span><span className="font-medium text-emerald-600">−{formatCurrency(discount)}</span></div><div className="flex items-end justify-between border-t border-gray-100 pt-3"><span className="font-semibold text-gray-900">Tổng tiền cần thu</span><span className="text-xl font-bold text-primary-600">{formatCurrency(total)}</span></div></div>
            </section>

            <section className="rounded-xl border border-gray-200 bg-white p-5">
              <h3 className="font-bold text-gray-900">Phương thức thanh toán</h3>
              <div className="mt-3 grid grid-cols-3 gap-2">{paymentOptions.map(({ id, label, icon: Icon }) => <button key={id} onClick={() => setPaymentMethod(id)} className={`flex min-h-16 flex-col items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-center text-xs font-semibold transition ${paymentMethod === id ? 'border-primary-500 bg-rose-50 text-primary-700 ring-1 ring-primary-500' : 'border-gray-200 text-gray-600 hover:border-gray-300'}`}><Icon className="h-4 w-4" />{label}</button>)}</div>
              {paymentMethod === 'cash' && <div className="mt-4 grid grid-cols-2 gap-3"><label className="text-xs font-medium text-gray-600">Tiền khách đưa<input type="number" min="0" value={cashReceived} onChange={(event) => setCashReceived(event.target.value)} placeholder="0đ" className="mt-1.5 w-full rounded-lg border border-gray-200 px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-primary-300" /></label><div className="text-xs font-medium text-gray-600">Tiền thừa trả khách<div className="mt-1.5 rounded-lg bg-gray-50 px-3 py-2.5 text-sm font-semibold text-gray-900">{formatCurrency(change)}</div></div></div>}
            </section>

            {orderMessage && <p className={`rounded-lg px-3 py-2 text-sm ${orderMessage.includes('thành công') ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`} role="status">{orderMessage}</p>}
            <button onClick={confirmOrder} className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary-600 px-4 py-4 text-center text-sm font-bold text-white shadow-sm transition hover:bg-primary-700 focus:outline-none focus:ring-4 focus:ring-primary-200"><Check className="h-5 w-5" /> XÁC NHẬN TẠO ĐƠN & THANH TOÁN</button>
          </aside>
        </div>
      </section>
    </div>
  );
};

export default ManualOrderDrawer;
